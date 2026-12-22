/**
 * Shared sales-order / purchase-order library.
 * Orders NEVER post to the ledger and NEVER change stock.
 * Only the invoices and bills created from them do, through the SAME shared code paths.
 *
 * Lock date does NOT apply to order create/edit/status/delete/duplicate because
 * orders are commercial commitments, not accounting records. Lock date DOES apply
 * when converting an order to an invoice/bill (enforced by postEntry/recostItems).
 */
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";
import { createBillInTx } from "@/lib/accounting/bills";
import { formatPlainDate } from "@/lib/accounting/helpers";
import { normalizeStateCode } from "@/lib/accounting/indian-states";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import { createInvoiceInTx } from "@/lib/accounting/invoices";
import { fromPaise, fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import {
  canTransitionOrderStatus,
  computeLineGrossPaise,
  computePartialConversionDiscountPaise,
  deriveOrderFulfilment,
  formatMilliQty,
  toMilliQty,
  validateConfirmedOrderEdit,
  type OrderFulfilment,
  type OrderStatus,
} from "@/lib/accounting/orders-math";
import { isAfterTomorrow } from "@/lib/accounting/postings";

export type { OrderFulfilment, OrderStatus };

export interface OrderLineInput {
  id?: string | null;
  item_id?: string | null;
  expense_account_id?: string | null;
  description: string;
  hsn_code?: string | null;
  quantity: number;
  unit_price: number;
  gst_rate: number;
  itc_eligible?: boolean;
}

export interface OrderInput {
  contact_id: string;
  order_date?: string;
  expected_date?: string | null;
  reference?: string | null;
  place_of_supply?: string | null;
  is_inter_state?: boolean;
  discount: number;
  discount_type: "flat" | "percent";
  terms?: string | null;
  notes?: string | null;
  advance_details?: string | null;
  delivery_address?: string | null;
  lines: OrderLineInput[];
}

export interface ConvertOrderLineInput {
  order_item_id: string;
  quantity: number;
}

function localTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
}

function serializeOrderHeader(
  row: Record<string, unknown>,
  extra?: Record<string, unknown>
): Record<string, unknown> {
  return {
    ...row,
    order_date: formatPlainDate(row.order_date) ?? row.order_date,
    expected_date: formatPlainDate(row.expected_date),
    subtotal: fromPaise(toPaise((row.subtotal as string | number) ?? 0)),
    discount: fromPaise(toPaise((row.discount as string | number) ?? 0)),
    taxable_total: fromPaise(toPaise((row.taxable_total as string | number) ?? 0)),
    cgst_total: fromPaise(toPaise((row.cgst_total as string | number) ?? 0)),
    sgst_total: fromPaise(toPaise((row.sgst_total as string | number) ?? 0)),
    igst_total: fromPaise(toPaise((row.igst_total as string | number) ?? 0)),
    tax_total: fromPaise(toPaise((row.tax_total as string | number) ?? 0)),
    total: fromPaise(toPaise((row.total as string | number) ?? 0)),
    ...extra,
  };
}

function serializeOrderLine(
  row: Record<string, unknown>,
  invoicedMilli: number,
  billedMode = false
) {
  const orderedMilli = toMilliQty((row.quantity as string | number) ?? 0);
  const remMilli = Math.max(0, orderedMilli - invoicedMilli);
  const base: Record<string, unknown> = {
    ...row,
    quantity: formatMilliQty(orderedMilli),
    unit_price: fromPaise(toPaise((row.unit_price as string | number) ?? 0)),
    gst_rate: Number(row.gst_rate ?? 0),
    taxable_value: fromPaise(toPaise((row.taxable_value as string | number) ?? 0)),
    cgst_amount: fromPaise(toPaise((row.cgst_amount as string | number) ?? 0)),
    sgst_amount: fromPaise(toPaise((row.sgst_amount as string | number) ?? 0)),
    igst_amount: fromPaise(toPaise((row.igst_amount as string | number) ?? 0)),
    line_total: fromPaise(toPaise((row.line_total as string | number) ?? 0)),
    remaining_quantity: formatMilliQty(remMilli),
  };
  if (billedMode) {
    base.billed_quantity = formatMilliQty(invoicedMilli);
  } else {
    base.invoiced_quantity = formatMilliQty(invoicedMilli);
  }
  return base;
}

async function getSalesOrderInvoicedQtyMap(
  client: PoolClient,
  userId: string,
  salesOrderItemIds: string[],
  excludeInvoiceId?: string | null
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (salesOrderItemIds.length === 0) return map;
  const res = await client.query<{
    sales_order_item_id: string;
    qty: string;
  }>(
    `SELECT ii.sales_order_item_id,
            COALESCE(SUM(ii.quantity), 0)::text AS qty
     FROM accounting_invoice_items ii
     INNER JOIN accounting_invoices inv ON inv.id = ii.invoice_id
     WHERE ii.deleted_at IS NULL
       AND inv.deleted_at IS NULL
       AND inv.status <> 'cancelled'
       AND inv.user_id = $1
       AND ii.sales_order_item_id = ANY($2::uuid[])
       AND ($3::uuid IS NULL OR inv.id <> $3::uuid)
     GROUP BY ii.sales_order_item_id`,
    [userId, salesOrderItemIds, excludeInvoiceId ?? null]
  );
  for (const r of res.rows) {
    map.set(r.sales_order_item_id, toMilliQty(r.qty));
  }
  return map;
}

async function getPurchaseOrderBilledQtyMap(
  client: PoolClient,
  userId: string,
  purchaseOrderItemIds: string[],
  excludeBillId?: string | null
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (purchaseOrderItemIds.length === 0) return map;
  const res = await client.query<{
    purchase_order_item_id: string;
    qty: string;
  }>(
    `SELECT bi.purchase_order_item_id,
            COALESCE(SUM(bi.quantity), 0)::text AS qty
     FROM accounting_bill_items bi
     INNER JOIN accounting_bills b ON b.id = bi.bill_id
     WHERE bi.deleted_at IS NULL
       AND b.deleted_at IS NULL
       AND b.status <> 'cancelled'
       AND b.user_id = $1
       AND bi.purchase_order_item_id = ANY($2::uuid[])
       AND ($3::uuid IS NULL OR b.id <> $3::uuid)
     GROUP BY bi.purchase_order_item_id`,
    [userId, purchaseOrderItemIds, excludeBillId ?? null]
  );
  for (const r of res.rows) {
    map.set(r.purchase_order_item_id, toMilliQty(r.qty));
  }
  return map;
}

async function validateOrderItemsAndAccounts(
  client: PoolClient,
  userId: string,
  lines: OrderLineInput[],
  isPurchase: boolean
): Promise<
  | {
      ok: true;
      itemHsnMap: Map<string, string | null>;
    }
  | { ok: false; error: string }
> {
  const itemIds = Array.from(
    new Set(lines.map((l) => l.item_id).filter(Boolean) as string[])
  );
  const itemHsnMap = new Map<string, string | null>();
  if (itemIds.length > 0) {
    const res = await client.query<{
      id: string;
      hsn_code: string | null;
      is_active: boolean;
    }>(
      `SELECT id, hsn_code, is_active
       FROM accounting_items
       WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
      [itemIds, userId]
    );
    if (res.rows.length !== itemIds.length) {
      return { ok: false, error: "One or more referenced items not found" };
    }
    for (const r of res.rows) {
      if (!r.is_active) {
        return { ok: false, error: "One or more referenced items are inactive" };
      }
      itemHsnMap.set(r.id, r.hsn_code);
    }
  }

  if (isPurchase) {
    const expAccIds = Array.from(
      new Set(lines.map((l) => l.expense_account_id).filter(Boolean) as string[])
    );
    if (expAccIds.length > 0) {
      const accRes = await client.query<{
        id: string;
        type: string;
        is_active: boolean;
      }>(
        `SELECT id, type, is_active
         FROM accounting_accounts
         WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
        [expAccIds, userId]
      );
      if (accRes.rows.length !== expAccIds.length) {
        return { ok: false, error: "One or more expense accounts not found" };
      }
      for (const a of accRes.rows) {
        if (a.type !== "expense") {
          return {
            ok: false,
            error: "Purchase order line expense_account_id must be an expense account",
          };
        }
        if (!a.is_active) {
          return { ok: false, error: "One or more expense accounts are inactive" };
        }
      }
    }
  }

  return { ok: true, itemHsnMap };
}

export async function createSalesOrderInTx(
  client: PoolClient,
  params: { userId: string; data: OrderInput; audit: AuditContext | null }
): Promise<
  | { order: Record<string, unknown>; lines: Record<string, unknown>[] }
  | { error: string; status: 400 | 404 }
