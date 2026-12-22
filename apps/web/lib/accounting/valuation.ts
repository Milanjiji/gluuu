import type { PoolClient } from "pg";
import { SYSTEM_KEYS } from "@/lib/accounting/chart";
import { repostSource } from "@/lib/accounting/ledger";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import {
  fromMilliQty,
  localTodayIso,
  setOpeningStockMovement,
  toMilliQty,
} from "@/lib/accounting/stock";

export class ValuationLockError extends Error {
  public readonly status = 409;
  public readonly lockDate: string;

  constructor(lockDate: string) {
    super(`This change would alter costs in a locked period. Books are closed up to ${lockDate}.`);
    this.name = "ValuationLockError";
    this.lockDate = lockDate;
  }
}

export interface ReplayMovementInput {
  id: string;
  source_type:
    | "invoice"
    | "adjustment"
    | "opening"
    | "bill"
    | "credit_note"
    | "vendor_credit"
    | "grn";
  source_id: string | null;
  movement_date: string;
  created_at: string;
  qty_change: string | number;
  value_paise: string | number;
}

export interface ReplayedMovement {
  id: string;
  source_type:
    | "invoice"
    | "adjustment"
    | "opening"
    | "bill"
    | "credit_note"
    | "vendor_credit"
    | "grn";
  source_id: string | null;
  movement_date: string;
  qty_milli: number;
  value_paise: number;
  unit_cost_paise: number;
  cost_estimated: boolean;
  running_qty_milli: number;
  running_value_paise: number;
}

export interface ReplayResult {
  movements: ReplayedMovement[];
  qty_on_hand_milli: number;
  value_on_hand_paise: number;
  average_cost_paise: number | null;
  has_estimated: boolean;
}

const BI_ZERO = BigInt(0);
const BI_TWO = BigInt(2);
const BI_THOUSAND = BigInt(1000);

/**
 * Integer half-up division for non-negative numerator and positive denominator.
 */
export function roundHalfUpBigInt(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= BI_ZERO) {
    throw new Error("Denominator must be positive");
  }
  if (numerator < BI_ZERO) {
    return -roundHalfUpBigInt(-numerator, denominator);
  }
  return (numerator + denominator / BI_TWO) / denominator;
}

/**
 * Pure weighted-average cost replay over a list of live stock movements.
 *
 * Movements are ordered by (movement_date ASC, created_at ASC, id ASC).
 * Remainder rule:
 *   - Normal stock-out (qty_out < qty_on_hand): cost = round_half_up(qty_out * value_on_hand / qty_on_hand).
 *   - Full depletion (qty_out == qty_on_hand): cost = value_on_hand so remaining value is exact 0.
 *   - Shortfall (qty_out > qty_on_hand): available part consumes value_on_hand, shortfall is
 *     costed at fallbackUnitCostPaise, and cost_estimated = true.
 */
