import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createBatchSchema = z.object({
  itemId: uuidSchema,
  batchNumber: z.string().trim().min(1, "Batch number is required").max(80),
  expiryDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  qty: z.number().positive("Quantity must be > 0").max(100000),
  costPrice: z.number().min(0).nullable().optional(),
  addStock: z.boolean().default(true),
});

const writeOffBatchSchema = z.object({
  id: uuidSchema,
  deductStock: z.boolean().default(true),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const itemId = url.searchParams.get("itemId")?.trim() || "";
  const filter = url.searchParams.get("filter")?.trim() || "active";

  const conds = ["b.user_id = $1", "i.deleted_at IS NULL"];
  const params: unknown[] = [authResult.businessId];

  if (itemId && uuidSchema.safeParse(itemId).success) {
    params.push(itemId);
    conds.push(`b.item_id = $${params.length}`);
  }
  if (filter === "expired") {
    conds.push("b.qty_remaining > 0 AND b.expiry_date IS NOT NULL AND b.expiry_date < CURRENT_DATE");
  } else if (filter === "expiring") {
    conds.push("b.qty_remaining > 0 AND b.expiry_date IS NOT NULL AND b.expiry_date >= CURRENT_DATE AND b.expiry_date <= CURRENT_DATE + INTERVAL '30 days'");
  } else if (filter === "active") {
    conds.push("b.qty_remaining > 0");
  }

  const [listRes, summaryRes] = await Promise.all([
    query<{
      id: string;
      item_id: string;
      item_name: string;
      sku: string | null;
      unit: string;
      batch_number: string;
      expiry_date: string | null;
      qty_remaining: string | number;
      cost_price: string | number | null;
      created_at: string;
    }>(
      `SELECT b.id, b.item_id, i.name AS item_name, i.sku, i.unit,
              b.batch_number, b.expiry_date::text AS expiry_date, b.qty_remaining, b.cost_price, b.created_at
       FROM accounting_item_batches b
       JOIN accounting_items i ON i.id = b.item_id
       WHERE ${conds.join(" AND ")}
       ORDER BY b.expiry_date ASC NULLS LAST, b.created_at ASC
       LIMIT 200`,
      params
    ),
    query<{
      expired_count: string | number;
      expiring_7_count: string | number;
      expiring_30_count: string | number;
    }>(
      `SELECT
         COUNT(*) FILTER (WHERE b.qty_remaining > 0 AND b.expiry_date IS NOT NULL AND b.expiry_date < CURRENT_DATE)::int AS expired_count,
         COUNT(*) FILTER (WHERE b.qty_remaining > 0 AND b.expiry_date IS NOT NULL AND b.expiry_date >= CURRENT_DATE AND b.expiry_date <= CURRENT_DATE + INTERVAL '7 days')::int AS expiring_7_count,
         COUNT(*) FILTER (WHERE b.qty_remaining > 0 AND b.expiry_date IS NOT NULL AND b.expiry_date >= CURRENT_DATE AND b.expiry_date <= CURRENT_DATE + INTERVAL '30 days')::int AS expiring_30_count
       FROM accounting_item_batches b
       JOIN accounting_items i ON i.id = b.item_id
       WHERE b.user_id = $1 AND i.deleted_at IS NULL`,
      [authResult.businessId]
    ),
  ]);

  const s = summaryRes.rows[0];
  return NextResponse.json({
    success: true,
    batches: listRes.rows.map((r) => ({
      ...r,
      qty_remaining: Number(r.qty_remaining),
      cost_price: r.cost_price !== null ? Number(r.cost_price) : null,
    })),
    summary: {
      expiredCount: Number(s?.expired_count ?? 0),
      expiring7Count: Number(s?.expiring_7_count ?? 0),
      expiring30Count: Number(s?.expiring_30_count ?? 0),
    },
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createBatchSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid batch payload");
  }

  const d = parsed.data;
  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const batch = await withTransaction(async (client) => {
    const itemRes = await client.query<{
      id: string;
      name: string;
      track_stock: boolean;
      purchase_price: string | number | null;
    }>(
      `SELECT id, name, track_stock, purchase_price
       FROM accounting_items
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       LIMIT 1`,
      [d.itemId, businessId]
    );
    const item = itemRes.rows[0];
    if (!item) return null;

    const ins = await client.query(
      `INSERT INTO accounting_item_batches
         (user_id, item_id, batch_number, expiry_date, qty_remaining, cost_price)
       VALUES ($1, $2, $3, $4::date, $5, $6)
       RETURNING id, item_id, batch_number, expiry_date::text AS expiry_date, qty_remaining, cost_price, created_at`,
      [
        businessId,
        d.itemId,
        d.batchNumber,
        d.expiryDate || null,
        d.qty,
        d.costPrice ?? null,
      ]
    );

    if (d.addStock && item.track_stock) {
      await client.query(
        `UPDATE accounting_items SET stock_qty = stock_qty + $1, updated_at = now() WHERE id = $2`,
        [d.qty, d.itemId]
      );
      const unitCostPaise = Math.round(
        Number(d.costPrice ?? item.purchase_price ?? 0) * 100
      );
      await client.query(
        `INSERT INTO accounting_stock_movements
           (user_id, item_id, qty_change, source_type, movement_date, note, value_paise, unit_cost_paise)
         VALUES ($1, $2, $3, 'adjustment', CURRENT_DATE, $4, $5, $6)`,
        [
          businessId,
          d.itemId,
          d.qty,
          `Batch intake: ${d.batchNumber}${d.expiryDate ? ` (Exp ${d.expiryDate})` : ""}`,
          Math.round(unitCostPaise * d.qty),
          unitCostPaise,
        ]
      );
    }

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "grocery.batch_create",
      entityType: "item_batch",
      entityId: ins.rows[0].id,
      entityLabel: d.batchNumber,
      summary: `Added batch ${d.batchNumber} (${d.qty}) for ${item.name}`,
    });

    return {
      ...ins.rows[0],
      item_name: item.name,
      qty_remaining: Number(ins.rows[0].qty_remaining),
      cost_price: ins.rows[0].cost_price !== null ? Number(ins.rows[0].cost_price) : null,
    };
  });

  if (!batch) return notFound("Item");
  return NextResponse.json({ success: true, batch }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = writeOffBatchSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Invalid batch write-off payload");
  }

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const result = await withTransaction(async (client) => {
    const bRes = await client.query<{
      id: string;
      item_id: string;
      batch_number: string;
      qty_remaining: string | number;
      cost_price: string | number | null;
      track_stock: boolean;
    }>(
      `SELECT b.id, b.item_id, b.batch_number, b.qty_remaining, b.cost_price, i.track_stock
       FROM accounting_item_batches b
       JOIN accounting_items i ON i.id = b.item_id
       WHERE b.id = $1 AND b.user_id = $2
       FOR UPDATE`,
      [parsed.data.id, businessId]
    );
    const b = bRes.rows[0];
    if (!b) return null;

    const qty = Number(b.qty_remaining);
    if (qty > 0) {
      await client.query(
        `UPDATE accounting_item_batches SET qty_remaining = 0, updated_at = now() WHERE id = $1`,
        [b.id]
      );
      if (parsed.data.deductStock && b.track_stock) {
        await client.query(
          `UPDATE accounting_items SET stock_qty = GREATEST(0, stock_qty - $1), updated_at = now() WHERE id = $2`,
          [qty, b.item_id]
        );
        const unitCostPaise = Math.round(Number(b.cost_price ?? 0) * 100);
        await client.query(
          `INSERT INTO accounting_stock_movements
             (user_id, item_id, qty_change, source_type, movement_date, note, value_paise, unit_cost_paise)
           VALUES ($1, $2, $3, 'adjustment', CURRENT_DATE, $4, $5, $6)`,
          [
            businessId,
            b.item_id,
            -qty,
            `Expired batch write-off: ${b.batch_number}`,
            -Math.round(unitCostPaise * qty),
            unitCostPaise,
          ]
        );
      }
    }

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "grocery.batch_writeoff",
      entityType: "item_batch",
      entityId: b.id,
      entityLabel: b.batch_number,
      summary: `Wrote off batch ${b.batch_number} (${qty})`,
    });

    return { id: b.id };
  });

  if (!result) return notFound("Batch");
  return NextResponse.json({ success: true });
}