> {
  const { userId, data: d, audit } = params;
  const orderDate = d.order_date || localTodayIso();
  if (isAfterTomorrow(orderDate)) {
    return { error: "Order date cannot be later than tomorrow", status: 400 };
  }
  if (d.expected_date && d.expected_date < orderDate) {
    return { error: "Expected date must be on or after order date", status: 400 };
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
  if (!contact) return { error: "Customer not found", status: 404 };
  if (!contact.is_active) return { error: "Customer is inactive", status: 400 };
  if (!["customer", "both"].includes(contact.type)) {
    return { error: "Selected contact is not a customer", status: 400 };
  }

  const val = await validateOrderItemsAndAccounts(client, userId, d.lines, false);
  if (!val.ok) return { error: val.error, status: 400 };

  await client.query(
    `INSERT INTO accounting_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [userId]
  );
  const settingsRes = await client.query<{
    sales_order_prefix: string | null;
    sales_order_next_number: number | null;
    business_state: string | null;
  }>(
    `SELECT sales_order_prefix, sales_order_next_number, business_state
     FROM accounting_settings
     WHERE user_id = $1
     FOR UPDATE`,
    [userId]
  );
  const settings = settingsRes.rows[0];
  const prefix = settings?.sales_order_prefix || "SO-";
  const nextNumber = Number(settings?.sales_order_next_number ?? 1);
  const orderNumber = `${prefix}${nextNumber}`;

  await client.query(
    `UPDATE accounting_settings
     SET sales_order_next_number = $1, updated_at = NOW()
     WHERE user_id = $2`,
    [nextNumber + 1, userId]
  );

  const placeOfSupply = d.place_of_supply ?? settings?.business_state ?? null;
  const bizState = normalizeStateCode(settings?.business_state);
  const supplyState = normalizeStateCode(placeOfSupply);
  const isInterState =
    d.is_inter_state !== undefined
      ? d.is_inter_state
      : Boolean(bizState && supplyState && bizState !== supplyState);

  const computed = computeInvoicePaise({
    items: d.lines.map((l) => ({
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

  const orderRes = await client.query<{ id: string; [key: string]: unknown }>(
    `INSERT INTO accounting_sales_orders (
       user_id, contact_id, order_number, status, order_date, expected_date,
       reference, place_of_supply, customer_gstin_snapshot, is_inter_state,
       subtotal, discount, discount_type, taxable_total,
       cgst_total, sgst_total, igst_total, tax_total, total,
       terms, notes, advance_details, delivery_address
     ) VALUES (
       $1, $2, $3, 'draft', $4::date, $5::date,
       $6, $7, $8, $9,
       $10::numeric, $11::numeric, $12, $13::numeric,
       $14::numeric, $15::numeric, $16::numeric, $17::numeric, $18::numeric,
       $19, $20, $21, $22
     ) RETURNING *`,
    [
      userId,
      d.contact_id,
      orderNumber,
      orderDate,
      d.expected_date ?? null,
      d.reference ?? null,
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
      d.terms ?? null,
      d.notes ?? null,
      d.advance_details ?? null,
      d.delivery_address ?? null,
    ]
  );
  const order = orderRes.rows[0];
  const insertedLines: Record<string, unknown>[] = [];

  for (let i = 0; i < computed.items.length; i += 1) {
    const line = computed.items[i];
    const hsn =
      line.hsn_code ?? (line.item_id ? val.itemHsnMap.get(line.item_id) ?? null : null);
    const lRes = await client.query(
      `INSERT INTO accounting_sales_order_items (
         sales_order_id, item_id, description, hsn_code, quantity,
         unit_price, gst_rate, taxable_value, cgst_amount, sgst_amount,
         igst_amount, line_total, sort_order
       ) VALUES (
         $1, $2, $3, $4, $5::numeric(12,3),
         $6::numeric, $7::numeric, $8::numeric, $9::numeric, $10::numeric,
         $11::numeric, $12::numeric, $13
       ) RETURNING *`,
      [
        order.id,
        line.item_id,
        line.description,
        hsn,
        line.quantity,
        line.unit_price,
        line.gst_rate,
        line.taxable_value,
        line.cgst_amount,
        line.sgst_amount,
        line.igst_amount,
        line.line_total,
        i,
      ]
    );
    insertedLines.push(serializeOrderLine(lRes.rows[0], 0, false));
  }

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "sales_order.create",
    entityType: "sales_order",
    entityId: order.id,
    entityLabel: orderNumber,
    summary: `Sales order ${orderNumber} created`,
    after: { ...order, lines: insertedLines },
    related: { contact_id: d.contact_id },
  });

  return {
    order: serializeOrderHeader(order, {
      contact_name: contact.name,
      fulfilment: "not_invoiced",
    }),
    lines: insertedLines,
  };
}

export async function createPurchaseOrderInTx(
  client: PoolClient,
  params: { userId: string; data: OrderInput; audit: AuditContext | null }
): Promise<
  | { order: Record<string, unknown>; lines: Record<string, unknown>[] }
  | { error: string; status: 400 | 404 }
> {
  const { userId, data: d, audit } = params;
  const orderDate = d.order_date || localTodayIso();
  if (isAfterTomorrow(orderDate)) {
    return { error: "Order date cannot be later than tomorrow", status: 400 };
  }
  if (d.expected_date && d.expected_date < orderDate) {
    return { error: "Expected date must be on or after order date", status: 400 };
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
  if (!contact) return { error: "Vendor not found", status: 404 };
  if (!contact.is_active) return { error: "Vendor is inactive", status: 400 };
  if (!["vendor", "both"].includes(contact.type)) {
    return { error: "Selected contact is not a vendor", status: 400 };
  }

  const val = await validateOrderItemsAndAccounts(client, userId, d.lines, true);
  if (!val.ok) return { error: val.error, status: 400 };

  await client.query(
    `INSERT INTO accounting_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [userId]
  );
  const settingsRes = await client.query<{
    purchase_order_prefix: string | null;
    purchase_order_next_number: number | null;
    business_state: string | null;
  }>(
    `SELECT purchase_order_prefix, purchase_order_next_number, business_state
     FROM accounting_settings
     WHERE user_id = $1
     FOR UPDATE`,
    [userId]
  );
  const settings = settingsRes.rows[0];
  const prefix = settings?.purchase_order_prefix || "PO-";
  const nextNumber = Number(settings?.purchase_order_next_number ?? 1);
  const orderNumber = `${prefix}${nextNumber}`;

  await client.query(
    `UPDATE accounting_settings
     SET purchase_order_next_number = $1, updated_at = NOW()
     WHERE user_id = $2`,
    [nextNumber + 1, userId]
  );

  const placeOfSupply = d.place_of_supply ?? settings?.business_state ?? null;
  const bizState = normalizeStateCode(settings?.business_state);
  const supplyState = normalizeStateCode(placeOfSupply);
  const isInterState =
    d.is_inter_state !== undefined
      ? d.is_inter_state
      : Boolean(bizState && supplyState && bizState !== supplyState);

  const computed = computeInvoicePaise({
    items: d.lines.map((l) => ({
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

  const orderRes = await client.query<{ id: string; [key: string]: unknown }>(
    `INSERT INTO accounting_purchase_orders (
       user_id, contact_id, order_number, status, order_date, expected_date,
       reference, place_of_supply, vendor_gstin_snapshot, is_inter_state,
       subtotal, discount, discount_type, taxable_total,
       cgst_total, sgst_total, igst_total, tax_total, total,
       terms, notes, advance_details, delivery_address
     ) VALUES (
       $1, $2, $3, 'draft', $4::date, $5::date,
       $6, $7, $8, $9,
       $10::numeric, $11::numeric, $12, $13::numeric,
       $14::numeric, $15::numeric, $16::numeric, $17::numeric, $18::numeric,
       $19, $20, $21, $22
     ) RETURNING *`,
    [
      userId,
      d.contact_id,
      orderNumber,
      orderDate,
      d.expected_date ?? null,
      d.reference ?? null,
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
      d.terms ?? null,
      d.notes ?? null,
      d.advance_details ?? null,
      d.delivery_address ?? null,
    ]
  );
  const order = orderRes.rows[0];
  const insertedLines: Record<string, unknown>[] = [];

  for (let i = 0; i < computed.items.length; i += 1) {
    const line = computed.items[i];
    const raw = d.lines[i];
    const hsn =
      line.hsn_code ?? (line.item_id ? val.itemHsnMap.get(line.item_id) ?? null : null);
    const lRes = await client.query(
      `INSERT INTO accounting_purchase_order_items (
         purchase_order_id, item_id, expense_account_id, description, hsn_code,
         quantity, unit_price, gst_rate, itc_eligible,
         taxable_value, cgst_amount, sgst_amount, igst_amount, line_total, sort_order
       ) VALUES (
         $1, $2, $3, $4, $5,
         $6::numeric(12,3), $7::numeric, $8::numeric, $9,
         $10::numeric, $11::numeric, $12::numeric, $13::numeric, $14::numeric, $15
       ) RETURNING *`,
      [
        order.id,
        line.item_id,
        raw.expense_account_id ?? null,
        line.description,
        hsn,
        line.quantity,
        line.unit_price,
        line.gst_rate,
        raw.itc_eligible ?? true,
        line.taxable_value,
        line.cgst_amount,
        line.sgst_amount,
        line.igst_amount,
        line.line_total,
        i,
      ]
    );
    insertedLines.push(serializeOrderLine(lRes.rows[0], 0, true));
  }

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "purchase_order.create",
    entityType: "purchase_order",
    entityId: order.id,
    entityLabel: orderNumber,
    summary: `Purchase order ${orderNumber} created`,
    after: { ...order, lines: insertedLines },
    related: { contact_id: d.contact_id },
  });

  return {
    order: serializeOrderHeader(order, {
      contact_name: contact.name,
      fulfilment: "not_invoiced",
    }),
    lines: insertedLines,
  };
}

export async function updateSalesOrderInTx(
  client: PoolClient,
  params: {
    userId: string;
    orderId: string;
    data: Partial<OrderInput>;
    audit: AuditContext | null;
  }
): Promise<
  | { order: Record<string, unknown>; lines: Record<string, unknown>[] }
  | { error: string; status: 400 | 404 }
> {
  const { userId, orderId, data: d, audit } = params;
  const ordRes = await client.query<{
    id: string;
    contact_id: string;
    order_number: string;
    status: OrderStatus;
    order_date: string;
    expected_date: string | null;
    reference: string | null;
    place_of_supply: string | null;
    customer_gstin_snapshot: string | null;
    is_inter_state: boolean;
    discount: string | number;
    discount_type: "flat" | "percent";
    terms: string | null;
    notes: string | null;
    advance_details: string | null;
    delivery_address: string | null;
  }>(
    `SELECT * FROM accounting_sales_orders
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [orderId, userId]
  );
  const existing = ordRes.rows[0];
  if (!existing) return { error: "Sales order not found", status: 404 };
  if (existing.status === "closed" || existing.status === "cancelled") {
    return {
      error: `Cannot edit a ${existing.status} sales order.`,
      status: 400,
    };
  }

  const exLinesRes = await client.query<{
    id: string;
    description: string;
    item_id: string | null;
    hsn_code: string | null;
    quantity: string | number;
    unit_price: string | number;
    gst_rate: string | number;
  }>(
    `SELECT id, description, item_id, hsn_code, quantity, unit_price, gst_rate
     FROM accounting_sales_order_items
     WHERE sales_order_id = $1 AND deleted_at IS NULL
     ORDER BY sort_order ASC, created_at ASC`,
    [orderId]
  );

  const exIds = exLinesRes.rows.map((l) => l.id);
  const invoicedMap = await getSalesOrderInvoicedQtyMap(client, userId, exIds);
  const anyInvoiced = Array.from(invoicedMap.values()).some((q) => q > 0);

  const nextContactId = d.contact_id ?? existing.contact_id;
  const contactChanged = nextContactId !== existing.contact_id;
  const nextLines: OrderLineInput[] =
    d.lines ??
    exLinesRes.rows.map((l) => ({
      id: l.id,
      item_id: l.item_id,
      description: l.description,
      hsn_code: l.hsn_code,
      quantity: Number(l.quantity),
      unit_price: Number(l.unit_price),
      gst_rate: Number(l.gst_rate),
    }));

  if (existing.status === "confirmed") {
    const check = validateConfirmedOrderEdit({
      existingLines: exLinesRes.rows.map((l) => ({
        id: l.id,
        description: l.description,
        invoicedMilli: invoicedMap.get(l.id) ?? 0,
      })),
      nextLines,
      contactChanged,
      anyInvoiced,
    });
    if (!check.ok) return { error: check.error, status: 400 };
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
    [nextContactId, userId]
  );
  const contact = contactRes.rows[0];
  if (!contact) return { error: "Customer not found", status: 404 };
  if (!contact.is_active) return { error: "Customer is inactive", status: 400 };
  if (!["customer", "both"].includes(contact.type)) {
    return { error: "Selected contact is not a customer", status: 400 };
  }

  const orderDate =
    d.order_date ?? (formatPlainDate(existing.order_date) || localTodayIso());
  if (isAfterTomorrow(orderDate)) {
    return { error: "Order date cannot be later than tomorrow", status: 400 };
  }
  const expectedDate =
    d.expected_date !== undefined
      ? d.expected_date
      : formatPlainDate(existing.expected_date);
  if (expectedDate && expectedDate < orderDate) {
    return { error: "Expected date must be on or after order date", status: 400 };
  }

  const val = await validateOrderItemsAndAccounts(client, userId, nextLines, false);
  if (!val.ok) return { error: val.error, status: 400 };

  const settingsRes = await client.query<{ business_state: string | null }>(
    `SELECT business_state FROM accounting_settings WHERE user_id = $1`,
    [userId]
  );
  const placeOfSupply =
    d.place_of_supply !== undefined ? d.place_of_supply : existing.place_of_supply;
  const bizState = normalizeStateCode(settingsRes.rows[0]?.business_state);
  const supplyState = normalizeStateCode(placeOfSupply);
  const isInterState =
    d.is_inter_state !== undefined
      ? d.is_inter_state
      : d.place_of_supply !== undefined && bizState && supplyState
      ? bizState !== supplyState
      : existing.is_inter_state;

  const discount = d.discount !== undefined ? d.discount : Number(existing.discount);
  const discountType = d.discount_type ?? existing.discount_type;
  const gstinSnapshot = contactChanged
    ? contact.gstin ?? null
    : existing.customer_gstin_snapshot;

  const computed = computeInvoicePaise({
    items: nextLines.map((l) => ({
      item_id: l.item_id ?? null,
      description: l.description,
      quantity: l.quantity,
      unit_price: l.unit_price,
      gst_rate: l.gst_rate,
      hsn_code: l.hsn_code ?? null,
    })),
    discount,
    discount_type: discountType,
    is_inter_state: isInterState,
  });

  const updRes = await client.query<{ id: string; [key: string]: unknown }>(
    `UPDATE accounting_sales_orders
     SET contact_id = $3,
         order_date = $4::date,
         expected_date = $5::date,
         reference = $6,
         place_of_supply = $7,
         customer_gstin_snapshot = $8,
         is_inter_state = $9,
         subtotal = $10::numeric,
         discount = $11::numeric,
         discount_type = $12,
         taxable_total = $13::numeric,
         cgst_total = $14::numeric,
         sgst_total = $15::numeric,
         igst_total = $16::numeric,
         tax_total = $17::numeric,
         total = $18::numeric,
         terms = $19,
         notes = $20,
         advance_details = $21,
         delivery_address = $22,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2
     RETURNING *`,
    [
      orderId,
      userId,
      nextContactId,
      orderDate,
      expectedDate,
      d.reference !== undefined ? d.reference : existing.reference,
      placeOfSupply,
      gstinSnapshot,
      isInterState,
      computed.subtotal,
      computed.discount,
      discountType,
      computed.taxable_total,
      computed.cgst_total,
      computed.sgst_total,
      computed.igst_total,
      computed.tax_total,
      computed.total,
      d.terms !== undefined ? d.terms : existing.terms,
      d.notes !== undefined ? d.notes : existing.notes,
      d.advance_details !== undefined ? d.advance_details : existing.advance_details,
      d.delivery_address !== undefined ? d.delivery_address : existing.delivery_address,
    ]
  );

  const keptIds: string[] = [];
  const savedLines: Record<string, unknown>[] = [];
  if (d.lines !== undefined) {
    for (let i = 0; i < computed.items.length; i += 1) {
      const line = computed.items[i];
      const raw = nextLines[i];
      const hsn =
        line.hsn_code ??
        (line.item_id ? val.itemHsnMap.get(line.item_id) ?? null : null);

      if (raw.id && exIds.includes(raw.id)) {
        keptIds.push(raw.id);
        const uLine = await client.query(
          `UPDATE accounting_sales_order_items
           SET item_id = $2, description = $3, hsn_code = $4,
               quantity = $5::numeric(12,3), unit_price = $6::numeric, gst_rate = $7::numeric,
               taxable_value = $8::numeric, cgst_amount = $9::numeric,
               sgst_amount = $10::numeric, igst_amount = $11::numeric,
               line_total = $12::numeric, sort_order = $13, updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [
            raw.id,
            line.item_id,
            line.description,
            hsn,
            line.quantity,
            line.unit_price,
            line.gst_rate,
            line.taxable_value,
            line.cgst_amount,
            line.sgst_amount,
            line.igst_amount,
            line.line_total,
            i,
          ]
        );
        savedLines.push(
          serializeOrderLine(uLine.rows[0], invoicedMap.get(raw.id) ?? 0, false)
        );
      } else {
        const insLine = await client.query(
          `INSERT INTO accounting_sales_order_items (
             sales_order_id, item_id, description, hsn_code, quantity,
             unit_price, gst_rate, taxable_value, cgst_amount, sgst_amount,
             igst_amount, line_total, sort_order
           ) VALUES (
             $1, $2, $3, $4, $5::numeric(12,3),
             $6::numeric, $7::numeric, $8::numeric, $9::numeric, $10::numeric,
             $11::numeric, $12::numeric, $13
           ) RETURNING *`,
          [
            orderId,
            line.item_id,
            line.description,
            hsn,
            line.quantity,
            line.unit_price,
            line.gst_rate,
            line.taxable_value,
            line.cgst_amount,
            line.sgst_amount,
            line.igst_amount,
            line.line_total,
            i,
          ]
        );
        savedLines.push(serializeOrderLine(insLine.rows[0], 0, false));
      }
    }

    const toSoftDelete = exIds.filter((eid) => !keptIds.includes(eid));
    if (toSoftDelete.length > 0) {
      await client.query(
        `UPDATE accounting_sales_order_items
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE id = ANY($1::uuid[]) AND sales_order_id = $2`,
        [toSoftDelete, orderId]
      );
    }
  } else {
    for (const ex of exLinesRes.rows) {
      savedLines.push(serializeOrderLine(ex, invoicedMap.get(ex.id) ?? 0, false));
    }
  }

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "sales_order.update",
    entityType: "sales_order",
    entityId: orderId,
    entityLabel: existing.order_number,
    summary: `Sales order ${existing.order_number} updated`,
    before: existing,
    after: updRes.rows[0],
    related: { contact_id: nextContactId },
  });

  if (existing.status === "confirmed") {
    await syncSalesOrderAutoCloseInTx(client, {
      userId,
      salesOrderId: orderId,
      triggerInvoiceId: null,
      audit,
    });
  }

  const orderedMilli = savedLines.reduce(
    (s, l) => s + toMilliQty(l.quantity as string),
    0
  );
  const invoicedMilli = savedLines.reduce(
    (s, l) => s + toMilliQty(l.invoiced_quantity as string),
    0
  );

  return {
    order: serializeOrderHeader(updRes.rows[0], {
      contact_name: contact.name,
      fulfilment: deriveOrderFulfilment(orderedMilli, invoicedMilli),
    }),
    lines: savedLines,
  };
}

