import type { PoolClient } from "pg";
import { toPaise } from "@/lib/accounting/money";

function roundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator / BigInt(2)) / denominator;
}

export class StockValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "StockValidationError";
    this.status = status;
  }
}

/**
 * Converts a decimal quantity string or number (up to 3 decimal places)
 * into integer milli-units (1 unit = 1000 milli-units) without float arithmetic.
 */
export function toMilliQty(value: string | number): number {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new StockValidationError("Invalid quantity");
    return Math.round(value * 1000);
  }
  const trimmed = value.trim();
  if (!trimmed) throw new StockValidationError("Quantity is required");
  const match = /^([+-])?(\d+)(?:\.(\d{1,3})\d*)?$/.exec(trimmed);
  if (!match) {
    throw new StockValidationError(`Invalid quantity: ${value}`);
  }
  const sign = match[1] === "-" ? -1 : 1;
  const whole = Number(match[2]);
  const frac = (match[3] || "").padEnd(3, "0");
  return sign * (whole * 1000 + Number(frac));
}

/**
 * Formats integer milli-units as a fixed 3-decimal string (e.g. 1500 -> "1.500").
 */
export function fromMilliQty(milli: number): string {
  const sign = milli < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(milli));
  const whole = Math.floor(abs / 1000);
  const frac = String(abs % 1000).padStart(3, "0");
  return `${sign}${whole}.${frac}`;
}

/**
 * Formats a plain calendar date in local time (YYYY-MM-DD) without UTC shift.
 */
