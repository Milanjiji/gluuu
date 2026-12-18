import { NextResponse } from "next/server";
import {
  badRequest,
  notFound,
  parsePagination,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { fromPaise } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { fromMilliQty } from "@/lib/accounting/stock";
import { replayItem } from "@/lib/accounting/valuation";
import { query, withTransaction } from "@/lib/db";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return badRequest("Invalid item id");
  }

  const itemRes = await query<{
    id: string;
    name: string;
    unit: string;
    track_stock: boolean;
    stock_qty: string;
    is_active: boolean;
  }>(
    `SELECT id, name, unit, track_stock, stock_qty::numeric(12,3)::text AS stock_qty, is_active
     FROM accounting_items
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [id, userId]
  );
  const item = itemRes.rows[0];
  if (!item) return notFound("Item");

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);

  const [countRes, listRes, replay] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total
       FROM accounting_stock_movements
       WHERE user_id = $1 AND item_id = $2`,
      [userId, id]
    ),
    query<{
      id: string;
      qty_change: string;
      value_paise: string;
      unit_cost_paise: string | null;
      cost_estimated: boolean;
      source_type: string;
      source_id: string | null;
      movement_date: string;
      note: string | null;
      created_at: string;
      reversed_at: string | null;
      invoice_number: string | null;
      bill_number: string | null;
      credit_note_number: string | null;
      vendor_credit_number: string | null;
    }>(
      `SELECT m.id,
              m.qty_change::numeric(12,3)::text AS qty_change,
              m.value_paise::text AS value_paise,
              m.unit_cost_paise::text AS unit_cost_paise,
              m.cost_estimated,
              m.source_type,
              m.source_id,
              m.movement_date::text AS movement_date,
              m.note,
              m.created_at,
              m.reversed_at,
              inv.invoice_number,
              b.bill_number,
              cn.credit_note_number,
              vc.vendor_credit_number
       FROM accounting_stock_movements m
       LEFT JOIN accounting_invoices inv
         ON m.source_type = 'invoice'
        AND inv.id = m.source_id
        AND inv.user_id = m.user_id
       LEFT JOIN accounting_bills b
         ON m.source_type = 'bill'
        AND b.id = m.source_id
        AND b.user_id = m.user_id
       LEFT JOIN accounting_credit_notes cn
         ON m.source_type = 'credit_note'
        AND cn.id = m.source_id
        AND cn.user_id = m.user_id
       LEFT JOIN accounting_vendor_credits vc
         ON m.source_type = 'vendor_credit'
        AND vc.id = m.source_id
        AND vc.user_id = m.user_id
       WHERE m.user_id = $1 AND m.item_id = $2
       ORDER BY m.movement_date DESC, m.created_at DESC
       LIMIT $3 OFFSET $4`,
      [userId, id, limit, offset]
    ),
    withTransaction((client) => replayItem(client, { userId, itemId: id })),
  ]);

  const total = Number(countRes.rows[0]?.total ?? 0);

  return NextResponse.json({
    success: true,
    item,
    valuation: {
      qty_on_hand: fromMilliQty(replay.qty_on_hand_milli),
      average_cost_paise: replay.average_cost_paise,
      average_cost:
        replay.average_cost_paise !== null ? fromPaise(replay.average_cost_paise) : null,
      value_on_hand_paise: replay.value_on_hand_paise,
      value_on_hand: fromPaise(replay.value_on_hand_paise),
      has_estimated: replay.has_estimated,
    },
    movements: listRes.rows.map((r) => {
      const valuePaise = Number(r.value_paise ?? 0);
      const unitCostPaise =
        r.unit_cost_paise !== null && r.unit_cost_paise !== undefined
          ? Number(r.unit_cost_paise)
          : null;
      return {
        ...r,
        value_paise: valuePaise,
        value: fromPaise(valuePaise),
        unit_cost_paise: unitCostPaise,
        unit_cost: unitCostPaise !== null ? fromPaise(unitCostPaise) : null,
      };
    }),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}