export async function updatePurchaseOrderInTx(
  client: PoolClient,
  params: {
    userId: string;
    orderId: string;
    data: Partial<OrderInput>;
    audit: AuditContext | null;
  }
): Promise<
  | { order: Record<string, unknown>; lines: Record<string, unknown>[] }
  | { error: string; status: 400 | 404 }
> {
  const { userId, orderId, data: d, audit } = params;
  const ordRes = await client.query<{
    id: string;
    contact_id: string;
    order_number: string;
    status: OrderStatus;
    order_date: string;
    expected_date: string | null;
    reference: string | null;
    place_of_supply: string | null;
    vendor_gstin_snapshot: string | null;
    is_inter_state: boolean;
    discount: string | number;
    discount_type: "flat" | "percent";
    terms: string | null;
    notes: string | null;
    advance_details: string | null;
    delivery_address: string | null;
  }>(
    `SELECT * FROM accounting_purchase_orders
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [orderId, userId]
  );
  const existing = ordRes.rows[0];
  if (!existing) return { error: "Purchase order not found", status: 404 };
  if (existing.status === "closed" || existing.status === "cancelled") {
    return {
      error: `Cannot edit a ${existing.status} purchase order.`,
      status: 400,
    };
  }

  const exLinesRes = await client.query<{
    id: string;
    description: string;
    item_id: string | null;
    expense_account_id: string | null;
    hsn_code: string | null;
    quantity: string | number;
    unit_price: string | number;
    gst_rate: string | number;
    itc_eligible: boolean;
  }>(
    `SELECT id, description, item_id, expense_account_id, hsn_code,
            quantity, unit_price, gst_rate, itc_eligible
     FROM accounting_purchase_order_items
     WHERE purchase_order_id = $1 AND deleted_at IS NULL
     ORDER BY sort_order ASC, created_at ASC`,
    [orderId]
  );

  const exIds = exLinesRes.rows.map((l) => l.id);
  const billedMap = await getPurchaseOrderBilledQtyMap(client, userId, exIds);
  const anyBilled = Array.from(billedMap.values()).some((q) => q > 0);

  const nextContactId = d.contact_id ?? existing.contact_id;
  const contactChanged = nextContactId !== existing.contact_id;
  const nextLines: OrderLineInput[] =
    d.lines ??
    exLinesRes.rows.map((l) => ({
      id: l.id,
      item_id: l.item_id,
      expense_account_id: l.expense_account_id,
      description: l.description,
      hsn_code: l.hsn_code,
      quantity: Number(l.quantity),
      unit_price: Number(l.unit_price),
      gst_rate: Number(l.gst_rate),
      itc_eligible: l.itc_eligible,
    }));

  if (existing.status === "confirmed") {
    const check = validateConfirmedOrderEdit({
      existingLines: exLinesRes.rows.map((l) => ({
        id: l.id,
        description: l.description,
        invoicedMilli: billedMap.get(l.id) ?? 0,
      })),
      nextLines,
      contactChanged,
      anyInvoiced: anyBilled,
    });
    if (!check.ok) return { error: check.error, status: 400 };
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
    [nextContactId, userId]
  );
  const contact = contactRes.rows[0];
  if (!contact) return { error: "Vendor not found", status: 404 };
  if (!contact.is_active) return { error: "Vendor is inactive", status: 400 };
  if (!["vendor", "both"].includes(contact.type)) {
    return { error: "Selected contact is not a vendor", status: 400 };
  }

  const orderDate =
    d.order_date ?? (formatPlainDate(existing.order_date) || localTodayIso());
  if (isAfterTomorrow(orderDate)) {
    return { error: "Order date cannot be later than tomorrow", status: 400 };
  }
  const expectedDate =
    d.expected_date !== undefined
      ? d.expected_date
      : formatPlainDate(existing.expected_date);
  if (expectedDate && expectedDate < orderDate) {
    return { error: "Expected date must be on or after order date", status: 400 };
  }

  const val = await validateOrderItemsAndAccounts(client, userId, nextLines, true);
  if (!val.ok) return { error: val.error, status: 400 };

  const settingsRes = await client.query<{ business_state: string | null }>(
    `SELECT business_state FROM accounting_settings WHERE user_id = $1`,
    [userId]
  );
  const placeOfSupply =
    d.place_of_supply !== undefined ? d.place_of_supply : existing.place_of_supply;
  const bizState = normalizeStateCode(settingsRes.rows[0]?.business_state);
  const supplyState = normalizeStateCode(placeOfSupply);
  const isInterState =
    d.is_inter_state !== undefined
      ? d.is_inter_state
      : d.place_of_supply !== undefined && bizState && supplyState
      ? bizState !== supplyState
      : existing.is_inter_state;

  const discount = d.discount !== undefined ? d.discount : Number(existing.discount);
  const discountType = d.discount_type ?? existing.discount_type;
  const gstinSnapshot = contactChanged
    ? contact.gstin ?? null
    : existing.vendor_gstin_snapshot;

  const computed = computeInvoicePaise({
    items: nextLines.map((l) => ({
      item_id: l.item_id ?? null,
      description: l.description,
      quantity: l.quantity,
      unit_price: l.unit_price,
      gst_rate: l.gst_rate,
      hsn_code: l.hsn_code ?? null,
    })),
    discount,
    discount_type: discountType,
    is_inter_state: isInterState,
  });

  const updRes = await client.query<{ id: string; [key: string]: unknown }>(
    `UPDATE accounting_purchase_orders
     SET contact_id = $3,
         order_date = $4::date,
         expected_date = $5::date,
         reference = $6,
         place_of_supply = $7,
         vendor_gstin_snapshot = $8,
         is_inter_state = $9,
         subtotal = $10::numeric,
         discount = $11::numeric,
         discount_type = $12,
         taxable_total = $13::numeric,
         cgst_total = $14::numeric,
         sgst_total = $15::numeric,
         igst_total = $16::numeric,
         tax_total = $17::numeric,
         total = $18::numeric,
         terms = $19,
         notes = $20,
         advance_details = $21,
         delivery_address = $22,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2
     RETURNING *`,
    [
      orderId,
      userId,
      nextContactId,
      orderDate,
      expectedDate,
      d.reference !== undefined ? d.reference : existing.reference,
      placeOfSupply,
      gstinSnapshot,
      isInterState,
      computed.subtotal,
      computed.discount,
      discountType,
      computed.taxable_total,
      computed.cgst_total,
      computed.sgst_total,
      computed.igst_total,
      computed.tax_total,
      computed.total,
      d.terms !== undefined ? d.terms : existing.terms,
      d.notes !== undefined ? d.notes : existing.notes,
      d.advance_details !== undefined ? d.advance_details : existing.advance_details,
      d.delivery_address !== undefined ? d.delivery_address : existing.delivery_address,
    ]
  );

  const keptIds: string[] = [];
  const savedLines: Record<string, unknown>[] = [];
  if (d.lines !== undefined) {
    for (let i = 0; i < computed.items.length; i += 1) {
      const line = computed.items[i];
      const raw = nextLines[i];
      const hsn =
        line.hsn_code ??
        (line.item_id ? val.itemHsnMap.get(line.item_id) ?? null : null);

      if (raw.id && exIds.includes(raw.id)) {
        keptIds.push(raw.id);
        const uLine = await client.query(
          `UPDATE accounting_purchase_order_items
           SET item_id = $2, expense_account_id = $3, description = $4, hsn_code = $5,
               quantity = $6::numeric(12,3), unit_price = $7::numeric, gst_rate = $8::numeric,
               itc_eligible = $9, taxable_value = $10::numeric, cgst_amount = $11::numeric,
               sgst_amount = $12::numeric, igst_amount = $13::numeric,
               line_total = $14::numeric, sort_order = $15, updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [
            raw.id,
            line.item_id,
            raw.expense_account_id ?? null,
            line.description,
            hsn,
            line.quantity,
            line.unit_price,
            line.gst_rate,
            raw.itc_eligible ?? true,
            line.taxable_value,
            line.cgst_amount,
            line.sgst_amount,
            line.igst_amount,
            line.line_total,
            i,
          ]
        );
        savedLines.push(
          serializeOrderLine(uLine.rows[0], billedMap.get(raw.id) ?? 0, true)
        );
      } else {
        const insLine = await client.query(
          `INSERT INTO accounting_purchase_order_items (
             purchase_order_id, item_id, expense_account_id, description, hsn_code,
             quantity, unit_price, gst_rate, itc_eligible,
             taxable_value, cgst_amount, sgst_amount, igst_amount, line_total, sort_order
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6::numeric(12,3), $7::numeric, $8::numeric, $9,
             $10::numeric, $11::numeric, $12::numeric, $13::numeric, $14::numeric, $15
           ) RETURNING *`,
          [
            orderId,
            line.item_id,
            raw.expense_account_id ?? null,
            line.description,
            hsn,
            line.quantity,
            line.unit_price,
            line.gst_rate,
            raw.itc_eligible ?? true,
            line.taxable_value,
            line.cgst_amount,
            line.sgst_amount,
            line.igst_amount,
            line.line_total,
            i,
          ]
        );
        savedLines.push(serializeOrderLine(insLine.rows[0], 0, true));
      }
    }

    const toSoftDelete = exIds.filter((eid) => !keptIds.includes(eid));
    if (toSoftDelete.length > 0) {
      await client.query(
        `UPDATE accounting_purchase_order_items
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE id = ANY($1::uuid[]) AND purchase_order_id = $2`,
        [toSoftDelete, orderId]
      );
    }
  } else {
    for (const ex of exLinesRes.rows) {
      savedLines.push(serializeOrderLine(ex, billedMap.get(ex.id) ?? 0, true));
    }
  }

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "purchase_order.update",
    entityType: "purchase_order",
    entityId: orderId,
    entityLabel: existing.order_number,
    summary: `Purchase order ${existing.order_number} updated`,
    before: existing,
    after: updRes.rows[0],
    related: { contact_id: nextContactId },
  });

  if (existing.status === "confirmed") {
    await syncPurchaseOrderAutoCloseInTx(client, {
      userId,
      purchaseOrderId: orderId,
      triggerBillId: null,
      audit,
    });
  }

  const orderedMilli = savedLines.reduce(
    (s, l) => s + toMilliQty(l.quantity as string),
    0
  );
  const billedMilli = savedLines.reduce(
    (s, l) => s + toMilliQty(l.billed_quantity as string),
    0
  );

  return {
    order: serializeOrderHeader(updRes.rows[0], {
      contact_name: contact.name,
      fulfilment: deriveOrderFulfilment(orderedMilli, billedMilli),
    }),
    lines: savedLines,
  };
}