export function localTodayIso(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Recomputes `accounting_items.stock_qty` strictly from the sum of live
 * (`reversed_at IS NULL`) rows in `accounting_stock_movements` inside the
 * caller's transaction.
 */
export async function recomputeItemStockQty(
  client: PoolClient,
  userId: string,
  itemId: string
): Promise<string> {
  const sumRes = await client.query<{ total_qty: string }>(
    `SELECT COALESCE(SUM(qty_change), 0)::numeric(12,3)::text AS total_qty
     FROM accounting_stock_movements
     WHERE user_id = $1 AND item_id = $2 AND reversed_at IS NULL`,
    [userId, itemId]
  );
  const totalQty = sumRes.rows[0]?.total_qty ?? "0.000";

  await client.query(
    `UPDATE accounting_items
     SET stock_qty = $1::numeric(12,3), updated_at = NOW()
     WHERE id = $2 AND user_id = $3`,
    [totalQty, itemId, userId]
  );

  return totalQty;
}

export interface StockWarning {
  item_id: string;
  item_name: string;
  available_before: string;
  requested: string;
  remaining: string;
  message: string;
}

/**
 * Reverses any live stock movements for `invoiceId` and, if the invoice is in
 * `sent`, `partially_paid`, or `paid` status (and not soft-deleted), inserts
 * negative stock movements for every line linked to a `track_stock = TRUE` item.
 * Recomputes `stock_qty` for every affected item (both previously linked and newly linked).
 * Callers must invoke `recostItems` afterwards in the same transaction to compute COGS.
 */
export async function applyInvoiceStock(
  client: PoolClient,
  input: { userId: string; invoiceId: string; affectedItemsOut?: Set<string> }
): Promise<StockWarning[]> {
  const { userId, invoiceId } = input;

  const prevRes = await client.query<{ item_id: string }>(
    `SELECT DISTINCT item_id
     FROM accounting_stock_movements
     WHERE user_id = $1
       AND source_type = 'invoice'
       AND source_id = $2
       AND reversed_at IS NULL`,
    [userId, invoiceId]
  );

  const affectedItems = new Set<string>(prevRes.rows.map((r) => r.item_id));

  await client.query(
    `UPDATE accounting_stock_movements
     SET reversed_at = NOW()
     WHERE user_id = $1
       AND source_type = 'invoice'
       AND source_id = $2
       AND reversed_at IS NULL`,
    [userId, invoiceId]
  );

  const invRes = await client.query<{
    id: string;
    invoice_number: string;
    status: string;
    issue_date: string;
    deleted_at: string | null;
  }>(
    `SELECT id, invoice_number, status, issue_date::text AS issue_date, deleted_at
     FROM accounting_invoices
     WHERE id = $1 AND user_id = $2
     FOR UPDATE`,
    [invoiceId, userId]
  );
  const inv = invRes.rows[0];

  const warnings: StockWarning[] = [];

  if (
    inv &&
    !inv.deleted_at &&
    ["sent", "partially_paid", "paid"].includes(inv.status)
  ) {
    const linesRes = await client.query<{
      item_id: string | null;
      quantity: string;
      track_stock: boolean | null;
      item_name: string | null;
    }>(
      `SELECT l.item_id, l.quantity::numeric(12,3)::text AS quantity,
              i.track_stock, i.name AS item_name
       FROM accounting_invoice_items l
       INNER JOIN accounting_items i
         ON i.id = l.item_id AND i.user_id = $2
       WHERE l.invoice_id = $1
         AND l.deleted_at IS NULL
         AND l.item_id IS NOT NULL
         AND i.track_stock = TRUE`,
      [invoiceId, userId]
    );

    // Track per-item requested milli-qty on this invoice to compute accurate warnings
    const itemMap = new Map<string, { name: string; requestedMilli: number }>();
    for (const line of linesRes.rows) {
      if (!line.item_id) continue;
      affectedItems.add(line.item_id);
      const qtyMilli = toMilliQty(line.quantity);
      const existing = itemMap.get(line.item_id);
      if (existing) {
        existing.requestedMilli += qtyMilli;
      } else {
        itemMap.set(line.item_id, {
          name: line.item_name || "Item",
          requestedMilli: qtyMilli,
        });
      }

      await client.query(
        `INSERT INTO accounting_stock_movements (
           user_id, item_id, qty_change, source_type, source_id, movement_date, note
         )
         VALUES ($1, $2, (-($3::numeric(12,3))), 'invoice', $4, $5::date, $6)`,
        [
          userId,
          line.item_id,
          line.quantity,
          invoiceId,
          inv.issue_date,
          `Invoice ${inv.invoice_number}`,
        ]
      );
    }

    // Recompute all affected items and build non-blocking warnings if stock < 0
    for (const itemId of affectedItems) {
      input.affectedItemsOut?.add(itemId);
      const newQtyStr = await recomputeItemStockQty(client, userId, itemId);
      const req = itemMap.get(itemId);
      if (req) {
        const remainingMilli = toMilliQty(newQtyStr);
        if (remainingMilli < 0) {
          const availableBeforeMilli = remainingMilli + req.requestedMilli;
          const availStr = fromMilliQty(availableBeforeMilli);
          warnings.push({
            item_id: itemId,
            item_name: req.name,
            available_before: availStr,
            requested: fromMilliQty(req.requestedMilli),
            remaining: newQtyStr,
            message: `Only ${availStr} in stock for ${req.name}`,
          });
        }
      }
    }
    return warnings;
  }

  for (const itemId of affectedItems) {
    input.affectedItemsOut?.add(itemId);
    await recomputeItemStockQty(client, userId, itemId);
  }
  return warnings;
}

/**
 * Reverses any live stock movements for `billId` and, if the bill is in
 * `open`, `partially_paid`, or `paid` status (and not soft-deleted), inserts
 * POSITIVE stock movements for every line linked to a `track_stock = TRUE` item
 * with `value_paise` equal to the exact Inventory debit (taxable + non-ITC GST),
 * updates `accounting_items.last_purchase_price`, and recomputes `stock_qty`.
 * Callers must invoke `recostItems` afterwards in the same transaction.
 */
export async function applyBillStock(
  client: PoolClient,
  input: { userId: string; billId: string; affectedItemsOut?: Set<string> }
): Promise<void> {
  const { userId, billId } = input;

  const prevRes = await client.query<{ item_id: string }>(
    `SELECT DISTINCT item_id
     FROM accounting_stock_movements
     WHERE user_id = $1
       AND source_type = 'bill'
       AND source_id = $2
       AND reversed_at IS NULL`,
    [userId, billId]
  );

  const affectedItems = new Set<string>(prevRes.rows.map((r) => r.item_id));

  await client.query(
    `UPDATE accounting_stock_movements
     SET reversed_at = NOW()
     WHERE user_id = $1
       AND source_type = 'bill'
       AND source_id = $2
       AND reversed_at IS NULL`,
    [userId, billId]
  );

  const billRes = await client.query<{
    id: string;
    bill_number: string;
    internal_number: string;
    status: string;
    bill_date: string;
    grn_id: string | null;
    deleted_at: string | null;
  }>(
    `SELECT id, bill_number, internal_number, status, bill_date::text AS bill_date, grn_id, deleted_at
     FROM accounting_bills
     WHERE id = $1 AND user_id = $2
     FOR UPDATE`,
    [billId, userId]
  );
  const bill = billRes.rows[0];

  // If this bill was created from a GRN, stock was already added by the GRN.
  if (
    bill &&
    !bill.deleted_at &&
    !bill.grn_id &&
    ["open", "partially_paid", "paid"].includes(bill.status)
  ) {
    const linesRes = await client.query<{
      item_id: string | null;
      quantity: string;
      unit_price: string;
      taxable_value: string | null;
      cgst_amount: string | null;
      sgst_amount: string | null;
      igst_amount: string | null;
      itc_eligible: boolean | null;
      track_stock: boolean | null;
    }>(
      `SELECT l.item_id,
              l.quantity::numeric(12,3)::text AS quantity,
              l.unit_price::numeric(12,2)::text AS unit_price,
              l.taxable_value::numeric(12,2)::text AS taxable_value,
              l.cgst_amount::numeric(12,2)::text AS cgst_amount,
              l.sgst_amount::numeric(12,2)::text AS sgst_amount,
              l.igst_amount::numeric(12,2)::text AS igst_amount,
              l.itc_eligible,
              i.track_stock
       FROM accounting_bill_items l
       INNER JOIN accounting_items i
         ON i.id = l.item_id AND i.user_id = $2
       WHERE l.bill_id = $1
         AND l.deleted_at IS NULL
         AND l.item_id IS NOT NULL
         AND i.track_stock = TRUE`,
      [billId, userId]
    );

    for (const line of linesRes.rows) {
      if (!line.item_id) continue;
      affectedItems.add(line.item_id);

      const taxablePaise = toPaise(line.taxable_value ?? "0");
      const taxPaise =
        toPaise(line.cgst_amount ?? "0") +
        toPaise(line.sgst_amount ?? "0") +
        toPaise(line.igst_amount ?? "0");
      const valuePaise =
        taxablePaise + (line.itc_eligible === false ? taxPaise : 0);
      const qtyMilli = toMilliQty(line.quantity);
      const unitCostPaise =
        qtyMilli > 0
          ? Number(roundHalfUp(BigInt(valuePaise) * BigInt(1000), BigInt(qtyMilli)))
          : 0;

      await client.query(
        `INSERT INTO accounting_stock_movements (
           user_id, item_id, qty_change, value_paise, unit_cost_paise,
           source_type, source_id, movement_date, note
         )
         VALUES ($1, $2, $3::numeric(12,3), $4::bigint, $5::bigint, 'bill', $6, $7::date, $8)`,
        [
          userId,
          line.item_id,
          line.quantity,
          String(valuePaise),
          String(unitCostPaise),
          billId,
          bill.bill_date,
          `Bill ${bill.bill_number} (${bill.internal_number})`,
        ]
      );

      await client.query(
        `UPDATE accounting_items
         SET last_purchase_price = $1::numeric(12,2), updated_at = NOW()
         WHERE id = $2 AND user_id = $3`,
        [line.unit_price, line.item_id, userId]
      );
    }
  }

  for (const itemId of affectedItems) {
    input.affectedItemsOut?.add(itemId);
    await recomputeItemStockQty(client, userId, itemId);
  }
}

/**
 * Applies or reverses stock-in movements for a Goods Received Note (GRN).
 */
export async function applyGrnStock(
  client: PoolClient,
  input: { userId: string; grnId: string; affectedItemsOut?: Set<string> }
): Promise<void> {
  const { userId, grnId } = input;

  const prevRes = await client.query<{ item_id: string }>(
    `SELECT DISTINCT item_id
     FROM accounting_stock_movements
     WHERE user_id = $1
       AND source_type = 'grn'
       AND source_id = $2
       AND reversed_at IS NULL`,
    [userId, grnId]
  );
  const affectedItems = new Set<string>(prevRes.rows.map((r) => r.item_id));

  await client.query(
    `UPDATE accounting_stock_movements
     SET reversed_at = NOW()
     WHERE user_id = $1
       AND source_type = 'grn'
       AND source_id = $2
       AND reversed_at IS NULL`,
    [userId, grnId]
  );

  const grnRes = await client.query<{
    id: string;
    grn_number: string;
    challan_number: string | null;
    status: string;
    grn_date: string;
    deleted_at: string | null;
  }>(
    `SELECT id, grn_number, challan_number, status, grn_date::text AS grn_date, deleted_at
     FROM accounting_grns
     WHERE id = $1 AND user_id = $2
     FOR UPDATE`,
    [grnId, userId]
  );
  const grn = grnRes.rows[0];

  if (grn && !grn.deleted_at && grn.status !== "cancelled") {
    const linesRes = await client.query<{
      item_id: string | null;
      quantity_received: string;
      unit_price: string;
      line_total: string;
    }>(
      `SELECT l.item_id,
              l.quantity_received::numeric(12,3)::text AS quantity_received,
              l.unit_price::numeric(12,2)::text AS unit_price,
              l.line_total::numeric(12,2)::text AS line_total
       FROM accounting_grn_items l
       INNER JOIN accounting_items i
         ON i.id = l.item_id AND i.user_id = $2
       WHERE l.grn_id = $1
         AND l.deleted_at IS NULL
         AND l.item_id IS NOT NULL
         AND i.track_stock = TRUE`,
      [grnId, userId]
    );

    for (const line of linesRes.rows) {
      if (!line.item_id) continue;
      affectedItems.add(line.item_id);

      const valuePaise = toPaise(line.line_total ?? "0");
      const unitCostPaise = toPaise(line.unit_price ?? "0");

      await client.query(
        `INSERT INTO accounting_stock_movements (
           user_id, item_id, qty_change, value_paise, unit_cost_paise,
           source_type, source_id, movement_date, note
         )
         VALUES ($1, $2, $3::numeric(12,3), $4::bigint, $5::bigint, 'grn', $6, $7::date, $8)`,
        [
          userId,
          line.item_id,
          line.quantity_received,
          String(valuePaise),
          String(unitCostPaise),
          grnId,
          grn.grn_date,
          `GRN ${grn.grn_number}${grn.challan_number ? ` (Challan ${grn.challan_number})` : ""}`,
        ]
      );

      await client.query(
        `UPDATE accounting_items
         SET last_purchase_price = $1::numeric(12,2), updated_at = NOW()
         WHERE id = $2 AND user_id = $3`,
        [line.unit_price, line.item_id, userId]
      );
    }
  }

  for (const itemId of affectedItems) {
    input.affectedItemsOut?.add(itemId);
    await recomputeItemStockQty(client, userId, itemId);
  }
}

/**
 * Replaces the live `opening` stock movement for an item and recomputes `stock_qty`.
 */
export async function setOpeningStockMovement(
  client: PoolClient,
  input: {
    userId: string;
    itemId: string;
    quantity: string | number;
    openingUnitCostPaise?: number;
    movementDate?: string;
    note?: string | null;
  }
): Promise<{ stockQty: string; valuePaise: number }> {
  const { userId, itemId } = input;
  const qtyMilli = toMilliQty(input.quantity);
  const qtyStr = fromMilliQty(qtyMilli);
  const movementDate = input.movementDate || localTodayIso();
  const unitCostPaise = Math.max(0, Math.trunc(input.openingUnitCostPaise ?? 0));
  const valuePaise =
    qtyMilli > 0
      ? Number(roundHalfUp(BigInt(qtyMilli) * BigInt(unitCostPaise), BigInt(1000)))
      : 0;

  await client.query(
    `UPDATE accounting_stock_movements
     SET reversed_at = NOW()
     WHERE user_id = $1
       AND item_id = $2
       AND source_type = 'opening'
       AND reversed_at IS NULL`,
    [userId, itemId]
  );

  if (qtyMilli !== 0) {
    await client.query(
      `INSERT INTO accounting_stock_movements (
         user_id, item_id, qty_change, value_paise, unit_cost_paise,
         source_type, source_id, movement_date, note
       )
       VALUES ($1, $2, $3::numeric(12,3), $4::bigint, $5::bigint, 'opening', NULL, $6::date, $7)`,
      [
        userId,
        itemId,
        qtyStr,
        String(valuePaise),
        String(unitCostPaise),
        movementDate,
        input.note || "Opening stock",
      ]
    );
  }

  const stockQty = await recomputeItemStockQty(client, userId, itemId);
  return { stockQty, valuePaise };
}

/**
 * Records a manual stock adjustment (`source_type = 'adjustment'`) and recomputes `stock_qty`.
 */
export async function createStockAdjustment(
  client: PoolClient,
  input: {
    userId: string;
    itemId: string;
    quantity: string | number;
    date: string;
    note?: string | null;
    allowNegative?: boolean;
    unitCostPaise?: number | null;
  }
): Promise<{ movementId: string; stockQty: string; valuePaise: number; qtyMilli: number }> {
  const { userId, itemId, date, note, allowNegative = false } = input;
  const qtyMilli = toMilliQty(input.quantity);
  if (qtyMilli === 0) {
    throw new StockValidationError("Adjustment quantity cannot be zero");
  }

  const itemRes = await client.query<{
    id: string;
    name: string;
    track_stock: boolean;
    deleted_at: string | null;
  }>(
    `SELECT id, name, track_stock, deleted_at
     FROM accounting_items
     WHERE id = $1 AND user_id = $2
     FOR UPDATE`,
    [itemId, userId]
  );
  const item = itemRes.rows[0];
  if (!item || item.deleted_at) {
    throw new StockValidationError("Item not found", 404);
  }
  if (!item.track_stock) {
    throw new StockValidationError(
      "Stock tracking is not enabled for this item"
    );
  }

  const curRes = await client.query<{ total_qty: string }>(
    `SELECT COALESCE(SUM(qty_change), 0)::numeric(12,3)::text AS total_qty
     FROM accounting_stock_movements
     WHERE user_id = $1 AND item_id = $2 AND reversed_at IS NULL`,
    [userId, itemId]
  );
  const currentMilli = toMilliQty(curRes.rows[0]?.total_qty ?? "0");
  const nextMilli = currentMilli + qtyMilli;

  if (!allowNegative && nextMilli < 0) {
    throw new StockValidationError(
      `Adjustment would make stock negative (current: ${fromMilliQty(currentMilli)})`
    );
  }

  const isPositive = qtyMilli > 0;
  const unitCostPaise = isPositive
    ? Math.max(0, Math.trunc(input.unitCostPaise ?? 0))
    : null;
  const valuePaise =
    isPositive && unitCostPaise !== null
      ? Number(roundHalfUp(BigInt(qtyMilli) * BigInt(unitCostPaise), BigInt(1000)))
      : 0;

  const insRes = await client.query<{ id: string }>(
    `INSERT INTO accounting_stock_movements (
       user_id, item_id, qty_change, value_paise, unit_cost_paise,
       source_type, source_id, movement_date, note
     )
     VALUES ($1, $2, $3::numeric(12,3), $4::bigint, $5::bigint, 'adjustment', NULL, $6::date, $7)
     RETURNING id`,
    [
      userId,
      itemId,
      fromMilliQty(qtyMilli),
      String(valuePaise),
      unitCostPaise !== null ? String(unitCostPaise) : null,
      date,
      note ?? null,
    ]
  );

  const stockQty = await recomputeItemStockQty(client, userId, itemId);
  return { movementId: insRes.rows[0].id, stockQty, valuePaise, qtyMilli };
}

/**
 * Reverses any live `credit_note` stock movements for `creditNoteId` and, if the
 * credit note is `open` or `closed` (and not soft-deleted), inserts positive stock
 * movements for every line with `return_to_stock = TRUE` and `track_stock = TRUE`.
 *
 * Returns the total `value_paise` of stock returned (used to post `stock_return`
 * debit Inventory, credit COGS).
 */
export async function applyCreditNoteStock(
  client: PoolClient,
  input: { userId: string; creditNoteId: string; affectedItemsOut?: Set<string> }
): Promise<number> {
  const { userId, creditNoteId } = input;

  const prevRes = await client.query<{ item_id: string }>(
    `SELECT DISTINCT item_id
     FROM accounting_stock_movements
     WHERE user_id = $1
       AND source_type = 'credit_note'
       AND source_id = $2
       AND reversed_at IS NULL`,
    [userId, creditNoteId]
  );

  const affectedItems = new Set<string>(prevRes.rows.map((r) => r.item_id));

  await client.query(
    `UPDATE accounting_stock_movements
     SET reversed_at = NOW()
     WHERE user_id = $1
       AND source_type = 'credit_note'
       AND source_id = $2
       AND reversed_at IS NULL`,
    [userId, creditNoteId]
  );

  const cnRes = await client.query<{
    id: string;
    credit_note_number: string;
    invoice_id: string | null;
    status: string;
    credit_note_date: string;
    deleted_at: string | null;
  }>(
    `SELECT id, credit_note_number, invoice_id, status,
            credit_note_date::text AS credit_note_date, deleted_at
     FROM accounting_credit_notes
     WHERE id = $1 AND user_id = $2
     FOR UPDATE`,
    [creditNoteId, userId]
  );
  const cn = cnRes.rows[0];
  let totalReturnValuePaise = 0;

  if (cn && !cn.deleted_at && (cn.status === "open" || cn.status === "closed")) {
    const linesRes = await client.query<{
      item_id: string | null;
      invoice_item_id: string | null;
      quantity: string;
      return_to_stock: boolean;
      track_stock: boolean;
      average_cost: string | null;
      last_purchase_price: string | null;
      opening_unit_cost: string | null;
    }>(
      `SELECT l.item_id,
              l.invoice_item_id,
              l.quantity::numeric(12,3)::text AS quantity,
              l.return_to_stock,
              i.track_stock,
              i.average_cost::text AS average_cost,
              i.last_purchase_price::text AS last_purchase_price,
              i.opening_unit_cost::text AS opening_unit_cost
       FROM accounting_credit_note_items l
       INNER JOIN accounting_items i
         ON i.id = l.item_id AND i.user_id = $2
       WHERE l.credit_note_id = $1
         AND l.deleted_at IS NULL
         AND l.return_to_stock = TRUE
         AND l.item_id IS NOT NULL
         AND i.track_stock = TRUE`,
      [creditNoteId, userId]
    );

    for (const line of linesRes.rows) {
      if (!line.item_id) continue;
      affectedItems.add(line.item_id);
      const retQtyMilli = toMilliQty(line.quantity);
      let valuePaise = 0;

      if (line.invoice_item_id && cn.invoice_id) {
        const origMovRes = await client.query<{
          qty_out: string;
          value_out: string;
        }>(
          `SELECT COALESCE(SUM(-qty_change), 0)::numeric(12,3)::text AS qty_out,
                  COALESCE(SUM(value_paise), 0)::bigint::text AS value_out
           FROM accounting_stock_movements
           WHERE user_id = $1
             AND item_id = $2
             AND source_type = 'invoice'
             AND source_id = $3
             AND reversed_at IS NULL`,
          [userId, line.item_id, cn.invoice_id]
        );
        const origQtyMilli = toMilliQty(origMovRes.rows[0]?.qty_out ?? "0");
        const origValuePaise = Number(origMovRes.rows[0]?.value_out ?? 0);

        if (origQtyMilli > 0) {
          // Check prior live credit-note returns against the same invoice & item so last unit absorbs remainder
          const priorRetRes = await client.query<{
            qty_ret: string;
            val_ret: string;
          }>(
            `SELECT COALESCE(SUM(m.qty_change), 0)::numeric(12,3)::text AS qty_ret,
                    COALESCE(SUM(m.value_paise), 0)::bigint::text AS val_ret
             FROM accounting_stock_movements m
             INNER JOIN accounting_credit_notes c ON c.id = m.source_id
             WHERE m.user_id = $1
               AND m.item_id = $2
               AND m.source_type = 'credit_note'
               AND m.reversed_at IS NULL
               AND c.invoice_id = $3
               AND c.id <> $4
               AND c.deleted_at IS NULL`,
            [userId, line.item_id, cn.invoice_id, creditNoteId]
          );
          const priorRetQtyMilli = toMilliQty(priorRetRes.rows[0]?.qty_ret ?? "0");
          const priorRetValPaise = Number(priorRetRes.rows[0]?.val_ret ?? 0);

          if (priorRetQtyMilli + retQtyMilli >= origQtyMilli) {
            valuePaise = Math.max(0, origValuePaise - priorRetValPaise);
          } else {
            valuePaise = Number(
              roundHalfUp(
                BigInt(retQtyMilli) * BigInt(origValuePaise),
                BigInt(origQtyMilli)
              )
            );
          }
        }
      } else {
        const avgPaise =
          line.average_cost !== null && line.average_cost !== undefined
            ? toPaise(line.average_cost)
            : line.last_purchase_price !== null && line.last_purchase_price !== undefined
              ? toPaise(line.last_purchase_price)
              : toPaise(line.opening_unit_cost ?? "0");
        valuePaise = Number(
          roundHalfUp(BigInt(retQtyMilli) * BigInt(avgPaise), BigInt(1000))
        );
      }

      const unitCostPaise =
        retQtyMilli > 0
          ? Number(
              roundHalfUp(BigInt(valuePaise) * BigInt(1000), BigInt(retQtyMilli))
            )
          : 0;

      await client.query(
        `INSERT INTO accounting_stock_movements (
           user_id, item_id, qty_change, value_paise, unit_cost_paise,
           cost_estimated, source_type, source_id, movement_date, note
         )
         VALUES ($1, $2, $3::numeric(12,3), $4::bigint, $5::bigint, FALSE, 'credit_note', $6, $7::date, $8)`,
        [
          userId,
          line.item_id,
          line.quantity,
          String(valuePaise),
          String(unitCostPaise),
          creditNoteId,
          cn.credit_note_date,
          `Credit Note ${cn.credit_note_number}`,
        ]
      );
      totalReturnValuePaise += valuePaise;
    }
  }

  for (const itemId of affectedItems) {
    input.affectedItemsOut?.add(itemId);
    await recomputeItemStockQty(client, userId, itemId);
  }

  return totalReturnValuePaise;
}

/**
 * Reverses any live stock movements for `vendorCreditId` and, if the vendor credit
 * is in an active state (`open` or `closed`), inserts negative stock-out movements
 * for every line with `return_to_stock = TRUE` and `track_stock = TRUE`.
 *
 * Each movement's `value_paise` is fixed at the exact amount credited to Inventory
 * for that line (taxable_value + tax if not ITC-eligible).
 * Returning more than stock on hand is allowed with non-blocking warnings.
 */
export async function applyVendorCreditStock(
  client: PoolClient,
  input: { userId: string; vendorCreditId: string; affectedItemsOut?: Set<string> }
): Promise<StockWarning[]> {
  const { userId, vendorCreditId } = input;
  const warnings: StockWarning[] = [];

  const prevRes = await client.query<{ item_id: string }>(
    `SELECT DISTINCT item_id
     FROM accounting_stock_movements
     WHERE user_id = $1
       AND source_type = 'vendor_credit'
       AND source_id = $2
       AND reversed_at IS NULL`,
    [userId, vendorCreditId]
  );

  const affectedItems = new Set<string>(prevRes.rows.map((r) => r.item_id));

  await client.query(
    `UPDATE accounting_stock_movements
     SET reversed_at = NOW()
     WHERE user_id = $1
       AND source_type = 'vendor_credit'
       AND source_id = $2
       AND reversed_at IS NULL`,
    [userId, vendorCreditId]
  );

  const vcRes = await client.query<{
    id: string;
    vendor_credit_number: string;
    status: string;
    vendor_credit_date: string;
    deleted_at: string | null;
  }>(
    `SELECT id, vendor_credit_number, status,
            vendor_credit_date::text AS vendor_credit_date, deleted_at
     FROM accounting_vendor_credits
     WHERE id = $1 AND user_id = $2
     FOR UPDATE`,
    [vendorCreditId, userId]
  );
  const vc = vcRes.rows[0];

  if (vc && !vc.deleted_at && (vc.status === "open" || vc.status === "closed")) {
    const linesRes = await client.query<{
      item_id: string | null;
      item_name: string;
      quantity: string;
      itc_eligible: boolean;
      taxable_value: string;
      cgst_amount: string;
      sgst_amount: string;
      igst_amount: string;
    }>(
      `SELECT l.item_id,
              i.name AS item_name,
              l.quantity::numeric(12,3)::text AS quantity,
              l.itc_eligible,
              l.taxable_value::numeric(12,2)::text AS taxable_value,
              l.cgst_amount::numeric(12,2)::text AS cgst_amount,
              l.sgst_amount::numeric(12,2)::text AS sgst_amount,
              l.igst_amount::numeric(12,2)::text AS igst_amount
       FROM accounting_vendor_credit_items l
       INNER JOIN accounting_items i
         ON i.id = l.item_id AND i.user_id = $2
       WHERE l.vendor_credit_id = $1
         AND l.deleted_at IS NULL
         AND l.return_to_stock = TRUE
         AND l.item_id IS NOT NULL
         AND i.track_stock = TRUE`,
      [vendorCreditId, userId]
    );

    const itemMap = new Map<string, { name: string; requestedMilli: number }>();

    for (const line of linesRes.rows) {
      if (!line.item_id) continue;
      affectedItems.add(line.item_id);
      const qtyMilli = toMilliQty(line.quantity);
      const existing = itemMap.get(line.item_id);
      if (existing) {
        existing.requestedMilli += qtyMilli;
      } else {
        itemMap.set(line.item_id, {
          name: line.item_name,
          requestedMilli: qtyMilli,
        });
      }

      const taxablePaise = toPaise(line.taxable_value);
      const taxPaise =
        toPaise(line.cgst_amount) +
        toPaise(line.sgst_amount) +
        toPaise(line.igst_amount);
      const valuePaise = taxablePaise + (line.itc_eligible ? 0 : taxPaise);
      const unitCostPaise =
        qtyMilli > 0
          ? Number(
              roundHalfUp(BigInt(valuePaise) * BigInt(1000), BigInt(qtyMilli))
            )
          : 0;

      await client.query(
        `INSERT INTO accounting_stock_movements (
           user_id, item_id, qty_change, value_paise, unit_cost_paise,
           cost_estimated, source_type, source_id, movement_date, note
         )
         VALUES ($1, $2, -($3::numeric(12,3)), $4::bigint, $5::bigint, FALSE, 'vendor_credit', $6, $7::date, $8)`,
        [
          userId,
          line.item_id,
          line.quantity,
          String(valuePaise),
          String(unitCostPaise),
          vendorCreditId,
          vc.vendor_credit_date,
          `Vendor Credit ${vc.vendor_credit_number}`,
        ]
      );
    }

    for (const itemId of affectedItems) {
      input.affectedItemsOut?.add(itemId);
      const newQtyStr = await recomputeItemStockQty(client, userId, itemId);
      const req = itemMap.get(itemId);
      if (req) {
        const remainingMilli = toMilliQty(newQtyStr);
        if (remainingMilli < 0) {
          const availableBeforeMilli = remainingMilli + req.requestedMilli;
          const availStr = fromMilliQty(availableBeforeMilli);
          warnings.push({
            item_id: itemId,
            item_name: req.name,
            available_before: availStr,
            requested: fromMilliQty(req.requestedMilli),
            remaining: newQtyStr,
            message: `Only ${availStr} in stock for ${req.name}`,
          });
        }
      }
    }
    return warnings;
  }

  for (const itemId of affectedItems) {
    input.affectedItemsOut?.add(itemId);
    await recomputeItemStockQty(client, userId, itemId);
  }
  return warnings;
}
