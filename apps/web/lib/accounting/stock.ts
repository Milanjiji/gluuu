import type { PoolClient } from "pg";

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
 *
 * Stock value and COGS are NOT posted to the ledger in this step; they require
 * purchase bills and will be added with Bills.
 */
export async function applyInvoiceStock(
  client: PoolClient,
  input: { userId: string; invoiceId: string }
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
    await recomputeItemStockQty(client, userId, itemId);
  }
  return warnings;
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
    movementDate?: string;
    note?: string | null;
  }
): Promise<string> {
  const { userId, itemId } = input;
  const qtyMilli = toMilliQty(input.quantity);
  const qtyStr = fromMilliQty(qtyMilli);
  const movementDate = input.movementDate || localTodayIso();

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
         user_id, item_id, qty_change, source_type, source_id, movement_date, note
       )
       VALUES ($1, $2, $3::numeric(12,3), 'opening', NULL, $4::date, $5)`,
      [userId, itemId, qtyStr, movementDate, input.note || "Opening stock"]
    );
  }

  return recomputeItemStockQty(client, userId, itemId);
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
  }
): Promise<{ movementId: string; stockQty: string }> {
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

  const insRes = await client.query<{ id: string }>(
    `INSERT INTO accounting_stock_movements (
       user_id, item_id, qty_change, source_type, source_id, movement_date, note
     )
     VALUES ($1, $2, $3::numeric(12,3), 'adjustment', NULL, $4::date, $5)
     RETURNING id`,
    [userId, itemId, fromMilliQty(qtyMilli), date, note ?? null]
  );

  const stockQty = await recomputeItemStockQty(client, userId, itemId);
  return { movementId: insRes.rows[0].id, stockQty };
}