export async function changeSalesOrderStatusInTx(
  client: PoolClient,
  params: {
    userId: string;
    orderId: string;
    status: OrderStatus;
    closeReason?: string | null;
    audit: AuditContext | null;
  }
): Promise<{ order: Record<string, unknown> } | { error: string; status: 400 | 404 }> {
  const { userId, orderId, status: nextStatus, closeReason, audit } = params;
  const ordRes = await client.query<{
    id: string;
    order_number: string;
    status: OrderStatus;
    confirmed_at: string | null;
    closed_at: string | null;
    close_reason: string | null;
  }>(
    `SELECT id, order_number, status, confirmed_at, closed_at, close_reason
     FROM accounting_sales_orders
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [orderId, userId]
  );
  const ord = ordRes.rows[0];
  if (!ord) return { error: "Sales order not found", status: 404 };
  if (ord.status === nextStatus) {
    return { order: serializeOrderHeader(ord) };
  }
  if (!canTransitionOrderStatus(ord.status, nextStatus)) {
    return {
      error: `Cannot change sales order status from ${ord.status} to ${nextStatus}`,
      status: 400,
    };
  }

  if (nextStatus === "cancelled" || (ord.status === "confirmed" && nextStatus === "draft")) {
    const linked = await client.query<{ id: string }>(
      `SELECT id FROM accounting_invoices
       WHERE sales_order_id = $1 AND user_id = $2 AND deleted_at IS NULL AND status <> 'cancelled'
       LIMIT 1`,
      [orderId, userId]
    );
    if (linked.rows[0]) {
      return {
        error:
          nextStatus === "cancelled"
            ? "Invoices already exist for this order. Close it instead."
            : "Cannot revert to draft once invoices exist for this order.",
        status: 400,
      };
    }
  }

  const confirmedAt =
    nextStatus === "confirmed"
      ? ord.confirmed_at || new Date().toISOString()
      : nextStatus === "draft"
      ? null
      : ord.confirmed_at;
  const closedAt = nextStatus === "closed" ? new Date().toISOString() : null;
  const finalCloseReason =
    nextStatus === "closed" ? closeReason?.trim() || null : null;

  const upd = await client.query(
    `UPDATE accounting_sales_orders
     SET status = $3,
         confirmed_at = $4::timestamptz,
         closed_at = $5::timestamptz,
         close_reason = $6,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2
     RETURNING *`,
    [orderId, userId, nextStatus, confirmedAt, closedAt, finalCloseReason]
  );

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "sales_order.status_change",
    entityType: "sales_order",
    entityId: orderId,
    entityLabel: ord.order_number,
    summary: `Sales order ${ord.order_number} status ${ord.status} -> ${nextStatus}`,
    before: { status: ord.status, close_reason: ord.close_reason },
    after: { status: nextStatus, close_reason: finalCloseReason },
  });

  return { order: serializeOrderHeader(upd.rows[0]) };
}

export async function changePurchaseOrderStatusInTx(
  client: PoolClient,
  params: {
    userId: string;
    orderId: string;
    status: OrderStatus;
    closeReason?: string | null;
    audit: AuditContext | null;
  }
): Promise<{ order: Record<string, unknown> } | { error: string; status: 400 | 404 }> {
  const { userId, orderId, status: nextStatus, closeReason, audit } = params;
  const ordRes = await client.query<{
    id: string;
    order_number: string;
    status: OrderStatus;
    confirmed_at: string | null;
    closed_at: string | null;
    close_reason: string | null;
  }>(
    `SELECT id, order_number, status, confirmed_at, closed_at, close_reason
     FROM accounting_purchase_orders
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [orderId, userId]
  );
  const ord = ordRes.rows[0];
  if (!ord) return { error: "Purchase order not found", status: 404 };
  if (ord.status === nextStatus) {
    return { order: serializeOrderHeader(ord) };
  }
  if (!canTransitionOrderStatus(ord.status, nextStatus)) {
    return {
      error: `Cannot change purchase order status from ${ord.status} to ${nextStatus}`,
      status: 400,
    };
  }

  if (nextStatus === "cancelled" || (ord.status === "confirmed" && nextStatus === "draft")) {
    const linked = await client.query<{ id: string }>(
      `SELECT id FROM accounting_bills
       WHERE purchase_order_id = $1 AND user_id = $2 AND deleted_at IS NULL AND status <> 'cancelled'
       LIMIT 1`,
      [orderId, userId]
    );
    if (linked.rows[0]) {
      return {
        error:
          nextStatus === "cancelled"
            ? "Bills already exist for this order. Close it instead."
            : "Cannot revert to draft once bills exist for this order.",
        status: 400,
      };
    }
  }

  const confirmedAt =
    nextStatus === "confirmed"
      ? ord.confirmed_at || new Date().toISOString()
      : nextStatus === "draft"
      ? null
      : ord.confirmed_at;
  const closedAt = nextStatus === "closed" ? new Date().toISOString() : null;
  const finalCloseReason =
    nextStatus === "closed" ? closeReason?.trim() || null : null;

  const upd = await client.query(
    `UPDATE accounting_purchase_orders
     SET status = $3,
         confirmed_at = $4::timestamptz,
         closed_at = $5::timestamptz,
         close_reason = $6,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2
     RETURNING *`,
    [orderId, userId, nextStatus, confirmedAt, closedAt, finalCloseReason]
  );

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "purchase_order.status_change",
    entityType: "purchase_order",
    entityId: orderId,
    entityLabel: ord.order_number,
    summary: `Purchase order ${ord.order_number} status ${ord.status} -> ${nextStatus}`,
    before: { status: ord.status, close_reason: ord.close_reason },
    after: { status: nextStatus, close_reason: finalCloseReason },
  });

  return { order: serializeOrderHeader(upd.rows[0]) };
}

export async function deleteSalesOrderInTx(
  client: PoolClient,
  params: { userId: string; orderId: string; audit: AuditContext | null }
): Promise<{ ok: true } | { error: string; status: 400 | 404 }> {
  const { userId, orderId, audit } = params;
  const res = await client.query<{
    id: string;
    order_number: string;
    status: OrderStatus;
  }>(
    `SELECT id, order_number, status
     FROM accounting_sales_orders
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [orderId, userId]
  );
  const ord = res.rows[0];
  if (!ord) return { error: "Sales order not found", status: 404 };
  if (ord.status !== "draft" && ord.status !== "cancelled") {
    return {
      error: "Only draft or cancelled sales orders can be deleted.",
      status: 400,
    };
  }
  const linked = await client.query<{ id: string }>(
    `SELECT id FROM accounting_invoices
     WHERE sales_order_id = $1 AND user_id = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [orderId, userId]
  );
  if (linked.rows[0]) {
    return {
      error: "Cannot delete sales order with linked invoices.",
      status: 400,
    };
  }

  await client.query(
    `UPDATE accounting_sales_orders
     SET deleted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND user_id = $2`,
    [orderId, userId]
  );
  await client.query(
    `UPDATE accounting_sales_order_items
     SET deleted_at = NOW(), updated_at = NOW()
     WHERE sales_order_id = $1 AND deleted_at IS NULL`,
    [orderId]
  );

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "sales_order.delete",
    entityType: "sales_order",
    entityId: orderId,
    entityLabel: ord.order_number,
    summary: `Sales order ${ord.order_number} deleted`,
    before: ord,
  });

  return { ok: true };
}

export async function deletePurchaseOrderInTx(
  client: PoolClient,
  params: { userId: string; orderId: string; audit: AuditContext | null }
): Promise<{ ok: true } | { error: string; status: 400 | 404 }> {
  const { userId, orderId, audit } = params;
  const res = await client.query<{
    id: string;
    order_number: string;
    status: OrderStatus;
  }>(
    `SELECT id, order_number, status
     FROM accounting_purchase_orders
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [orderId, userId]
  );
  const ord = res.rows[0];
  if (!ord) return { error: "Purchase order not found", status: 404 };
  if (ord.status !== "draft" && ord.status !== "cancelled") {
    return {
      error: "Only draft or cancelled purchase orders can be deleted.",
      status: 400,
    };
  }
  const linked = await client.query<{ id: string }>(
    `SELECT id FROM accounting_bills
     WHERE purchase_order_id = $1 AND user_id = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [orderId, userId]
  );
  if (linked.rows[0]) {
    return {
      error: "Cannot delete purchase order with linked bills.",
      status: 400,
    };
  }

  await client.query(
    `UPDATE accounting_purchase_orders
     SET deleted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND user_id = $2`,
    [orderId, userId]
  );
  await client.query(
    `UPDATE accounting_purchase_order_items
     SET deleted_at = NOW(), updated_at = NOW()
     WHERE purchase_order_id = $1 AND deleted_at IS NULL`,
    [orderId]
  );

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "purchase_order.delete",
    entityType: "purchase_order",
    entityId: orderId,
    entityLabel: ord.order_number,
    summary: `Purchase order ${ord.order_number} deleted`,
    before: ord,
  });

  return { ok: true };
}

