import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";
import { createBillInTx } from "@/lib/accounting/bills";
import { formatPlainDate } from "@/lib/accounting/helpers";
import { repostSource } from "@/lib/accounting/ledger";
import { fromPaise, mulPaise, toPaise } from "@/lib/accounting/money";
import { toMilliQty } from "@/lib/accounting/orders-math";
import { buildGrnPosting, isAfterTomorrow } from "@/lib/accounting/postings";
import { applyGrnStock } from "@/lib/accounting/stock";
import { recostItems } from "@/lib/accounting/valuation";

function localTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export interface GrnLineInput {
  purchase_order_item_id?: string | null;
  item_id?: string | null;
  description: string;
  hsn_code?: string | null;
  quantity_received: number;
  unit_price: number;
}

export interface CreateGrnInput {
  contact_id: string;
  purchase_order_id?: string | null;
  challan_number?: string | null;
  grn_date?: string;
  notes?: string | null;
  lines: GrnLineInput[];
}

export async function createGrnInTx(
  client: PoolClient,
  params: { userId: string; data: CreateGrnInput; audit: AuditContext | null }
): Promise<
  | { grn: Record<string, unknown>; lines: Record<string, unknown>[] }
  | { error: string; status: 400 | 404 | 409 }
> {
  const { userId, data: d, audit } = params;
  const grnDate = d.grn_date || localTodayIso();
  if (isAfterTomorrow(grnDate)) {
    return { error: "GRN date cannot be later than tomorrow", status: 400 };
  }

  const contactRes = await client.query<{
    id: string;
    name: string;
    type: string;
    is_active: boolean;
  }>(
    `SELECT id, name, type, is_active
     FROM accounting_contacts
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [d.contact_id, userId]
  );
  const contact = contactRes.rows[0];
  if (!contact) return { error: "Vendor not found", status: 404 };
  if (!contact.is_active) return { error: "Vendor is inactive", status: 400 };
  if (!["vendor", "both"].includes(contact.type)) {
    return { error: "Selected contact is not a vendor", status: 400 };
  }

  if (d.purchase_order_id) {
    const poRes = await client.query<{ id: string; contact_id: string; status: string }>(
      `SELECT id, contact_id, status
       FROM accounting_purchase_orders
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [d.purchase_order_id, userId]
    );
    const po = poRes.rows[0];
    if (!po) return { error: "Purchase order not found", status: 404 };
    if (po.status !== "confirmed") {
      return { error: "Only confirmed purchase orders can receive goods via GRN", status: 400 };
    }
    if (po.contact_id !== d.contact_id) {
      return { error: "GRN vendor must match the purchase order vendor", status: 400 };
    }

    const poLineIds = d.lines
      .map((l) => l.purchase_order_item_id)
      .filter((id): id is string => Boolean(id));
    if (poLineIds.length > 0) {
      const poLinesRes = await client.query<{
        id: string;
        quantity: string;
        received_qty: string;
      }>(
        `SELECT poi.id,
                poi.quantity::text AS quantity,
                COALESCE(SUM(gi.quantity_received), 0)::text AS received_qty
         FROM accounting_purchase_order_items poi
         LEFT JOIN accounting_grn_items gi
           ON gi.purchase_order_item_id = poi.id AND gi.deleted_at IS NULL
         LEFT JOIN accounting_grns g
           ON g.id = gi.grn_id AND g.deleted_at IS NULL AND g.status != 'cancelled'
         WHERE poi.purchase_order_id = $1 AND poi.deleted_at IS NULL
         GROUP BY poi.id`,
        [d.purchase_order_id]
      );
      const poLineMap = new Map(poLinesRes.rows.map((r) => [r.id, r]));
      for (const line of d.lines) {
        if (!line.purchase_order_item_id) continue;
        const poLine = poLineMap.get(line.purchase_order_item_id);
        if (!poLine) {
          return { error: "Invalid purchase order item reference", status: 400 };
        }
        const remMilli = toMilliQty(poLine.quantity) - toMilliQty(poLine.received_qty);
        const reqMilli = toMilliQty(line.quantity_received);
        if (reqMilli > remMilli) {
          return {
            error: `Cannot receive more than remaining PO quantity for "${line.description}"`,
            status: 400,
          };
        }
      }
    }
  }

  const itemIds = Array.from(new Set(d.lines.map((l) => l.item_id).filter(Boolean) as string[]));
  const trackedItemIds = new Set<string>();
  const itemHsnMap = new Map<string, string | null>();
  if (itemIds.length > 0) {
    const itRes = await client.query<{
      id: string;
      track_stock: boolean;
      hsn_code: string | null;
      is_active: boolean;
    }>(
      `SELECT id, track_stock, hsn_code, is_active
       FROM accounting_items
       WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
      [itemIds, userId]
    );
    if (itRes.rows.length !== itemIds.length) {
      return { error: "One or more items were not found", status: 400 };
    }
    for (const row of itRes.rows) {
      if (!row.is_active) return { error: "Cannot receive an inactive item", status: 400 };
      if (row.track_stock) trackedItemIds.add(row.id);
      itemHsnMap.set(row.id, row.hsn_code);
    }
  }

  await client.query(
    `INSERT INTO accounting_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [userId]
  );
  const settingsRes = await client.query<{
    grn_prefix: string | null;
    grn_next_number: number | null;
  }>(
    `SELECT grn_prefix, grn_next_number
     FROM accounting_settings
     WHERE user_id = $1
     FOR UPDATE`,
    [userId]
  );
  const prefix = settingsRes.rows[0]?.grn_prefix || "GRN-";
  const nextNum = Number(settingsRes.rows[0]?.grn_next_number ?? 1);
  const grnNumber = `${prefix}${nextNum}`;

  await client.query(
    `UPDATE accounting_settings SET grn_next_number = $1, updated_at = NOW() WHERE user_id = $2`,
    [nextNum + 1, userId]
  );

  const grnRes = await client.query<{ id: string; [key: string]: unknown }>(
    `INSERT INTO accounting_grns (
       user_id, purchase_order_id, contact_id, grn_number, challan_number,
       status, grn_date, notes
     ) VALUES ($1, $2, $3, $4, $5, 'received', $6::date, $7)
     RETURNING *`,
    [
      userId,
      d.purchase_order_id ?? null,
      d.contact_id,
      grnNumber,
      d.challan_number?.trim() || null,
      grnDate,
      d.notes?.trim() || null,
    ]
  );
  const grn = grnRes.rows[0];

  const insertedLines: Record<string, unknown>[] = [];
  let inventoryPostingTotalPaise = 0;

  for (let i = 0; i < d.lines.length; i += 1) {
    const line = d.lines[i];
    const unitPricePaise = toPaise(line.unit_price);
    const lineTotalPaise = mulPaise(unitPricePaise, line.quantity_received, 3);
    if (line.item_id && trackedItemIds.has(line.item_id)) {
      inventoryPostingTotalPaise += lineTotalPaise;
    }
    const hsn = line.hsn_code?.trim() || (line.item_id ? itemHsnMap.get(line.item_id) ?? null : null);

    const lRes = await client.query(
      `INSERT INTO accounting_grn_items (
         grn_id, purchase_order_item_id, item_id, description, hsn_code,
         quantity_received, unit_price, line_total, sort_order
       ) VALUES ($1, $2, $3, $4, $5, $6::numeric(12,3), $7::numeric, $8::numeric, $9)
       RETURNING *`,
      [
        grn.id,
        line.purchase_order_item_id ?? null,
        line.item_id ?? null,
        line.description.trim(),
        hsn,
        line.quantity_received,
        fromPaise(unitPricePaise),
        fromPaise(lineTotalPaise),
        i,
      ]
    );
    insertedLines.push(lRes.rows[0]);
  }

  const posting = buildGrnPosting({
    grnNumber,
    grnDate,
    contactId: d.contact_id,
    vendorName: contact.name,
    totalPaise: inventoryPostingTotalPaise,
    createdBy: audit ? audit.actorUserId : userId,
  });
  if (posting) {
    const entryId = await repostSource(client, {
      userId,
      sourceType: "grn",
      sourceId: grn.id,
      newPosting: posting,
    });
    if (entryId) {
      await client.query(`UPDATE accounting_grns SET posted_entry_id = $1 WHERE id = $2`, [
        entryId,
        grn.id,
      ]);
      grn.posted_entry_id = entryId;
    }
  }

  const affectedItems = new Set<string>();
  await applyGrnStock(client, {
    userId,
    grnId: grn.id,
    affectedItemsOut: affectedItems,
  });
  await recostItems(client, {
    userId,
    itemIds: affectedItems,
    createdBy: audit ? audit.actorUserId : userId,
  });

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "grn.create",
    entityType: "grn",
    entityId: grn.id,
    entityLabel: grnNumber,
    summary: `Goods Received Note ${grnNumber} logged`,
    after: { ...grn, lines: insertedLines },
    related: {
      contact_id: d.contact_id,
      purchase_order_id: d.purchase_order_id ?? null,
    },
  });

  return {
    grn: {
      ...grn,
      grn_date: formatPlainDate(grn.grn_date) || grnDate,
      contact_name: contact.name,
    },
    lines: insertedLines,
  };
}

