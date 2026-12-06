import { NextResponse } from "next/server";
import {
  badRequest,
  notFound,
  parsePagination,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { query } from "@/lib/db";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"]);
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

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total
       FROM accounting_stock_movements
       WHERE user_id = $1 AND item_id = $2`,
      [userId, id]
    ),
    query<{
      id: string;
      qty_change: string;
      source_type: string;
      source_id: string | null;
      movement_date: string;
      note: string | null;
      created_at: string;
      reversed_at: string | null;
      invoice_number: string | null;
    }>(
      `SELECT m.id,
              m.qty_change::numeric(12,3)::text AS qty_change,
              m.source_type,
              m.source_id,
              m.movement_date::text AS movement_date,
              m.note,
              m.created_at,
              m.reversed_at,
              inv.invoice_number
       FROM accounting_stock_movements m
       LEFT JOIN accounting_invoices inv
         ON m.source_type = 'invoice'
        AND inv.id = m.source_id
        AND inv.user_id = m.user_id
       WHERE m.user_id = $1 AND m.item_id = $2
       ORDER BY m.movement_date DESC, m.created_at DESC
       LIMIT $3 OFFSET $4`,
      [userId, id, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total ?? 0);

  return NextResponse.json({
    success: true,
    item,
    movements: listRes.rows,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}