export async function duplicateSalesOrderInTx(
  client: PoolClient,
  params: { userId: string; orderId: string; audit: AuditContext | null }
) {
  const { userId, orderId, audit } = params;
  const ordRes = await client.query<{
    id: string;
    contact_id: string;
    order_number: string;
    expected_date: string | null;
    reference: string | null;
    place_of_supply: string | null;
    is_inter_state: boolean;
    discount: string | number;
    discount_type: "flat" | "percent";
    terms: string | null;
    notes: string | null;
    advance_details: string | null;
    delivery_address: string | null;
  }>(
    `SELECT * FROM accounting_sales_orders
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [orderId, userId]
  );
  const ord = ordRes.rows[0];
  if (!ord) return { error: "Sales order not found", status: 404 as const };

  const linesRes = await client.query<{
    item_id: string | null;
    description: string;
    hsn_code: string | null;
    quantity: string | number;
    unit_price: string | number;
    gst_rate: string | number;
  }>(
    `SELECT item_id, description, hsn_code, quantity, unit_price, gst_rate
     FROM accounting_sales_order_items
     WHERE sales_order_id = $1 AND deleted_at IS NULL
     ORDER BY sort_order ASC, created_at ASC`,
    [orderId]
  );

  const today = localTodayIso();
  const copiedExpected = formatPlainDate(ord.expected_date);
  const created = await createSalesOrderInTx(client, {
    userId,
    audit: null, // we record sales_order.duplicate below instead of duplicate .create
    data: {
      contact_id: ord.contact_id,
      order_date: today,
      expected_date: copiedExpected && copiedExpected >= today ? copiedExpected : null,
      reference: ord.reference,
      place_of_supply: ord.place_of_supply,
      is_inter_state: ord.is_inter_state,
      discount: Number(ord.discount),
      discount_type: ord.discount_type,
      terms: ord.terms,
      notes: ord.notes,
      lines: linesRes.rows.map((l) => ({
        item_id: l.item_id,
        description: l.description,
        hsn_code: l.hsn_code,
        quantity: Number(l.quantity),
        unit_price: Number(l.unit_price),
        gst_rate: Number(l.gst_rate),
      })),
    },
  });
  if ("error" in created) return created;

  const newOrdId = String(created.order.id);
  const newOrdNum = String(created.order.order_number);
  await recordAudit(client, {
    userId,
    actor: audit,
    action: "sales_order.duplicate",
    entityType: "sales_order",
    entityId: newOrdId,
    entityLabel: newOrdNum,
    summary: `Sales order ${newOrdNum} duplicated from ${ord.order_number}`,
    after: created.order,
    related: { source_sales_order_id: orderId },
  });

  return created;
}

export async function duplicatePurchaseOrderInTx(
  client: PoolClient,
  params: { userId: string; orderId: string; audit: AuditContext | null }
) {
  const { userId, orderId, audit } = params;
  const ordRes = await client.query<{
    id: string;
    contact_id: string;
    order_number: string;
    expected_date: string | null;
    reference: string | null;
    place_of_supply: string | null;
    is_inter_state: boolean;
    discount: string | number;
    discount_type: "flat" | "percent";
    terms: string | null;
    notes: string | null;
    advance_details: string | null;
    delivery_address: string | null;
  }>(
    `SELECT * FROM accounting_purchase_orders
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [orderId, userId]
  );
  const ord = ordRes.rows[0];
  if (!ord) return { error: "Purchase order not found", status: 404 as const };

  const linesRes = await client.query<{
    item_id: string | null;
    expense_account_id: string | null;
    description: string;
    hsn_code: string | null;
    quantity: string | number;
    unit_price: string | number;
    gst_rate: string | number;
    itc_eligible: boolean;
  }>(
    `SELECT item_id, expense_account_id, description, hsn_code, quantity, unit_price, gst_rate, itc_eligible
     FROM accounting_purchase_order_items
     WHERE purchase_order_id = $1 AND deleted_at IS NULL
     ORDER BY sort_order ASC, created_at ASC`,
    [orderId]
  );

  const today = localTodayIso();
  const copiedExpected = formatPlainDate(ord.expected_date);
  const created = await createPurchaseOrderInTx(client, {
    userId,
    audit: null,
    data: {
      contact_id: ord.contact_id,
      order_date: today,
      expected_date: copiedExpected && copiedExpected >= today ? copiedExpected : null,
      reference: ord.reference,
      place_of_supply: ord.place_of_supply,
      is_inter_state: ord.is_inter_state,
      discount: Number(ord.discount),
      discount_type: ord.discount_type,
      terms: ord.terms,
      notes: ord.notes,
      lines: linesRes.rows.map((l) => ({
        item_id: l.item_id,
        expense_account_id: l.expense_account_id,
        description: l.description,
        hsn_code: l.hsn_code,
        quantity: Number(l.quantity),
        unit_price: Number(l.unit_price),
        gst_rate: Number(l.gst_rate),
        itc_eligible: l.itc_eligible,
      })),
    },
  });
  if ("error" in created) return created;

  const newOrdId = String(created.order.id);
  const newOrdNum = String(created.order.order_number);
  await recordAudit(client, {
    userId,
    actor: audit,
    action: "purchase_order.duplicate",
    entityType: "purchase_order",
    entityId: newOrdId,
    entityLabel: newOrdNum,
    summary: `Purchase order ${newOrdNum} duplicated from ${ord.order_number}`,
    after: created.order,
    related: { source_purchase_order_id: orderId },
  });

  return created;
}

export async function syncSalesOrderAutoCloseInTx(
  client: PoolClient,
  params: {
    userId: string;
    salesOrderId: string;
    triggerInvoiceId: string | null;
    audit: AuditContext | null;
  }
) {
  const { userId, salesOrderId, triggerInvoiceId, audit } = params;
  const ordRes = await client.query<{
    id: string;
    order_number: string;
    status: OrderStatus;
  }>(
    `SELECT id, order_number, status
     FROM accounting_sales_orders
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [salesOrderId, userId]
  );
  const ord = ordRes.rows[0];
  if (!ord || ord.status !== "confirmed") return;

  const linesRes = await client.query<{ id: string; quantity: string }>(
    `SELECT id, quantity::text AS quantity
     FROM accounting_sales_order_items
     WHERE sales_order_id = $1 AND deleted_at IS NULL`,
    [salesOrderId]
  );
  if (linesRes.rows.length === 0) return;

  const invMap = await getSalesOrderInvoicedQtyMap(
    client,
    userId,
    linesRes.rows.map((l) => l.id)
  );
  const allComplete = linesRes.rows.every(
    (l) => (invMap.get(l.id) ?? 0) >= toMilliQty(l.quantity)
  );
  if (!allComplete) return;

  await client.query(
    `UPDATE accounting_sales_orders
     SET status = 'closed',
         closed_at = NOW(),
         close_reason = 'Fully invoiced',
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2`,
    [salesOrderId, userId]
  );

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "sales_order.auto_close",
    entityType: "sales_order",
    entityId: salesOrderId,
    entityLabel: ord.order_number,
    summary: `Sales order ${ord.order_number} auto-closed (Fully invoiced)`,
    before: { status: "confirmed" },
    after: { status: "closed", close_reason: "Fully invoiced" },
    related: triggerInvoiceId ? { invoice_id: triggerInvoiceId } : null,
  });
}

export async function syncSalesOrderAutoReopenInTx(
  client: PoolClient,
  params: {
    userId: string;
    salesOrderId: string;
    triggerInvoiceId: string | null;
    audit: AuditContext | null;
  }
) {
  const { userId, salesOrderId, triggerInvoiceId, audit } = params;
  const ordRes = await client.query<{
    id: string;
    order_number: string;
    status: OrderStatus;
    close_reason: string | null;
  }>(
    `SELECT id, order_number, status, close_reason
     FROM accounting_sales_orders
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [salesOrderId, userId]
  );
  const ord = ordRes.rows[0];
  if (!ord || ord.status !== "closed") return;

  const linesRes = await client.query<{ id: string; quantity: string }>(
    `SELECT id, quantity::text AS quantity
     FROM accounting_sales_order_items
     WHERE sales_order_id = $1 AND deleted_at IS NULL`,
    [salesOrderId]
  );
  const invMap = await getSalesOrderInvoicedQtyMap(
    client,
    userId,
    linesRes.rows.map((l) => l.id)
  );
  const hasRemaining = linesRes.rows.some(
    (l) => (invMap.get(l.id) ?? 0) < toMilliQty(l.quantity)
  );
  if (!hasRemaining) return;

  await client.query(
    `UPDATE accounting_sales_orders
     SET status = 'confirmed',
         closed_at = NULL,
         close_reason = NULL,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2`,
    [salesOrderId, userId]
  );

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "sales_order.auto_reopen",
    entityType: "sales_order",
    entityId: salesOrderId,
    entityLabel: ord.order_number,
    summary: `Sales order ${ord.order_number} auto-reopened`,
    before: { status: "closed", close_reason: ord.close_reason },
    after: { status: "confirmed", close_reason: null },
    related: triggerInvoiceId ? { invoice_id: triggerInvoiceId } : null,
  });
}

export async function syncPurchaseOrderAutoCloseInTx(
  client: PoolClient,
  params: {
    userId: string;
    purchaseOrderId: string;
    triggerBillId: string | null;
    audit: AuditContext | null;
  }
) {
  const { userId, purchaseOrderId, triggerBillId, audit } = params;
  const ordRes = await client.query<{
    id: string;
    order_number: string;
    status: OrderStatus;
  }>(
    `SELECT id, order_number, status
     FROM accounting_purchase_orders
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [purchaseOrderId, userId]
  );
  const ord = ordRes.rows[0];
  if (!ord || ord.status !== "confirmed") return;

  const linesRes = await client.query<{ id: string; quantity: string }>(
    `SELECT id, quantity::text AS quantity
     FROM accounting_purchase_order_items
     WHERE purchase_order_id = $1 AND deleted_at IS NULL`,
    [purchaseOrderId]
  );
  if (linesRes.rows.length === 0) return;

  const billMap = await getPurchaseOrderBilledQtyMap(
    client,
    userId,
    linesRes.rows.map((l) => l.id)
  );
  const allComplete = linesRes.rows.every(
    (l) => (billMap.get(l.id) ?? 0) >= toMilliQty(l.quantity)
  );
  if (!allComplete) return;

  await client.query(
    `UPDATE accounting_purchase_orders
     SET status = 'closed',
         closed_at = NOW(),
         close_reason = 'Fully billed',
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2`,
    [purchaseOrderId, userId]
  );

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "purchase_order.auto_close",
    entityType: "purchase_order",
    entityId: purchaseOrderId,
    entityLabel: ord.order_number,
    summary: `Purchase order ${ord.order_number} auto-closed (Fully billed)`,
    before: { status: "confirmed" },
    after: { status: "closed", close_reason: "Fully billed" },
    related: triggerBillId ? { bill_id: triggerBillId } : null,
  });
}

export async function syncPurchaseOrderAutoReopenInTx(
  client: PoolClient,
  params: {
    userId: string;
    purchaseOrderId: string;
    triggerBillId: string | null;
    audit: AuditContext | null;
  }
) {
  const { userId, purchaseOrderId, triggerBillId, audit } = params;
  const ordRes = await client.query<{
    id: string;
    order_number: string;
    status: OrderStatus;
    close_reason: string | null;
  }>(
    `SELECT id, order_number, status, close_reason
     FROM accounting_purchase_orders
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [purchaseOrderId, userId]
  );
  const ord = ordRes.rows[0];
  if (!ord || ord.status !== "closed") return;

  const linesRes = await client.query<{ id: string; quantity: string }>(
    `SELECT id, quantity::text AS quantity
     FROM accounting_purchase_order_items
     WHERE purchase_order_id = $1 AND deleted_at IS NULL`,
    [purchaseOrderId]
  );
  const billMap = await getPurchaseOrderBilledQtyMap(
    client,
    userId,
    linesRes.rows.map((l) => l.id)
  );
  const hasRemaining = linesRes.rows.some(
    (l) => (billMap.get(l.id) ?? 0) < toMilliQty(l.quantity)
  );
  if (!hasRemaining) return;

  await client.query(
    `UPDATE accounting_purchase_orders
     SET status = 'confirmed',
         closed_at = NULL,
         close_reason = NULL,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2`,
    [purchaseOrderId, userId]
  );

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "purchase_order.auto_reopen",
    entityType: "purchase_order",
    entityId: purchaseOrderId,
    entityLabel: ord.order_number,
    summary: `Purchase order ${ord.order_number} auto-reopened`,
    before: { status: "closed", close_reason: ord.close_reason },
    after: { status: "confirmed", close_reason: null },
    related: triggerBillId ? { bill_id: triggerBillId } : null,
  });
}