export async function convertGrnToBillInTx(
  client: PoolClient,
  params: {
    userId: string;
    grnId: string;
    billNumber: string;
    billDate?: string;
    dueDate?: string | null;
    status?: "draft" | "open";
    audit: AuditContext | null;
  }
) {
  const { userId, grnId, billNumber, billDate, dueDate, status = "open", audit } = params;

  const grnRes = await client.query<{
    id: string;
    grn_number: string;
    purchase_order_id: string | null;
    contact_id: string;
    status: string;
    bill_id: string | null;
    notes: string | null;
  }>(
    `SELECT id, grn_number, purchase_order_id, contact_id, status, bill_id, notes
     FROM accounting_grns
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [grnId, userId]
  );
  const grn = grnRes.rows[0];
  if (!grn) return { error: "GRN not found", status: 404 as const };
  if (grn.status !== "received" || grn.bill_id) {
    return { error: "This GRN has already been billed or cancelled.", status: 400 as const };
  }

  const linesRes = await client.query<{
    purchase_order_item_id: string | null;
    item_id: string | null;
    description: string;
    hsn_code: string | null;
    quantity_received: string;
    unit_price: string;
  }>(
    `SELECT purchase_order_item_id, item_id, description, hsn_code,
            quantity_received::text AS quantity_received,
            unit_price::text AS unit_price
     FROM accounting_grn_items
     WHERE grn_id = $1 AND deleted_at IS NULL
     ORDER BY sort_order ASC, created_at ASC`,
    [grnId]
  );
  if (linesRes.rows.length === 0) {
    return { error: "GRN has no items to bill", status: 400 as const };
  }

  let gstRateMap = new Map<string, number>();
  if (grn.purchase_order_id) {
    const poItemsRes = await client.query<{ id: string; gst_rate: string }>(
      `SELECT id, gst_rate::text AS gst_rate
       FROM accounting_purchase_order_items
       WHERE purchase_order_id = $1 AND deleted_at IS NULL`,
      [grn.purchase_order_id]
    );
    gstRateMap = new Map(poItemsRes.rows.map((r) => [r.id, Number(r.gst_rate)]));
  } else {
    const itemIds = linesRes.rows.map((l) => l.item_id).filter(Boolean) as string[];
    if (itemIds.length > 0) {
      const itRes = await client.query<{ id: string; gst_rate: string }>(
        `SELECT id, gst_rate::text AS gst_rate FROM accounting_items WHERE id = ANY($1::uuid[]) AND user_id = $2`,
        [itemIds, userId]
      );
      gstRateMap = new Map(itRes.rows.map((r) => [r.id, Number(r.gst_rate)]));
    }
  }

  const billResult = await createBillInTx(client, {
    userId,
    data: {
      contact_id: grn.contact_id,
      bill_number: billNumber.trim(),
      status,
      bill_date: billDate || localTodayIso(),
      due_date: dueDate ?? null,
      discount: 0,
      discount_type: "flat",
      notes: grn.notes ? `${grn.notes} (From ${grn.grn_number})` : `From ${grn.grn_number}`,
      purchase_order_id: grn.purchase_order_id,
      grn_id: grnId,
      items: linesRes.rows.map((l) => ({
        item_id: l.item_id,
        purchase_order_item_id: l.purchase_order_item_id,
        description: l.description,
        hsn_code: l.hsn_code,
        quantity: Number(l.quantity_received),
        unit_price: Number(l.unit_price),
        gst_rate:
          (l.purchase_order_item_id ? gstRateMap.get(l.purchase_order_item_id) : undefined) ??
          (l.item_id ? gstRateMap.get(l.item_id) : undefined) ??
          18,
        itc_eligible: true,
      })),
    },
    audit,
  });

  if ("error" in billResult) {
    return billResult;
  }

  await client.query(
    `UPDATE accounting_grns
     SET status = 'billed', bill_id = $1, updated_at = NOW()
     WHERE id = $2 AND user_id = $3`,
    [billResult.bill.id, grnId, userId]
  );

  if (grn.purchase_order_id) {
    const remRes = await client.query<{ open_lines: number }>(
      `SELECT COUNT(*) FILTER (
         WHERE poi.quantity > COALESCE(billed.billed_qty, 0)
       )::int AS open_lines
       FROM accounting_purchase_order_items poi
       LEFT JOIN (
         SELECT bi.purchase_order_item_id, SUM(bi.quantity) AS billed_qty
         FROM accounting_bill_items bi
         JOIN accounting_bills b ON b.id = bi.bill_id
         WHERE bi.deleted_at IS NULL AND b.deleted_at IS NULL AND b.status != 'cancelled'
         GROUP BY bi.purchase_order_item_id
       ) billed ON billed.purchase_order_item_id = poi.id
       WHERE poi.purchase_order_id = $1 AND poi.deleted_at IS NULL`,
      [grn.purchase_order_id]
    );
    if ((remRes.rows[0]?.open_lines ?? 0) === 0) {
      await client.query(
        `UPDATE accounting_purchase_orders
         SET status = 'closed', closed_at = COALESCE(closed_at, NOW()), updated_at = NOW()
         WHERE id = $1 AND user_id = $2 AND status = 'confirmed'`,
        [grn.purchase_order_id, userId]
      );
    }
  }

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "grn.convert_to_bill",
    entityType: "grn",
    entityId: grnId,
    entityLabel: grn.grn_number,
    summary: `Created Bill ${String((billResult.bill as Record<string, unknown>).internal_number ?? (billResult.bill as Record<string, unknown>).bill_number ?? "")} from ${grn.grn_number}`,
    related: { bill_id: billResult.bill.id },
  });

  return { bill: billResult.bill, grnId };
}

export async function listGrns(
  userId: string,
  opts: { status?: string; q?: string; page?: number; pageSize?: number }
) {
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const pageSize = Math.min(50, Math.max(1, Math.floor(opts.pageSize ?? 20)));
  const offset = (page - 1) * pageSize;

  const conds: string[] = [`g.user_id = $1`, `g.deleted_at IS NULL`];
  const params: unknown[] = [userId];
  let idx = 2;

  if (opts.status && opts.status !== "all") {
    conds.push(`g.status = $${idx}`);
    params.push(opts.status);
    idx++;
  }
  if (opts.q?.trim()) {
    conds.push(`(g.grn_number ILIKE $${idx} OR COALESCE(g.challan_number, '') ILIKE $${idx} OR c.name ILIKE $${idx})`);
    params.push(`%${opts.q.trim()}%`);
    idx++;
  }

  const where = conds.join(" AND ");
  const [countRes, rowsRes] = await Promise.all([
    query<{ total: number }>(
      `SELECT count(*)::int AS total
       FROM accounting_grns g
       JOIN accounting_contacts c ON c.id = g.contact_id
       WHERE ${where}`,
      params
    ),
    query<Record<string, unknown>>(
      `SELECT g.id, g.grn_number, g.challan_number, g.status,
              g.grn_date::text AS grn_date, g.purchase_order_id, g.bill_id,
              c.name AS contact_name,
              po.order_number AS purchase_order_number,
              b.internal_number AS bill_internal_number,
              COALESCE(SUM(gi.line_total), 0)::numeric(12,2)::text AS total
       FROM accounting_grns g
       JOIN accounting_contacts c ON c.id = g.contact_id
       LEFT JOIN accounting_purchase_orders po ON po.id = g.purchase_order_id
       LEFT JOIN accounting_bills b ON b.id = g.bill_id
       LEFT JOIN accounting_grn_items gi ON gi.grn_id = g.id AND gi.deleted_at IS NULL
       WHERE ${where}
       GROUP BY g.id, c.name, po.order_number, b.internal_number
       ORDER BY g.grn_date DESC, g.created_at DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...params, pageSize, offset]
    ),
  ]);

  const total = countRes.rows[0]?.total ?? 0;
  return {
    grns: rowsRes.rows,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getGrnDetail(userId: string, grnId: string) {
  const grnRes = await query<Record<string, unknown>>(
    `SELECT g.*, g.grn_date::text AS grn_date,
            c.name AS contact_name, c.phone AS contact_phone, c.gstin AS contact_gstin,
            po.order_number AS purchase_order_number,
            b.internal_number AS bill_internal_number, b.status AS bill_status
     FROM accounting_grns g
     JOIN accounting_contacts c ON c.id = g.contact_id
     LEFT JOIN accounting_purchase_orders po ON po.id = g.purchase_order_id
     LEFT JOIN accounting_bills b ON b.id = g.bill_id
     WHERE g.id = $1 AND g.user_id = $2 AND g.deleted_at IS NULL
     LIMIT 1`,
    [grnId, userId]
  );
  const grn = grnRes.rows[0];
  if (!grn) return null;

  const linesRes = await query<Record<string, unknown>>(
    `SELECT * FROM accounting_grn_items
     WHERE grn_id = $1 AND deleted_at IS NULL
     ORDER BY sort_order ASC, created_at ASC`,
    [grnId]
  );

  return { grn, lines: linesRes.rows };
}
