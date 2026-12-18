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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid bill id");

  const billRes = await query<{
    id: string;
    bill_number: string;
    internal_number: string;
    contact_id: string;
    contact_name: string | null;
    status: string;
    place_of_supply: string | null;
    is_inter_state: boolean;
    total: string;
  }>(
    `SELECT b.id, b.bill_number, b.internal_number, b.contact_id,
            c.name AS contact_name, b.status, b.place_of_supply,
            b.is_inter_state, b.total::text AS total
     FROM accounting_bills b
     LEFT JOIN accounting_contacts c ON c.id = b.contact_id
     WHERE b.id = $1 AND b.user_id = $2 AND b.deleted_at IS NULL
     LIMIT 1`,
    [id, userId]
  );
  const bill = billRes.rows[0];
  if (!bill) return notFound("Bill");

  const [linesRes, creditedTotalRes] = await Promise.all([
    query<{
      id: string;
      item_id: string | null;
      expense_account_id: string | null;
      description: string;
      hsn_code: string | null;
      quantity: string;
      unit_price: string;
      gst_rate: string;
      itc_eligible: boolean;
      track_stock: boolean | null;
      credited_qty: string;
    }>(
      `SELECT l.id,
              l.item_id,
              l.expense_account_id,
              l.description,
              l.hsn_code,
              l.quantity::numeric(12,3)::text AS quantity,
              l.unit_price::numeric(12,2)::text AS unit_price,
              l.gst_rate::numeric(5,2)::text AS gst_rate,
              l.itc_eligible,
              i.track_stock,
              COALESCE((
                SELECT SUM(vci.quantity)
                FROM accounting_vendor_credit_items vci
                INNER JOIN accounting_vendor_credits vc ON vc.id = vci.vendor_credit_id
                WHERE vci.bill_item_id = l.id
                  AND vci.deleted_at IS NULL
                  AND vc.deleted_at IS NULL
                  AND vc.status <> 'cancelled'
              ), 0)::numeric(12,3)::text AS credited_qty
       FROM accounting_bill_items l
       LEFT JOIN accounting_items i ON i.id = l.item_id
       WHERE l.bill_id = $1 AND l.deleted_at IS NULL
       ORDER BY l.created_at ASC`,
      [id]
    ),
    query<{ total_credited: string }>(
      `SELECT COALESCE(SUM(total), 0)::numeric(12,2)::text AS total_credited
       FROM accounting_vendor_credits
       WHERE bill_id = $1
         AND user_id = $2
         AND deleted_at IS NULL
         AND status <> 'cancelled'`,
      [id, userId]
    ),
  ]);

  const billTotalPaise = toPaise(bill.total);
  const totalCreditedPaise = toPaise(
    creditedTotalRes.rows[0]?.total_credited ?? "0"
  );
  const remainingTotalPaise = Math.max(0, billTotalPaise - totalCreditedPaise);

  return NextResponse.json({
    success: true,
    bill: {
      id: bill.id,
      bill_number: bill.bill_number,
      internal_number: bill.internal_number,
      contact_id: bill.contact_id,
      contact_name: bill.contact_name,
      status: bill.status,
      place_of_supply: bill.place_of_supply,
      is_inter_state: bill.is_inter_state,
      total: fromPaise(billTotalPaise),
      total_credited: fromPaise(totalCreditedPaise),
      remaining_creditable_total: fromPaise(remainingTotalPaise),
    },
    lines: linesRes.rows.map((l) => {
      const boughtMilli = toMilliQty(l.quantity);
      const creditedMilli = toMilliQty(l.credited_qty);
      const availMilli = Math.max(0, boughtMilli - creditedMilli);
      return {
        bill_item_id: l.id,
        item_id: l.item_id,
        expense_account_id: l.expense_account_id,
        description: l.description,
        hsn_code: l.hsn_code,
        quantity: Number(l.quantity),
        credited_qty: Number(l.credited_qty),
        available_qty: Number(fromMilliQty(availMilli)),
        unit_price: Number(l.unit_price),
        gst_rate: Number(l.gst_rate),
        itc_eligible: Boolean(l.itc_eligible),
        track_stock: Boolean(l.track_stock),
      };
    }),
  });
}