export async function validateInvoiceAgainstSalesOrderInTx(
  client: PoolClient,
  params: {
    userId: string;
    salesOrderId: string;
    excludeInvoiceId?: string | null;
    lines: Array<{ sales_order_item_id?: string | null; quantity: number }>;
  }
): Promise<{ ok: true } | { ok: false; error: string; status: 400 | 404 }> {
  const ordRes = await client.query<{ id: string }>(
    `SELECT id FROM accounting_sales_orders
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [params.salesOrderId, params.userId]
  );
  if (!ordRes.rows[0]) {
    return { ok: false, error: "Linked sales order not found", status: 404 };
  }

  const orderLinesRes = await client.query<{
    id: string;
    description: string;
    quantity: string;
  }>(
    `SELECT id, description, quantity::text AS quantity
     FROM accounting_sales_order_items
     WHERE sales_order_id = $1 AND deleted_at IS NULL`,
    [params.salesOrderId]
  );
  const ordLineMap = new Map(orderLinesRes.rows.map((l) => [l.id, l]));
  const invMap = await getSalesOrderInvoicedQtyMap(
    client,
    params.userId,
    orderLinesRes.rows.map((l) => l.id),
    params.excludeInvoiceId
  );

  const reqSumByItem = new Map<string, number>();
  for (const l of params.lines) {
    if (!l.sales_order_item_id) continue;
    if (!ordLineMap.has(l.sales_order_item_id)) {
      return {
        ok: false,
        error: "Referenced sales_order_item_id does not belong to the linked sales order",
        status: 400,
      };
    }
    reqSumByItem.set(
      l.sales_order_item_id,
      (reqSumByItem.get(l.sales_order_item_id) ?? 0) + toMilliQty(l.quantity)
    );
  }

  for (const [itemId, reqMilli] of reqSumByItem.entries()) {
    const ordLine = ordLineMap.get(itemId)!;
    const remMilli = Math.max(
      0,
      toMilliQty(ordLine.quantity) - (invMap.get(itemId) ?? 0)
    );
    if (reqMilli > remMilli) {
      return {
        ok: false,
        error: `Quantity for "${ordLine.description}" exceeds remaining order quantity (${formatMilliQty(remMilli)}).`,
        status: 400,
      };
    }
  }
  return { ok: true };
}

export async function validateBillAgainstPurchaseOrderInTx(
  client: PoolClient,
  params: {
    userId: string;
    purchaseOrderId: string;
    excludeBillId?: string | null;
    lines: Array<{ purchase_order_item_id?: string | null; quantity: number }>;
  }
): Promise<{ ok: true } | { ok: false; error: string; status: 400 | 404 }> {
  const ordRes = await client.query<{ id: string }>(
    `SELECT id FROM accounting_purchase_orders
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [params.purchaseOrderId, params.userId]
  );
  if (!ordRes.rows[0]) {
    return { ok: false, error: "Linked purchase order not found", status: 404 };
  }

  const orderLinesRes = await client.query<{
    id: string;
    description: string;
    quantity: string;
  }>(
    `SELECT id, description, quantity::text AS quantity
     FROM accounting_purchase_order_items
     WHERE purchase_order_id = $1 AND deleted_at IS NULL`,
    [params.purchaseOrderId]
  );
  const ordLineMap = new Map(orderLinesRes.rows.map((l) => [l.id, l]));
  const billMap = await getPurchaseOrderBilledQtyMap(
    client,
    params.userId,
    orderLinesRes.rows.map((l) => l.id),
    params.excludeBillId
  );

  const reqSumByItem = new Map<string, number>();
  for (const l of params.lines) {
    if (!l.purchase_order_item_id) continue;
    if (!ordLineMap.has(l.purchase_order_item_id)) {
      return {
        ok: false,
        error: "Referenced purchase_order_item_id does not belong to the linked purchase order",
        status: 400,
      };
    }
    reqSumByItem.set(
      l.purchase_order_item_id,
      (reqSumByItem.get(l.purchase_order_item_id) ?? 0) + toMilliQty(l.quantity)
    );
  }

  for (const [itemId, reqMilli] of reqSumByItem.entries()) {
    const ordLine = ordLineMap.get(itemId)!;
    const remMilli = Math.max(
      0,
      toMilliQty(ordLine.quantity) - (billMap.get(itemId) ?? 0)
    );
    if (reqMilli > remMilli) {
      return {
        ok: false,
        error: `Quantity for "${ordLine.description}" exceeds remaining order quantity (${formatMilliQty(remMilli)}).`,
        status: 400,
      };
    }
  }
  return { ok: true };
}

export async function convertSalesOrderInTx(
  client: PoolClient,
  params: {
    userId: string;
    orderId: string;
    lines: ConvertOrderLineInput[];
    issueDate?: string;
    dueDate?: string | null;
    status?: "draft" | "sent";
    afterWriteHook?: (client: PoolClient, invoiceId: string) => Promise<void>;
    audit: AuditContext | null;
  }
) {
  const {
    userId,
    orderId,
    lines,
    issueDate,
    dueDate,
    status = "draft",
    afterWriteHook,
    audit,
  } = params;

  const ordRes = await client.query<{
    id: string;
    contact_id: string;
    order_number: string;
    status: OrderStatus;
    place_of_supply: string | null;
    customer_gstin_snapshot: string | null;
    is_inter_state: boolean;
    subtotal: string;
    discount: string;
    terms: string | null;
    notes: string | null;
    advance_details: string | null;
    delivery_address: string | null;
  }>(
    `SELECT * FROM accounting_sales_orders
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [orderId, userId]
  );
  const ord = ordRes.rows[0];
  if (!ord) return { error: "Sales order not found", status: 404 as const };
  if (ord.status !== "confirmed") {
    return {
      error: "Only confirmed sales orders can be converted to an invoice.",
      status: 400 as const,
    };
  }

  const ordLinesRes = await client.query<{
    id: string;
    item_id: string | null;
    description: string;
    hsn_code: string | null;
    quantity: string;
    unit_price: string;
    gst_rate: string;
  }>(
    `SELECT id, item_id, description, hsn_code, quantity::text AS quantity,
            unit_price::text AS unit_price, gst_rate::text AS gst_rate
     FROM accounting_sales_order_items
     WHERE sales_order_id = $1 AND deleted_at IS NULL
     ORDER BY sort_order ASC, created_at ASC`,
    [orderId]
  );
  const ordLineMap = new Map(ordLinesRes.rows.map((l) => [l.id, l]));
  const invMap = await getSalesOrderInvoicedQtyMap(
    client,
    userId,
    ordLinesRes.rows.map((l) => l.id)
  );

  // Sum duplicates if same order_item_id appears more than once
  const reqQtyByLine = new Map<string, number>();
  for (const reqLine of lines) {
    const ordLine = ordLineMap.get(reqLine.order_item_id);
    if (!ordLine) {
      return {
        error: `Order item ${reqLine.order_item_id} not found on this sales order`,
        status: 400 as const,
      };
    }
    const qMilli = toMilliQty(reqLine.quantity);
    if (qMilli <= 0) {
      return { error: "Conversion quantity must be greater than 0", status: 400 as const };
    }
    reqQtyByLine.set(
      reqLine.order_item_id,
      (reqQtyByLine.get(reqLine.order_item_id) ?? 0) + qMilli
    );
  }

  for (const [id, qMilli] of reqQtyByLine.entries()) {
    const ordLine = ordLineMap.get(id)!;
    const remMilli = Math.max(
      0,
      toMilliQty(ordLine.quantity) - (invMap.get(id) ?? 0)
    );
    if (qMilli > remMilli) {
      return {
        error: `Quantity for "${ordLine.description}" exceeds remaining quantity (${formatMilliQty(remMilli)}).`,
        status: 400 as const,
      };
    }
  }

  // Check if all remaining quantities across the entire order are satisfied
  const isFinalConversion = ordLinesRes.rows.every((l) => {
    const already = invMap.get(l.id) ?? 0;
    const adding = reqQtyByLine.get(l.id) ?? 0;
    return already + adding >= toMilliQty(l.quantity);
  });

  const prevTotalsRes = await client.query<{
    prev_discount: string;
    prev_subtotal: string;
  }>(
    `SELECT COALESCE(SUM(discount), 0)::text AS prev_discount,
            COALESCE(SUM(subtotal), 0)::text AS prev_subtotal
     FROM accounting_invoices
     WHERE sales_order_id = $1 AND user_id = $2 AND deleted_at IS NULL AND status <> 'cancelled'`,
    [orderId, userId]
  );
  const convertedGrossPaise = lines.reduce((sum, reqLine) => {
    const ordLine = ordLineMap.get(reqLine.order_item_id)!;
    return sum + computeLineGrossPaise(reqLine.quantity, ordLine.unit_price);
  }, 0);

  const discountPaise = computePartialConversionDiscountPaise({
    orderDiscountPaise: toPaise(ord.discount),
    alreadyConvertedDiscountPaise: toPaise(prevTotalsRes.rows[0]?.prev_discount ?? 0),
    orderSubtotalPaise: toPaise(ord.subtotal),
    alreadyConvertedSubtotalPaise: toPaise(prevTotalsRes.rows[0]?.prev_subtotal ?? 0),
    convertedGrossPaise,
    isFinalConversion,
  });

  const created = await createInvoiceInTx(client, {
    userId,
    salesOrderId: orderId,
    customerGstinSnapshotOverride: ord.customer_gstin_snapshot,
    audit,
    afterWriteHook,
    data: {
      contact_id: ord.contact_id,
      status,
      issue_date: issueDate,
      due_date: dueDate ?? null,
      discount: fromPaiseNumber(discountPaise),
      discount_type: "flat",
      is_inter_state: ord.is_inter_state,
      place_of_supply: ord.place_of_supply,
      terms: ord.terms,
      notes: ord.notes,
      items: lines.map((reqLine) => {
        const ordLine = ordLineMap.get(reqLine.order_item_id)!;
        return {
          item_id: ordLine.item_id,
          sales_order_item_id: ordLine.id,
          description: ordLine.description,
          hsn_code: ordLine.hsn_code,
          quantity: reqLine.quantity,
          unit_price: Number(ordLine.unit_price),
          gst_rate: Number(ordLine.gst_rate),
        };
      }),
    },
  });

  if ("error" in created) return created;

  const invId = String(created.invoice.id);
  const invNum = String((created.invoice as Record<string, unknown>).invoice_number);

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "sales_order.convert",
    entityType: "sales_order",
    entityId: orderId,
    entityLabel: ord.order_number,
    summary: `Sales order ${ord.order_number} converted to invoice ${invNum}`,
    related: { invoice_id: invId, invoice_number: invNum },
  });

  await syncSalesOrderAutoCloseInTx(client, {
    userId,
    salesOrderId: orderId,
    triggerInvoiceId: invId,
    audit,
  });

  return created;
}

export async function convertPurchaseOrderInTx(
  client: PoolClient,
  params: {
    userId: string;
    orderId: string;
    lines: ConvertOrderLineInput[];
    billNumber: string;
    billDate?: string;
    dueDate?: string | null;
    status?: "draft" | "open";
    afterWriteHook?: (client: PoolClient, billId: string) => Promise<void>;
    audit: AuditContext | null;
  }
) {
  const {
    userId,
    orderId,
    lines,
    billNumber,
    billDate,
    dueDate,
    status = "draft",
    afterWriteHook,
    audit,
  } = params;

  const ordRes = await client.query<{
    id: string;
    contact_id: string;
    order_number: string;
    status: OrderStatus;
    place_of_supply: string | null;
    is_inter_state: boolean;
    subtotal: string;
    discount: string;
    notes: string | null;
  }>(
    `SELECT * FROM accounting_purchase_orders
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [orderId, userId]
  );
  const ord = ordRes.rows[0];
  if (!ord) return { error: "Purchase order not found", status: 404 as const };
  if (ord.status !== "confirmed") {
    return {
      error: "Only confirmed purchase orders can be converted to a bill.",
      status: 400 as const,
    };
  }

  const ordLinesRes = await client.query<{
    id: string;
    item_id: string | null;
    expense_account_id: string | null;
    description: string;
    hsn_code: string | null;
    quantity: string;
    unit_price: string;
    gst_rate: string;
    itc_eligible: boolean;
  }>(
    `SELECT id, item_id, expense_account_id, description, hsn_code,
            quantity::text AS quantity, unit_price::text AS unit_price,
            gst_rate::text AS gst_rate, itc_eligible
     FROM accounting_purchase_order_items
     WHERE purchase_order_id = $1 AND deleted_at IS NULL
     ORDER BY sort_order ASC, created_at ASC`,
    [orderId]
  );
  const ordLineMap = new Map(ordLinesRes.rows.map((l) => [l.id, l]));
  const billMap = await getPurchaseOrderBilledQtyMap(
    client,
    userId,
    ordLinesRes.rows.map((l) => l.id)
  );

  const reqQtyByLine = new Map<string, number>();
  for (const reqLine of lines) {
    const ordLine = ordLineMap.get(reqLine.order_item_id);
    if (!ordLine) {
      return {
        error: `Order item ${reqLine.order_item_id} not found on this purchase order`,
        status: 400 as const,
      };
    }
    const qMilli = toMilliQty(reqLine.quantity);
    if (qMilli <= 0) {
      return { error: "Conversion quantity must be greater than 0", status: 400 as const };
    }
    reqQtyByLine.set(
      reqLine.order_item_id,
      (reqQtyByLine.get(reqLine.order_item_id) ?? 0) + qMilli
    );
  }

  for (const [id, qMilli] of reqQtyByLine.entries()) {
    const ordLine = ordLineMap.get(id)!;
    const remMilli = Math.max(
      0,
      toMilliQty(ordLine.quantity) - (billMap.get(id) ?? 0)
    );
    if (qMilli > remMilli) {
      return {
        error: `Quantity for "${ordLine.description}" exceeds remaining quantity (${formatMilliQty(remMilli)}).`,
        status: 400 as const,
      };
    }
  }

  const isFinalConversion = ordLinesRes.rows.every((l) => {
    const already = billMap.get(l.id) ?? 0;
    const adding = reqQtyByLine.get(l.id) ?? 0;
    return already + adding >= toMilliQty(l.quantity);
  });

  const prevTotalsRes = await client.query<{
    prev_discount: string;
    prev_subtotal: string;
  }>(
    `SELECT COALESCE(SUM(discount), 0)::text AS prev_discount,
            COALESCE(SUM(subtotal), 0)::text AS prev_subtotal
     FROM accounting_bills
     WHERE purchase_order_id = $1 AND user_id = $2 AND deleted_at IS NULL AND status <> 'cancelled'`,
    [orderId, userId]
  );
  const convertedGrossPaise = lines.reduce((sum, reqLine) => {
    const ordLine = ordLineMap.get(reqLine.order_item_id)!;
    return sum + computeLineGrossPaise(reqLine.quantity, ordLine.unit_price);
  }, 0);

  const discountPaise = computePartialConversionDiscountPaise({
    orderDiscountPaise: toPaise(ord.discount),
    alreadyConvertedDiscountPaise: toPaise(prevTotalsRes.rows[0]?.prev_discount ?? 0),
    orderSubtotalPaise: toPaise(ord.subtotal),
    alreadyConvertedSubtotalPaise: toPaise(prevTotalsRes.rows[0]?.prev_subtotal ?? 0),
    convertedGrossPaise,
    isFinalConversion,
  });

  const created = await createBillInTx(client, {
    userId,
    purchaseOrderId: orderId,
    audit,
    afterWriteHook,
    data: {
      contact_id: ord.contact_id,
      bill_number: billNumber,
      status,
      bill_date: billDate,
      due_date: dueDate ?? null,
      discount: fromPaiseNumber(discountPaise),
      discount_type: "flat",
      is_inter_state: ord.is_inter_state,
      place_of_supply: ord.place_of_supply,
      notes: ord.notes,
      items: lines.map((reqLine) => {
        const ordLine = ordLineMap.get(reqLine.order_item_id)!;
        return {
          item_id: ordLine.item_id,
          expense_account_id: ordLine.expense_account_id,
          purchase_order_item_id: ordLine.id,
          description: ordLine.description,
          hsn_code: ordLine.hsn_code,
          quantity: reqLine.quantity,
          unit_price: Number(ordLine.unit_price),
          gst_rate: Number(ordLine.gst_rate),
          itc_eligible: ordLine.itc_eligible,
        };
      }),
    },
  });

  if ("error" in created) return created;

  const billId = String(created.bill.id);
  const billNum = String((created.bill as Record<string, unknown>).bill_number);

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "purchase_order.convert",
    entityType: "purchase_order",
    entityId: orderId,
    entityLabel: ord.order_number,
    summary: `Purchase order ${ord.order_number} converted to bill ${billNum}`,
    related: { bill_id: billId, bill_number: billNum },
  });

  await syncPurchaseOrderAutoCloseInTx(client, {
    userId,
    purchaseOrderId: orderId,
    triggerBillId: billId,
    audit,
  });

  return created;
}

