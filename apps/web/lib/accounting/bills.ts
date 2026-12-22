import type { PoolClient } from "pg";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";
import { getAccountBySystemKey, SYSTEM_KEYS } from "@/lib/accounting/chart";
import { serializeBill, serializeBillItem } from "@/lib/accounting/helpers";
import { normalizeStateCode } from "@/lib/accounting/indian-states";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import {
  buildBillPosting,
  isAfterTomorrow,
  postEntry,
  type BillPostingLineMeta,
} from "@/lib/accounting/postings";
import { applyBillStock } from "@/lib/accounting/stock";
import { recostItems } from "@/lib/accounting/valuation";

export interface CreateBillTxInput {
  contact_id: string;
  bill_number: string;
  status: "draft" | "open";
  bill_date?: string;
  due_date?: string | null;
  place_of_supply?: string | null;
  is_inter_state?: boolean;
  discount: number;
  discount_type: "flat" | "percent";
  notes?: string | null;
  purchase_order_id?: string | null;
  grn_id?: string | null;
  items: Array<{
    item_id?: string | null;
    expense_account_id?: string | null;
    purchase_order_item_id?: string | null;
    description: string;
    hsn_code?: string | null;
    quantity: number;
    unit_price: number;
    gst_rate: number;
    itc_eligible?: boolean;
  }>;
}

export type CreateBillTxResult =
  | {
      bill: ReturnType<typeof serializeBill> & { id: string };
      items: Record<string, unknown>[];
    }
  | { error: string; status: 400 | 404 | 409 };

function localTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

