import { NextResponse } from "next/server";
import { z } from "zod";
import { SYSTEM_KEYS } from "@/lib/accounting/chart";
import {
  badRequest,
  notFound,
  optionalTrimmedString,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import {
  LedgerValidationError,
  PeriodLockedError,
  postEntry,
} from "@/lib/accounting/ledger";
import { toPaise } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { parseValidDate, ReportValidationError } from "@/lib/accounting/reports";
import {
  createStockAdjustment,
  localTodayIso,
  StockValidationError,
  toMilliQty,
} from "@/lib/accounting/stock";
import {
  recostItem,
  replayItem,
  ValuationLockError,
} from "@/lib/accounting/valuation";
import { withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";

const adjustmentSchema = z.object({
  quantity: z.union([z.number().finite(), z.string().trim().min(1)]),
  unit_cost: z
    .union([z.number().finite().min(0), z.string().trim().min(1)])
    .nullable()
    .optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD")
    .optional(),
  note: optionalTrimmedString,
  allow_negative: z.boolean().optional().default(false),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return badRequest("Invalid item id");
  }

  const body = await request.json().catch(() => null);
  const parsed = adjustmentSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid adjustment payload");
  }

  try {
    const date = parseValidDate(parsed.data.date || localTodayIso(), "date");
    const qtyMilliCheck = toMilliQty(parsed.data.quantity);
    let providedUnitCostPaise: number | null = null;
    if (
      parsed.data.unit_cost !== undefined &&
      parsed.data.unit_cost !== null &&
      String(parsed.data.unit_cost).trim() !== ""
    ) {
      providedUnitCostPaise = toPaise(parsed.data.unit_cost);
      if (providedUnitCostPaise < 0) {
        return badRequest("Cost per unit cannot be negative");
      }
    }

    const result = await withTransaction(async (client) => {
      const settingsRes = await client.query<{ lock_date: string | null }>(
        `SELECT lock_date::text AS lock_date
         FROM accounting_settings
         WHERE user_id = $1
         LIMIT 1`,
        [userId]
      );
      const lockDate = settingsRes.rows[0]?.lock_date ?? null;
      if (lockDate && date <= lockDate) {
        throw new PeriodLockedError(lockDate, date);
      }

      let unitCostPaise = providedUnitCostPaise;
      if (qtyMilliCheck > 0 && unitCostPaise === null) {
        const preReplay = await replayItem(client, { userId, itemId: id });
        unitCostPaise = preReplay.average_cost_paise ?? 0;
      }

      const adj = await createStockAdjustment(client, {
        userId,
        itemId: id,
        quantity: parsed.data.quantity,
        date,
        note: parsed.data.note ?? null,
        allowNegative: parsed.data.allow_negative,
        unitCostPaise,
      });

      await recostItem(client, { userId, itemId: id, createdBy: actorId });

      const movRes = await client.query<{
        value_paise: string;
        item_name: string;
      }>(
        `SELECT m.value_paise::text AS value_paise, i.name AS item_name
         FROM accounting_stock_movements m
         INNER JOIN accounting_items i ON i.id = m.item_id
         WHERE m.id = $1 AND m.user_id = $2`,
        [adj.movementId, userId]
      );
      const movValuePaise = Number(movRes.rows[0]?.value_paise ?? 0);
      const itemName = movRes.rows[0]?.item_name ?? "Item";

      if (movValuePaise > 0) {
        const isGain = adj.qtyMilli > 0;
        const noteSuffix = parsed.data.note ? ` (${parsed.data.note})` : "";
        await postEntry(client, {
          userId,
          entryDate: date,
          voucherType: "journal",
          sourceType: "stock_adjustment",
          sourceId: adj.movementId,
          narration: `${isGain ? "Stock adjustment gain" : "Stock adjustment loss"}: ${itemName}${noteSuffix}`,
          createdBy: actorId,
          lines: isGain
            ? [
                { systemKey: SYSTEM_KEYS.INVENTORY, debitPaise: movValuePaise },
                { systemKey: SYSTEM_KEYS.COGS, creditPaise: movValuePaise },
              ]
            : [
                { systemKey: SYSTEM_KEYS.COGS, debitPaise: movValuePaise },
                { systemKey: SYSTEM_KEYS.INVENTORY, creditPaise: movValuePaise },
              ],
        });
      }

      const itemRes = await client.query<{ stock_qty: string }>(
        `SELECT stock_qty::numeric(12,3)::text AS stock_qty
         FROM accounting_items
         WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "stock.adjustment", entityType: "item", entityId: id, entityLabel: itemName, summary: `Stock adjusted for ${itemName}`, after: { movement_id: adj.movementId, quantity: String(parsed.data.quantity), value_paise: String(movValuePaise), stock_qty: itemRes.rows[0]?.stock_qty ?? null, date } });
      return {
        movementId: adj.movementId,
        stockQty: itemRes.rows[0]?.stock_qty ?? adj.stockQty,
        valuePaise: movValuePaise,
      };
    });

    return NextResponse.json(
      {
        success: true,
        movement_id: result.movementId,
        stock_qty: result.stockQty,
        value_paise: result.valuePaise,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'item', entityLabel: id, reason: 'Blocked save in locked period (item)' });
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof LedgerValidationError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.statusCode }
      );
    }
    if (err instanceof ReportValidationError) {
      return badRequest(err.message);
    }
    if (err instanceof StockValidationError) {
      if (err.status === 404) return notFound("Item");
      return badRequest(err.message);
    }
    throw err;
  }
}