export function replayMovements(
  movements: readonly ReplayMovementInput[],
  fallbackUnitCostPaise: number
): ReplayResult {
  const sorted = [...movements].sort((a, b) => {
    if (a.movement_date !== b.movement_date) {
      return a.movement_date < b.movement_date ? -1 : 1;
    }
    if (a.created_at !== b.created_at) {
      return a.created_at < b.created_at ? -1 : 1;
    }
    if (a.id !== b.id) {
      return a.id < b.id ? -1 : 1;
    }
    return 0;
  });

  let qtyOnHandMilli = BI_ZERO;
  let valueOnHandPaise = BI_ZERO;
  let hasEstimated = false;
  const fallbackBig = BigInt(Math.max(0, Math.trunc(fallbackUnitCostPaise)));

  const replayed: ReplayedMovement[] = [];

  for (const m of sorted) {
    const qtyMilliNum =
      typeof m.qty_change === "number"
        ? Math.round(m.qty_change * 1000)
        : toMilliQty(m.qty_change);
    const qtyMilli = BigInt(qtyMilliNum);

    if (qtyMilli >= BI_ZERO) {
      const inValue = BigInt(
        typeof m.value_paise === "number"
          ? Math.trunc(m.value_paise)
          : Number(m.value_paise)
      );
      qtyOnHandMilli += qtyMilli;
      valueOnHandPaise += inValue;
      const unitCostPaise =
        qtyMilli > BI_ZERO
          ? Number(roundHalfUpBigInt(inValue * BI_THOUSAND, qtyMilli))
          : 0;

      replayed.push({
        id: m.id,
        source_type: m.source_type,
        source_id: m.source_id,
        movement_date: m.movement_date,
        qty_milli: qtyMilliNum,
        value_paise: Number(inValue),
        unit_cost_paise: unitCostPaise,
        cost_estimated: false,
        running_qty_milli: Number(qtyOnHandMilli),
        running_value_paise: Number(valueOnHandPaise),
      });
    } else {
      const outMilli = -qtyMilli;
      let costPaise: bigint;
      let costEstimated = false;

      if (m.source_type === "vendor_credit") {
        // Vendor credit stock-out has a fixed value matching the Inventory credit on the vendor credit.
        costPaise = BigInt(
          Math.max(
            0,
            typeof m.value_paise === "number"
              ? Math.trunc(m.value_paise)
              : Number(m.value_paise)
          )
        );
        qtyOnHandMilli -= outMilli;
        valueOnHandPaise -= costPaise;
      } else if (qtyOnHandMilli >= outMilli) {
        if (qtyOnHandMilli === outMilli) {
          costPaise = valueOnHandPaise;
        } else {
          costPaise = roundHalfUpBigInt(outMilli * valueOnHandPaise, qtyOnHandMilli);
        }
        qtyOnHandMilli -= outMilli;
        valueOnHandPaise -= costPaise;
      } else {
        const availMilli = qtyOnHandMilli > BI_ZERO ? qtyOnHandMilli : BI_ZERO;
        const availCost = availMilli > BI_ZERO ? valueOnHandPaise : BI_ZERO;
        const shortfallMilli = outMilli - availMilli;
        const shortfallCost = roundHalfUpBigInt(shortfallMilli * fallbackBig, BI_THOUSAND);
        costPaise = availCost + shortfallCost;
        qtyOnHandMilli -= outMilli;
        valueOnHandPaise -= costPaise;
        costEstimated = true;
        hasEstimated = true;
      }

      const unitCostPaise =
        outMilli > BI_ZERO
          ? Number(roundHalfUpBigInt(costPaise * BI_THOUSAND, outMilli))
          : 0;

      replayed.push({
        id: m.id,
        source_type: m.source_type,
        source_id: m.source_id,
        movement_date: m.movement_date,
        qty_milli: qtyMilliNum,
        value_paise: Number(costPaise),
        unit_cost_paise: unitCostPaise,
        cost_estimated: costEstimated,
        running_qty_milli: Number(qtyOnHandMilli),
        running_value_paise: Number(valueOnHandPaise),
      });
    }
  }

  const averageCostPaise =
    qtyOnHandMilli > BI_ZERO
      ? Number(roundHalfUpBigInt(valueOnHandPaise * BI_THOUSAND, qtyOnHandMilli))
      : null;

  return {
    movements: replayed,
    qty_on_hand_milli: Number(qtyOnHandMilli),
    value_on_hand_paise: Number(valueOnHandPaise),
    average_cost_paise: averageCostPaise,
    has_estimated: hasEstimated,
  };
}

/**
 * Replays an item's live stock movements from Postgres (optionally up to `asOf`).
 */
export async function replayItem(
  client: PoolClient,
  input: { userId: string; itemId: string; asOf?: string }
): Promise<ReplayResult> {
  const itemRes = await client.query<{
    last_purchase_price: string | null;
    opening_unit_cost: string | null;
  }>(
    `SELECT last_purchase_price::text AS last_purchase_price,
            opening_unit_cost::text AS opening_unit_cost
     FROM accounting_items
     WHERE id = $1 AND user_id = $2`,
    [input.itemId, input.userId]
  );

  const item = itemRes.rows[0];
  const fallbackUnitCostPaise =
    item?.last_purchase_price !== null && item?.last_purchase_price !== undefined
      ? toPaise(item.last_purchase_price)
      : item?.opening_unit_cost !== null && item?.opening_unit_cost !== undefined
        ? toPaise(item.opening_unit_cost)
        : 0;

  const params: unknown[] = [input.userId, input.itemId];
  let dateFilter = "";
  if (input.asOf) {
    params.push(input.asOf);
    dateFilter = `AND movement_date <= $3::date`;
  }

  const movRes = await client.query<ReplayMovementInput>(
    `SELECT
       id,
       source_type,
       source_id,
       movement_date::text AS movement_date,
       created_at::text AS created_at,
       qty_change::numeric(12,3)::text AS qty_change,
       value_paise::text AS value_paise
     FROM accounting_stock_movements
     WHERE user_id = $1
       AND item_id = $2
       AND reversed_at IS NULL
       ${dateFilter}
     ORDER BY movement_date ASC, created_at ASC, id ASC`,
    params
  );

  return replayMovements(movRes.rows, fallbackUnitCostPaise);
}

/**
 * Recomputes weighted-average costs for an item, persists updated movement costs,
 * updates cached `stock_qty` & `average_cost` on `accounting_items`, and reposts
 * `cogs` (and any affected negative `stock_adjustment`) ledger entries when amounts change.
 *
 * Note: Replaying the entire item history is exact and fast for normal volumes;
 * very large movement histories may need an incremental / checkpointed method later.
 */