export async function listSalesOrders(
  userId: string,
  filters: {
    status?: string;
    fulfilment?: string;
    contactId?: string;
    from?: string;
    to?: string;
    q?: string;
    page?: number;
    pageSize?: number;
  }
) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 25));
  const offset = (page - 1) * pageSize;

  const conds = ["o.user_id = $1", "o.deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (filters.status && filters.status !== "all") {
    params.push(filters.status);
    conds.push(`o.status = $${params.length}`);
  }
  if (filters.contactId) {
    params.push(filters.contactId);
    conds.push(`o.contact_id = $${params.length}`);
  }
  if (filters.from) {
    params.push(filters.from);
    conds.push(`o.order_date >= $${params.length}::date`);
  }
  if (filters.to) {
    params.push(filters.to);
    conds.push(`o.order_date <= $${params.length}::date`);
  }
  if (filters.q) {
    params.push(`%${filters.q}%`);
    const idx = params.length;
    conds.push(
      `(o.order_number ILIKE $${idx} OR COALESCE(o.reference, '') ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx})`
    );
  }

  const baseWhere = conds.join(" AND ");
  const fulfilmentFilter =
    filters.fulfilment && filters.fulfilment !== "all"
      ? `WHERE t.fulfilment = $${params.length + 1}`
      : "";
  const fullParams =
    fulfilmentFilter ? [...params, filters.fulfilment] : params;

  const cte = `
    WITH base AS (
      SELECT
        o.*,
        c.name AS contact_name,
        COALESCE((
          SELECT SUM(soi.quantity)
          FROM accounting_sales_order_items soi
          WHERE soi.sales_order_id = o.id AND soi.deleted_at IS NULL
        ), 0) AS ordered_qty,
        COALESCE((
          SELECT SUM(ii.quantity)
          FROM accounting_invoice_items ii
          INNER JOIN accounting_invoices inv ON inv.id = ii.invoice_id
          INNER JOIN accounting_sales_order_items soi ON soi.id = ii.sales_order_item_id
          WHERE soi.sales_order_id = o.id
            AND soi.deleted_at IS NULL
            AND ii.deleted_at IS NULL
            AND inv.deleted_at IS NULL
            AND inv.status <> 'cancelled'
        ), 0) AS invoiced_qty,
        COALESCE((
          SELECT SUM(ROUND(inv.total * 100)::bigint)
          FROM accounting_invoices inv
          WHERE inv.sales_order_id = o.id
            AND inv.deleted_at IS NULL
            AND inv.status <> 'cancelled'
        ), 0)::bigint AS invoiced_paise
      FROM accounting_sales_orders o
      LEFT JOIN accounting_contacts c ON c.id = o.contact_id
      WHERE ${baseWhere}
    ),
    enriched AS (
      SELECT *,
        CASE
          WHEN ordered_qty <= 0 OR invoiced_qty <= 0 THEN 'not_invoiced'
          WHEN invoiced_qty >= ordered_qty THEN 'fully_invoiced'
          ELSE 'partially_invoiced'
        END AS fulfilment
      FROM base
    )
  `;

  const [countRes, rowsRes] = await Promise.all([
    query<{ total: string }>(
      `${cte} SELECT COUNT(*)::int::text AS total FROM enriched t ${fulfilmentFilter}`,
      fullParams
    ),
    query<Record<string, unknown>>(
      `${cte}
       SELECT * FROM enriched t ${fulfilmentFilter}
       ORDER BY t.order_date DESC, t.created_at DESC
       LIMIT $${fullParams.length + 1} OFFSET $${fullParams.length + 2}`,
      [...fullParams, pageSize, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);
  const orders = rowsRes.rows.map((r) => {
    const orderedPaise = toPaise((r.total as string | number) ?? 0);
    const invoicedPaise = Math.min(orderedPaise, Number(r.invoiced_paise ?? 0));
    const remainingPaise = Math.max(0, orderedPaise - invoicedPaise);
    return serializeOrderHeader(r, {
      ordered_total: fromPaise(orderedPaise),
      invoiced_total: fromPaise(invoicedPaise),
      remaining_total: fromPaise(remainingPaise),
    });
  });

  return {
    orders,
    pagination: {
      page,
      limit: pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export async function listPurchaseOrders(
  userId: string,
  filters: {
    status?: string;
    fulfilment?: string;
    contactId?: string;
    from?: string;
    to?: string;
    q?: string;
    page?: number;
    pageSize?: number;
  }
) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 25));
  const offset = (page - 1) * pageSize;

  const conds = ["o.user_id = $1", "o.deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (filters.status && filters.status !== "all") {
    params.push(filters.status);
    conds.push(`o.status = $${params.length}`);
  }
  if (filters.contactId) {
    params.push(filters.contactId);
    conds.push(`o.contact_id = $${params.length}`);
  }
  if (filters.from) {
    params.push(filters.from);
    conds.push(`o.order_date >= $${params.length}::date`);
  }
  if (filters.to) {
    params.push(filters.to);
    conds.push(`o.order_date <= $${params.length}::date`);
  }
  if (filters.q) {
    params.push(`%${filters.q}%`);
    const idx = params.length;
    conds.push(
      `(o.order_number ILIKE $${idx} OR COALESCE(o.reference, '') ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx})`
    );
  }

  const baseWhere = conds.join(" AND ");
  const fulfilmentFilter =
    filters.fulfilment && filters.fulfilment !== "all"
      ? `WHERE t.fulfilment = $${params.length + 1}`
      : "";
  const fullParams =
    fulfilmentFilter ? [...params, filters.fulfilment] : params;

  const cte = `
    WITH base AS (
      SELECT
        o.*,
        c.name AS contact_name,
        COALESCE((
          SELECT SUM(poi.quantity)
          FROM accounting_purchase_order_items poi
          WHERE poi.purchase_order_id = o.id AND poi.deleted_at IS NULL
        ), 0) AS ordered_qty,
        COALESCE((
          SELECT SUM(bi.quantity)
          FROM accounting_bill_items bi
          INNER JOIN accounting_bills b ON b.id = bi.bill_id
          INNER JOIN accounting_purchase_order_items poi ON poi.id = bi.purchase_order_item_id
          WHERE poi.purchase_order_id = o.id
            AND poi.deleted_at IS NULL
            AND bi.deleted_at IS NULL
            AND b.deleted_at IS NULL
            AND b.status <> 'cancelled'
        ), 0) AS billed_qty,
        COALESCE((
          SELECT SUM(ROUND(b.total * 100)::bigint)
          FROM accounting_bills b
          WHERE b.purchase_order_id = o.id
            AND b.deleted_at IS NULL
            AND b.status <> 'cancelled'
        ), 0)::bigint AS billed_paise
      FROM accounting_purchase_orders o
      LEFT JOIN accounting_contacts c ON c.id = o.contact_id
      WHERE ${baseWhere}
    ),
    enriched AS (
      SELECT *,
        CASE
          WHEN ordered_qty <= 0 OR billed_qty <= 0 THEN 'not_invoiced'
          WHEN billed_qty >= ordered_qty THEN 'fully_invoiced'
          ELSE 'partially_invoiced'
        END AS fulfilment
      FROM base
    )
  `;

  const [countRes, rowsRes] = await Promise.all([
    query<{ total: string }>(
      `${cte} SELECT COUNT(*)::int::text AS total FROM enriched t ${fulfilmentFilter}`,
      fullParams
    ),
    query<Record<string, unknown>>(
      `${cte}
       SELECT * FROM enriched t ${fulfilmentFilter}
       ORDER BY t.order_date DESC, t.created_at DESC
       LIMIT $${fullParams.length + 1} OFFSET $${fullParams.length + 2}`,
      [...fullParams, pageSize, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);
  const orders = rowsRes.rows.map((r) => {
    const orderedPaise = toPaise((r.total as string | number) ?? 0);
    const billedPaise = Math.min(orderedPaise, Number(r.billed_paise ?? 0));
    const remainingPaise = Math.max(0, orderedPaise - billedPaise);
    return serializeOrderHeader(r, {
      ordered_total: fromPaise(orderedPaise),
      billed_total: fromPaise(billedPaise),
      invoiced_total: fromPaise(billedPaise),
      remaining_total: fromPaise(remainingPaise),
    });
  });

  return {
    orders,
    pagination: {
      page,
      limit: pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export async function getSalesOrderDetail(userId: string, orderId: string) {
  const ordRes = await query<Record<string, unknown>>(
    `SELECT o.*, c.name AS contact_name, c.gstin AS contact_gstin
     FROM accounting_sales_orders o
     LEFT JOIN accounting_contacts c ON c.id = o.contact_id
     WHERE o.id = $1 AND o.user_id = $2 AND o.deleted_at IS NULL
     LIMIT 1`,
    [orderId, userId]
  );
  const ord = ordRes.rows[0];
  if (!ord) return null;

  const linesRes = await query<Record<string, unknown>>(
    `SELECT soi.*,
            COALESCE((
              SELECT SUM(ii.quantity)
              FROM accounting_invoice_items ii
              INNER JOIN accounting_invoices inv ON inv.id = ii.invoice_id
              WHERE ii.sales_order_item_id = soi.id
                AND ii.deleted_at IS NULL
                AND inv.deleted_at IS NULL
                AND inv.status <> 'cancelled'
            ), 0)::text AS invoiced_quantity
     FROM accounting_sales_order_items soi
     WHERE soi.sales_order_id = $1 AND soi.deleted_at IS NULL
     ORDER BY soi.sort_order ASC, soi.created_at ASC`,
    [orderId]
  );

  let orderedMilli = 0;
  let invoicedMilli = 0;
  const lines = linesRes.rows.map((l) => {
    const qM = toMilliQty(l.quantity as string);
    const invM = toMilliQty(l.invoiced_quantity as string);
    orderedMilli += qM;
    invoicedMilli += invM;
    return serializeOrderLine(l, invM, false);
  });

  const docs = await listSalesOrderDocuments(userId, orderId);
  const orderedPaise = toPaise((ord.total as string | number) ?? 0);
  const invoicedPaise = docs
    .filter((d) => d.status !== "cancelled")
    .reduce((s, d) => s + toPaise(d.total), 0);

  return {
    order: serializeOrderHeader(ord, {
      fulfilment: deriveOrderFulfilment(orderedMilli, invoicedMilli),
      ordered_total: fromPaise(orderedPaise),
      invoiced_total: fromPaise(Math.min(orderedPaise, invoicedPaise)),
      remaining_total: fromPaise(Math.max(0, orderedPaise - invoicedPaise)),
    }),
    lines,
    documents: docs,
  };
}

export async function getPurchaseOrderDetail(userId: string, orderId: string) {
  const ordRes = await query<Record<string, unknown>>(
    `SELECT o.*, c.name AS contact_name, c.gstin AS contact_gstin
     FROM accounting_purchase_orders o
     LEFT JOIN accounting_contacts c ON c.id = o.contact_id
     WHERE o.id = $1 AND o.user_id = $2 AND o.deleted_at IS NULL
     LIMIT 1`,
    [orderId, userId]
  );
  const ord = ordRes.rows[0];
  if (!ord) return null;

  const linesRes = await query<Record<string, unknown>>(
    `SELECT poi.*,
            a.name AS expense_account_name,
            COALESCE((
              SELECT SUM(bi.quantity)
              FROM accounting_bill_items bi
              INNER JOIN accounting_bills b ON b.id = bi.bill_id
              WHERE bi.purchase_order_item_id = poi.id
                AND bi.deleted_at IS NULL
                AND b.deleted_at IS NULL
                AND b.status <> 'cancelled'
            ), 0)::text AS billed_quantity
     FROM accounting_purchase_order_items poi
     LEFT JOIN accounting_accounts a ON a.id = poi.expense_account_id
     WHERE poi.purchase_order_id = $1 AND poi.deleted_at IS NULL
     ORDER BY poi.sort_order ASC, poi.created_at ASC`,
    [orderId]
  );

  let orderedMilli = 0;
  let billedMilli = 0;
  const lines = linesRes.rows.map((l) => {
    const qM = toMilliQty(l.quantity as string);
    const bilM = toMilliQty(l.billed_quantity as string);
    orderedMilli += qM;
    billedMilli += bilM;
    return serializeOrderLine(l, bilM, true);
  });

  const docs = await listPurchaseOrderDocuments(userId, orderId);
  const orderedPaise = toPaise((ord.total as string | number) ?? 0);
  const billedPaise = docs
    .filter((d) => d.status !== "cancelled")
    .reduce((s, d) => s + toPaise(d.total), 0);

  return {
    order: serializeOrderHeader(ord, {
      fulfilment: deriveOrderFulfilment(orderedMilli, billedMilli),
      ordered_total: fromPaise(orderedPaise),
      billed_total: fromPaise(Math.min(orderedPaise, billedPaise)),
      invoiced_total: fromPaise(Math.min(orderedPaise, billedPaise)),
      remaining_total: fromPaise(Math.max(0, orderedPaise - billedPaise)),
    }),
    lines,
    documents: docs,
  };
}

export async function listSalesOrderDocuments(userId: string, orderId: string) {
  const res = await query<{
    id: string;
    invoice_number: string;
    status: string;
    issue_date: string;
    total: string;
  }>(
    `SELECT id, invoice_number, status, issue_date::text AS issue_date, total::text AS total
     FROM accounting_invoices
     WHERE user_id = $1 AND sales_order_id = $2 AND deleted_at IS NULL
     ORDER BY issue_date ASC, created_at ASC`,
    [userId, orderId]
  );
  return res.rows.map((r) => ({
    id: r.id,
    number: r.invoice_number,
    status: r.status,
    date: r.issue_date.slice(0, 10),
    total: fromPaise(toPaise(r.total)),
  }));
}

export async function listPurchaseOrderDocuments(userId: string, orderId: string) {
  const res = await query<{
    id: string;
    bill_number: string;
    internal_number: string;
    status: string;
    bill_date: string;
    total: string;
  }>(
    `SELECT id, bill_number, internal_number, status, bill_date::text AS bill_date, total::text AS total
     FROM accounting_bills
     WHERE user_id = $1 AND purchase_order_id = $2 AND deleted_at IS NULL
     ORDER BY bill_date ASC, created_at ASC`,
    [userId, orderId]
  );
  return res.rows.map((r) => ({
    id: r.id,
    number: r.bill_number,
    internal_number: r.internal_number,
    status: r.status,
    date: r.bill_date.slice(0, 10),
    total: fromPaise(toPaise(r.total)),
  }));
}

export async function getSalesOrderSummary(userId: string) {
  const [countsRes, remRes] = await Promise.all([
    query<{ status: string; cnt: string; total_paise: string }>(
      `SELECT status,
              COUNT(*)::int::text AS cnt,
              COALESCE(SUM(ROUND(total * 100)::bigint), 0)::bigint::text AS total_paise
       FROM accounting_sales_orders
       WHERE user_id = $1 AND deleted_at IS NULL
       GROUP BY status`,
      [userId]
    ),
    query<{ open_paise: string; left_paise: string }>(
      `WITH conf AS (
         SELECT o.id,
                ROUND(o.total * 100)::bigint AS total_paise,
                COALESCE((
                  SELECT SUM(ROUND(inv.total * 100)::bigint)
                  FROM accounting_invoices inv
                  WHERE inv.sales_order_id = o.id
                    AND inv.deleted_at IS NULL
                    AND inv.status <> 'cancelled'
                ), 0)::bigint AS inv_paise
         FROM accounting_sales_orders o
         WHERE o.user_id = $1 AND o.deleted_at IS NULL AND o.status = 'confirmed'
       )
       SELECT COALESCE(SUM(total_paise), 0)::bigint::text AS open_paise,
              COALESCE(SUM(GREATEST(0, total_paise - inv_paise)), 0)::bigint::text AS left_paise
       FROM conf`,
      [userId]
    ),
  ]);

  const byStatus: Record<OrderStatus, { count: number; total: string }> = {
    draft: { count: 0, total: "0.00" },
    confirmed: { count: 0, total: "0.00" },
    closed: { count: 0, total: "0.00" },
    cancelled: { count: 0, total: "0.00" },
  };
  for (const r of countsRes.rows) {
    if (r.status in byStatus) {
      byStatus[r.status as OrderStatus] = {
        count: Number(r.cnt),
        total: fromPaise(Number(r.total_paise)),
      };
    }
  }

  return {
    by_status: byStatus,
    open_orders_value: fromPaise(Number(remRes.rows[0]?.open_paise || 0)),
    value_left_to_invoice: fromPaise(Number(remRes.rows[0]?.left_paise || 0)),
  };
}

export async function getPurchaseOrderSummary(userId: string) {
  const [countsRes, remRes] = await Promise.all([
    query<{ status: string; cnt: string; total_paise: string }>(
      `SELECT status,
              COUNT(*)::int::text AS cnt,
              COALESCE(SUM(ROUND(total * 100)::bigint), 0)::bigint::text AS total_paise
       FROM accounting_purchase_orders
       WHERE user_id = $1 AND deleted_at IS NULL
       GROUP BY status`,
      [userId]
    ),
    query<{ open_paise: string; left_paise: string }>(
      `WITH conf AS (
         SELECT o.id,
                ROUND(o.total * 100)::bigint AS total_paise,
                COALESCE((
                  SELECT SUM(ROUND(b.total * 100)::bigint)
                  FROM accounting_bills b
                  WHERE b.purchase_order_id = o.id
                    AND b.deleted_at IS NULL
                    AND b.status <> 'cancelled'
                ), 0)::bigint AS bill_paise
         FROM accounting_purchase_orders o
         WHERE o.user_id = $1 AND o.deleted_at IS NULL AND o.status = 'confirmed'
       )
       SELECT COALESCE(SUM(total_paise), 0)::bigint::text AS open_paise,
              COALESCE(SUM(GREATEST(0, total_paise - bill_paise)), 0)::bigint::text AS left_paise
       FROM conf`,
      [userId]
    ),
  ]);

  const byStatus: Record<OrderStatus, { count: number; total: string }> = {
    draft: { count: 0, total: "0.00" },
    confirmed: { count: 0, total: "0.00" },
    closed: { count: 0, total: "0.00" },
    cancelled: { count: 0, total: "0.00" },
  };
  for (const r of countsRes.rows) {
    if (r.status in byStatus) {
      byStatus[r.status as OrderStatus] = {
        count: Number(r.cnt),
        total: fromPaise(Number(r.total_paise)),
      };
    }
  }

  return {
    by_status: byStatus,
    open_orders_value: fromPaise(Number(remRes.rows[0]?.open_paise || 0)),
    value_left_to_bill: fromPaise(Number(remRes.rows[0]?.left_paise || 0)),
  };
}
