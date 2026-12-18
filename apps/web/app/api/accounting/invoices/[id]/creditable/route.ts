import { NextResponse } from "next/server";
import {
  badRequest,
  notFound,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { fromMilliQty, toMilliQty } from "@/lib/accounting/stock";
import { query } from "@/lib/db";

export async function GET(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid invoice id");

  const invRes = await query<{
    id: string;
    invoice_number: string;
    contact_id: string;
    contact_name: string | null;
    status: string;
    place_of_supply: string | null;
    is_inter_state: boolean;
    total: string;
  }>(
    `SELECT i.id, i.invoice_number, i.contact_id, c.name AS contact_name,
            i.status, i.place_of_supply, i.is_inter_state, i.total::text AS total
     FROM accounting_invoices i
     LEFT JOIN accounting_contacts c ON c.id = i.contact_id
     WHERE i.id = $1 AND i.user_id = $2 AND i.deleted_at IS NULL
     LIMIT 1`,
    [id, userId]
  );
  const inv = invRes.rows[0];
  if (!inv) return notFound("Invoice");

  const [linesRes, creditedTotalRes] = await Promise.all([
    query<{
      id: string;
      item_id: string | null;
      description: string;
      hsn_code: string | null;
      quantity: string;
      unit_price: string;
      gst_rate: string;
      track_stock: boolean | null;
      credited_qty: string;
    }>(
      `SELECT l.id,
              l.item_id,
              l.description,
              l.hsn_code,
              l.quantity::numeric(12,3)::text AS quantity,
              l.unit_price::numeric(12,2)::text AS unit_price,
              l.gst_rate::numeric(5,2)::text AS gst_rate,
              i.track_stock,
              COALESCE((
                SELECT SUM(cni.quantity)
                FROM accounting_credit_note_items cni
                INNER JOIN accounting_credit_notes cn ON cn.id = cni.credit_note_id
                WHERE cni.invoice_item_id = l.id
                  AND cni.deleted_at IS NULL
                  AND cn.deleted_at IS NULL
                  AND cn.status <> 'cancelled'
              ), 0)::numeric(12,3)::text AS credited_qty
       FROM accounting_invoice_items l
       LEFT JOIN accounting_items i ON i.id = l.item_id
       WHERE l.invoice_id = $1 AND l.deleted_at IS NULL
       ORDER BY l.created_at ASC`,
      [id]
    ),
    query<{ total_credited: string }>(
      `SELECT COALESCE(SUM(total), 0)::numeric(12,2)::text AS total_credited
       FROM accounting_credit_notes
       WHERE invoice_id = $1
         AND user_id = $2
         AND deleted_at IS NULL
         AND status <> 'cancelled'`,
      [id, userId]
    ),
  ]);

  const invTotalPaise = toPaise(inv.total);
  const alreadyCreditedPaise = toPaise(creditedTotalRes.rows[0]?.total_credited ?? "0");
  const availableTotalPaise = Math.max(0, invTotalPaise - alreadyCreditedPaise);

  return NextResponse.json({
    success: true,
    invoice: {
      id: inv.id,
      invoice_number: inv.invoice_number,
      contact_id: inv.contact_id,
      contact_name: inv.contact_name,
      status: inv.status,
      place_of_supply: inv.place_of_supply,
      is_inter_state: inv.is_inter_state,
      total: inv.total,
      already_credited: fromPaise(alreadyCreditedPaise),
      available_total: fromPaise(availableTotalPaise),
    },
    lines: linesRes.rows.map((l) => {
      const soldMilli = toMilliQty(l.quantity);
      const creditedMilli = toMilliQty(l.credited_qty);
      const availableMilli = Math.max(0, soldMilli - creditedMilli);
      return {
        invoice_item_id: l.id,
        item_id: l.item_id,
        description: l.description,
        hsn_code: l.hsn_code,
        unit_price: Number(l.unit_price),
        gst_rate: Number(l.gst_rate),
        track_stock: Boolean(l.track_stock),
        qty_sold: fromMilliQty(soldMilli),
        qty_credited: fromMilliQty(creditedMilli),
        qty_available: fromMilliQty(availableMilli),
      };
    }),
  });
}