export async function recostItem(
  client: PoolClient,
  input: { userId: string; itemId: string; createdBy?: string | null }
): Promise<ReplayResult> {
  const { userId, itemId } = input;

  const replay = await replayItem(client, { userId, itemId });

  // Persist replayed costs on live movements
  for (const m of replay.movements) {
    if (m.qty_milli < 0) {
      await client.query(
        `UPDATE accounting_stock_movements
         SET value_paise = $1::bigint,
             unit_cost_paise = $2::bigint,
             cost_estimated = $3
         WHERE id = $4 AND user_id = $5`,
        [
          String(m.value_paise),
          String(m.unit_cost_paise),
          m.cost_estimated,
          m.id,
          userId,
        ]
      );
    } else {
      await client.query(
        `UPDATE accounting_stock_movements
         SET unit_cost_paise = $1::bigint,
             cost_estimated = FALSE
         WHERE id = $2 AND user_id = $3`,
        [String(m.unit_cost_paise), m.id, userId]
      );
    }
  }

  // Update item cache
  const stockQtyStr = fromMilliQty(replay.qty_on_hand_milli);
  const avgCostStr =
    replay.average_cost_paise !== null ? fromPaise(replay.average_cost_paise) : null;

  await client.query(
    `UPDATE accounting_items
     SET stock_qty = $1::numeric(12,3),
         average_cost = $2::numeric(12,2),
         updated_at = NOW()
     WHERE id = $3 AND user_id = $4`,
    [stockQtyStr, avgCostStr, itemId, userId]
  );

  const settingsRes = await client.query<{ lock_date: string | null }>(
    `SELECT lock_date::text AS lock_date
     FROM accounting_settings
     WHERE user_id = $1`,
    [userId]
  );
  const lockDate = settingsRes.rows[0]?.lock_date ?? null;

  // Repost any negative stock_adjustment ledger entries whose cost changed
  const negAdjustments = replay.movements.filter(
    (m) => m.source_type === "adjustment" && m.qty_milli < 0
  );
  for (const adj of negAdjustments) {
    const liveAdjEntry = await client.query<{
      id: string;
      entry_date: string;
      debit_total: string;
    }>(
      `SELECT e.id, e.entry_date::text AS entry_date,
              COALESCE(SUM(l.debit_paise), 0)::bigint::text AS debit_total
       FROM accounting_ledger_entries e
       INNER JOIN accounting_ledger_lines l ON l.entry_id = e.id
       WHERE e.user_id = $1
         AND e.source_type = 'stock_adjustment'
         AND e.source_id = $2
         AND e.reversed_by_entry_id IS NULL
       GROUP BY e.id, e.entry_date`,
      [userId, adj.id]
    );
    const existing = liveAdjEntry.rows[0];
    if (!existing) continue;
    const currentAdjPaise = Number(existing.debit_total);
    if (currentAdjPaise === adj.value_paise) continue;

    if (lockDate && (adj.movement_date <= lockDate || existing.entry_date <= lockDate)) {
      throw new ValuationLockError(lockDate);
    }

    await repostSource(client, {
      userId,
      sourceType: "stock_adjustment",
      sourceId: adj.id,
      reversalDate: adj.movement_date,
      newPosting:
        adj.value_paise > 0
          ? {
              entryDate: adj.movement_date,
              voucherType: "journal",
              narration: `Stock adjustment loss`,
              createdBy: input.createdBy ?? null,
              lines: [
                { systemKey: SYSTEM_KEYS.COGS, debitPaise: adj.value_paise },
                { systemKey: SYSTEM_KEYS.INVENTORY, creditPaise: adj.value_paise },
              ],
            }
          : null,
    });
  }

  // Find every invoice that has ever had a stock movement for this item
  const invIdsRes = await client.query<{ source_id: string }>(
    `SELECT DISTINCT source_id
     FROM accounting_stock_movements
     WHERE user_id = $1
       AND item_id = $2
       AND source_type = 'invoice'
       AND source_id IS NOT NULL`,
    [userId, itemId]
  );

  for (const row of invIdsRes.rows) {
    const invoiceId = row.source_id;
    const invRes = await client.query<{
      id: string;
      invoice_number: string;
      issue_date: string;
      status: string;
      deleted_at: string | null;
    }>(
      `SELECT id, invoice_number, issue_date::text AS issue_date, status, deleted_at
       FROM accounting_invoices
       WHERE id = $1 AND user_id = $2`,
      [invoiceId, userId]
    );
    const inv = invRes.rows[0];
    if (!inv) continue;

    const cogsSumRes = await client.query<{ total_cogs: string }>(
      `SELECT COALESCE(SUM(value_paise), 0)::bigint::text AS total_cogs
       FROM accounting_stock_movements
       WHERE user_id = $1
         AND source_type = 'invoice'
         AND source_id = $2
         AND reversed_at IS NULL`,
      [userId, invoiceId]
    );
    const totalCogsPaise = Number(cogsSumRes.rows[0]?.total_cogs ?? 0);

    const liveCogsRes = await client.query<{
      id: string;
      entry_date: string;
      debit_total: string;
    }>(
      `SELECT e.id, e.entry_date::text AS entry_date,
              COALESCE(SUM(l.debit_paise), 0)::bigint::text AS debit_total
       FROM accounting_ledger_entries e
       INNER JOIN accounting_ledger_lines l ON l.entry_id = e.id
       WHERE e.user_id = $1
         AND e.source_type = 'cogs'
         AND e.source_id = $2
         AND e.reversed_by_entry_id IS NULL
       GROUP BY e.id, e.entry_date`,
      [userId, invoiceId]
    );
    const liveCogs = liveCogsRes.rows[0];
    const currentPostedPaise = liveCogs ? Number(liveCogs.debit_total) : 0;

    if (totalCogsPaise === currentPostedPaise) {
      continue;
    }

    if (lockDate && (inv.issue_date <= lockDate || (liveCogs && liveCogs.entry_date <= lockDate))) {
      throw new ValuationLockError(lockDate);
    }

    await repostSource(client, {
      userId,
      sourceType: "cogs",
      sourceId: invoiceId,
      reversalDate: inv.issue_date,
      newPosting:
        totalCogsPaise > 0
          ? {
              entryDate: inv.issue_date,
              voucherType: "journal",
              narration: `Cost of goods sold: Invoice ${inv.invoice_number}`,
              createdBy: input.createdBy ?? null,
              lines: [
                { systemKey: SYSTEM_KEYS.COGS, debitPaise: totalCogsPaise },
                { systemKey: SYSTEM_KEYS.INVENTORY, creditPaise: totalCogsPaise },
              ],
            }
          : null,
    });
  }

  return replay;
}