export async function createBillInTx(
  client: PoolClient,
  params: {
    userId: string;
    data: CreateBillTxInput;
    purchaseOrderId?: string | null;
    afterWriteHook?: (client: PoolClient, billId: string) => Promise<void>;
    audit?: AuditContext | null;
  }
): Promise<CreateBillTxResult> {
  const {
    userId,
    data: d,
    purchaseOrderId = d.purchase_order_id ?? null,
    afterWriteHook,
    audit = null,
  } = params;

  const billDate = d.bill_date || localTodayIso();
  if (isAfterTomorrow(billDate)) {
    return {
      error: "Bill date cannot be in the future (after tomorrow)",
      status: 400,
    };
  }

  const contactRes = await client.query<{
    id: string;
    name: string;
    type: string;
    gstin: string | null;
    is_active: boolean;
  }>(
    `SELECT id, name, type, gstin, is_active
     FROM accounting_contacts
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [d.contact_id, userId]
  );
  const contact = contactRes.rows[0];
  if (!contact) {
    return { error: "Vendor contact not found", status: 404 };
  }
  if (!contact.is_active) {
    return { error: "Selected vendor is inactive", status: 400 };
  }
  if (contact.type !== "vendor" && contact.type !== "both") {
    return {
      error: "Bills can only be recorded for vendor contacts",
      status: 400,
    };
  }

  const dupRes = await client.query<{ id: string }>(
    `SELECT id
     FROM accounting_bills
     WHERE user_id = $1
       AND contact_id = $2
       AND lower(bill_number) = lower($3)
       AND deleted_at IS NULL
     LIMIT 1`,
    [userId, d.contact_id, d.bill_number]
  );
  if (dupRes.rows[0]) {
    return {
      error: `Bill number "${d.bill_number}" already exists for ${contact.name}`,
      status: 409,
    };
  }

  await client.query(
    `INSERT INTO accounting_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [userId]
  );
  const settingsRes = await client.query<{
    bill_prefix: string | null;
    bill_next_number: number | null;
    business_state: string | null;
  }>(
    `SELECT bill_prefix, bill_next_number, business_state
     FROM accounting_settings
     WHERE user_id = $1
     FOR UPDATE`,
    [userId]
  );
  const settings = settingsRes.rows[0];
  const prefix = settings?.bill_prefix || "BILL-";
  const nextNum = Number(settings?.bill_next_number ?? 1);
  const internalNumber = `${prefix}${nextNum}`;

  await client.query(
    `UPDATE accounting_settings
     SET bill_next_number = $1, updated_at = NOW()
     WHERE user_id = $2`,
    [nextNum + 1, userId]
  );

  const itemIds = Array.from(
    new Set(d.items.map((l) => l.item_id).filter(Boolean) as string[])
  );
  const itemMap = new Map<
    string,
    { id: string; track_stock: boolean; hsn_code: string | null }
  >();
  if (itemIds.length > 0) {
    const itemsRes = await client.query<{
      id: string;
      track_stock: boolean;
      hsn_code: string | null;
    }>(
      `SELECT id, track_stock, hsn_code
       FROM accounting_items
       WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
      [itemIds, userId]
    );
    if (itemsRes.rows.length !== itemIds.length) {
      return { error: "One or more referenced items not found", status: 400 };
    }
    for (const r of itemsRes.rows) itemMap.set(r.id, r);
  }

  const purchasesAcc = await getAccountBySystemKey(
    userId,
    SYSTEM_KEYS.PURCHASES,
    client
  );

  const expAccIds = Array.from(
    new Set(d.items.map((l) => l.expense_account_id).filter(Boolean) as string[])
  );
  if (expAccIds.length > 0) {
    const accRes = await client.query<{ id: string; type: string }>(
      `SELECT id, type
       FROM accounting_accounts
       WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
      [expAccIds, userId]
    );
    if (accRes.rows.length !== expAccIds.length) {
      return { error: "One or more expense accounts not found", status: 400 };
    }
    for (const a of accRes.rows) {
      if (a.type !== "expense") {
        return {
          error: "Bill line expense_account_id must be an expense account",
          status: 400,
        };
      }
    }
  }

  const placeOfSupply = d.place_of_supply ?? null;
  const bizState = normalizeStateCode(settings?.business_state);
  const supplyState = normalizeStateCode(placeOfSupply);
  const isInterState =
    d.is_inter_state !== undefined
      ? d.is_inter_state
      : Boolean(bizState && supplyState && bizState !== supplyState);

  const computed = computeInvoicePaise({
    items: d.items.map((l) => ({
      item_id: l.item_id ?? null,
      description: l.description,
      quantity: l.quantity,
      unit_price: l.unit_price,
      gst_rate: l.gst_rate,
      hsn_code: l.hsn_code ?? null,
    })),
    discount: d.discount,
    discount_type: d.discount_type,
    is_inter_state: isInterState,
  });

  const grnId = d.grn_id ?? null;

  const billRes = await client.query<{ id: string; [key: string]: unknown }>(
    `INSERT INTO accounting_bills (
       user_id, contact_id, bill_number, internal_number, status,
       bill_date, due_date, place_of_supply, vendor_gstin_snapshot,
       is_inter_state, subtotal, discount, discount_type,
       taxable_total, cgst_total, sgst_total, igst_total,
       tax_total, total, amount_paid, notes, purchase_order_id, grn_id
     )
     VALUES (
       $1, $2, $3, $4, $5,
       $6::date, $7::date, $8, $9,
       $10, $11::numeric, $12::numeric, $13,
       $14::numeric, $15::numeric, $16::numeric, $17::numeric,
       $18::numeric, $19::numeric, 0, $20, $21, $22
     )
     RETURNING *`,
    [
      userId,
      d.contact_id,
      d.bill_number,
      internalNumber,
      d.status,
      billDate,
      d.due_date ?? null,
      placeOfSupply,
      contact.gstin ?? null,
      isInterState,
      computed.subtotal,
      computed.discount,
      d.discount_type,
      computed.taxable_total,
      computed.cgst_total,
      computed.sgst_total,
      computed.igst_total,
      computed.tax_total,
      computed.total,
      d.notes ?? null,
      purchaseOrderId,
      grnId,
    ]
  );
  const bill = billRes.rows[0];
  const insertedItems: Record<string, unknown>[] = [];
  const lineMeta: BillPostingLineMeta[] = [];

  for (let i = 0; i < computed.items.length; i++) {
    const line = computed.items[i];
    const rawLine = d.items[i];
    const itemInfo = line.item_id ? itemMap.get(line.item_id) : undefined;
    const trackStock = Boolean(itemInfo?.track_stock);
    const expenseAccountId = trackStock
      ? null
      : rawLine.expense_account_id || purchasesAcc.id;
    const itcEligible = rawLine.itc_eligible ?? true;
    const hsn = line.hsn_code ?? itemInfo?.hsn_code ?? null;
    const purchaseOrderItemId = rawLine.purchase_order_item_id ?? null;

    lineMeta.push({ trackStock, expenseAccountId, itcEligible });

    const lineRes = await client.query(
      `INSERT INTO accounting_bill_items (
         bill_id, item_id, expense_account_id, description, hsn_code,
         quantity, unit_price, gst_rate, itc_eligible,
         taxable_value, cgst_amount, sgst_amount, igst_amount, line_total,
         purchase_order_item_id
       )
       VALUES (
         $1, $2, $3, $4, $5,
         $6::numeric(12,3), $7::numeric, $8::numeric, $9,
         $10::numeric, $11::numeric, $12::numeric, $13::numeric, $14::numeric,
         $15
       )
       RETURNING *`,
      [
        bill.id,
        line.item_id,
        expenseAccountId,
        line.description,
        hsn,
        line.quantity,
        line.unit_price,
        line.gst_rate,
        itcEligible,
        line.taxable_value,
        line.cgst_amount,
        line.sgst_amount,
        line.igst_amount,
        line.line_total,
        purchaseOrderItemId,
      ]
    );
    insertedItems.push(serializeBillItem(lineRes.rows[0]));
  }

  if (d.status !== "draft") {
    const posting = buildBillPosting({
      billNumber: d.bill_number,
      billDate,
      contactId: d.contact_id,
      vendorName: contact.name,
      computed,
      lineMeta,
      isFromGrn: Boolean(grnId),
      createdBy: audit ? audit.actorUserId : userId,
    });
    if (posting) {
      const entryId = await postEntry(client, {
        ...posting,
        userId,
        sourceType: "bill",
        sourceId: bill.id,
      });
      await client.query(
        `UPDATE accounting_bills SET posted_entry_id = $1 WHERE id = $2`,
        [entryId, bill.id]
      );
      bill.posted_entry_id = entryId;
    }
  }

  const affectedItems = new Set<string>();
  await applyBillStock(client, {
    userId,
    billId: bill.id,
    affectedItemsOut: affectedItems,
  });
  await recostItems(client, { userId, itemIds: affectedItems, createdBy: audit ? audit.actorUserId : userId });

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "bill.create",
    entityType: "bill",
    entityId: bill.id,
    entityLabel: d.bill_number,
    summary: `Bill ${d.bill_number} created`,
    after: { ...bill, lines: insertedItems },
    related: {
      ledger_entry_ids: bill.posted_entry_id ? [String(bill.posted_entry_id)] : [],
      contact_id: d.contact_id,
      ...(purchaseOrderId ? { purchase_order_id: purchaseOrderId } : {}),
    },
  });

  if (afterWriteHook) {
    await afterWriteHook(client, bill.id);
  }

  return {
    bill: { ...serializeBill(bill), id: bill.id },
    items: insertedItems,
  };
}