export async function resolveOpeningStockDate(
  client: PoolClient,
  userId: string
): Promise<string> {
  const res = await client.query<{
    opening_balance_date: string | null;
    financial_year_start_month: number | null;
  }>(
    `SELECT opening_balance_date::text AS opening_balance_date,
            financial_year_start_month
     FROM accounting_settings
     WHERE user_id = $1
     LIMIT 1`,
    [userId]
  );
  const row = res.rows[0];
  if (row?.opening_balance_date) {
    return row.opening_balance_date;
  }
  const fyStartMonth = Number(row?.financial_year_start_month || 4);
  const today = localTodayIso();
  const [yStr, mStr] = today.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const fyYear = m >= fyStartMonth ? y : y - 1;
  return `${fyYear}-${String(fyStartMonth).padStart(2, "0")}-01`;
}

export async function syncOpeningStock(
  client: PoolClient,
  input: {
    userId: string;
    itemId: string;
    itemName: string;
    quantity: string | number;
    openingUnitCostPaise: number;
    createdBy?: string | null;
  }
): Promise<void> {
  const openingDate = await resolveOpeningStockDate(client, input.userId);
  const { valuePaise } = await setOpeningStockMovement(client, {
    userId: input.userId,
    itemId: input.itemId,
    quantity: input.quantity,
    openingUnitCostPaise: input.openingUnitCostPaise,
    movementDate: openingDate,
  });

  await repostSource(client, {
    userId: input.userId,
    sourceType: "opening_stock",
    sourceId: input.itemId,
    reversalDate: openingDate,
    newPosting:
      valuePaise > 0
        ? {
            entryDate: openingDate,
            voucherType: "journal",
            narration: `Opening stock: ${input.itemName}`,
            createdBy: input.createdBy ?? null,
            lines: [
              { systemKey: SYSTEM_KEYS.INVENTORY, debitPaise: valuePaise },
              { systemKey: SYSTEM_KEYS.OPENING_BALANCE_EQUITY, creditPaise: valuePaise },
            ],
          }
        : null,
  });

  await recostItem(client, {
    userId: input.userId,
    itemId: input.itemId,
    createdBy: input.createdBy ?? null,
  });
}

/**
 * Helper to recost a deduplicated list of item IDs inside a transaction.
 */
export async function recostItems(
  client: PoolClient,
  input: { userId: string; itemIds: Iterable<string>; createdBy?: string | null }
): Promise<void> {
  const seen = new Set<string>();
  for (const id of input.itemIds) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    await recostItem(client, {
      userId: input.userId,
      itemId: id,
      createdBy: input.createdBy ?? null,
    });
  }
}
