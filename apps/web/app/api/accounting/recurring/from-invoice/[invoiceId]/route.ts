import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  notFound,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { todayInTimezone } from "@/lib/accounting/recurrence";

export async function POST(request: Request,
  context: { params: Promise<{ invoiceId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { invoiceId } = await context.params;
  if (!uuidSchema.safeParse(invoiceId).success) {
    return badRequest("Invalid invoice id");
  }

  const [invRes, itemsRes, settingsRes] = await Promise.all([
    query<{
      id: string;
      contact_id: string;
      invoice_number: string;
      discount: string | number;
      discount_type: "flat" | "percent";
      place_of_supply: string | null;
      is_inter_state: boolean;
      terms: string | null;
      notes: string | null;
      contact_name: string | null;
    }>(
      `SELECT i.id, i.contact_id, i.invoice_number, i.discount, i.discount_type,
              i.place_of_supply, i.is_inter_state, i.terms, i.notes,
              c.name AS contact_name
       FROM accounting_invoices i
       LEFT JOIN accounting_contacts c ON c.id = i.contact_id
       WHERE i.id = $1 AND i.user_id = $2 AND i.deleted_at IS NULL
       LIMIT 1`,
      [invoiceId, userId]
    ),
    query<{
      item_id: string | null;
      description: string;
      hsn_code: string | null;
      quantity: string | number;
      unit_price: string | number;
      gst_rate: string | number;
    }>(
      `SELECT item_id, description, hsn_code, quantity, unit_price, gst_rate
       FROM accounting_invoice_items
       WHERE invoice_id = $1 AND deleted_at IS NULL
       ORDER BY created_at ASC`,
      [invoiceId]
    ),
    query<{ timezone: string; default_payment_terms_days: number }>(
      `SELECT COALESCE(timezone, 'Asia/Kolkata') AS timezone,
              COALESCE(default_payment_terms_days, 15) AS default_payment_terms_days
       FROM accounting_settings
       WHERE user_id = $1
       LIMIT 1`,
      [userId]
    ),
  ]);

  const inv = invRes.rows[0];
  if (!inv) return notFound("Invoice not found");

  const tz = settingsRes.rows[0]?.timezone || "Asia/Kolkata";
  const dueDays = settingsRes.rows[0]?.default_payment_terms_days ?? 15;

  return NextResponse.json({
    success: true,
    prefill: {
      kind: "invoice",
      name: `Recurring: ${inv.contact_name || inv.invoice_number}`,
      frequency_unit: "month",
      frequency_interval: 1,
      start_date: todayInTimezone(tz),
      payload: {
        contact_id: inv.contact_id,
        discount: fromPaiseNumber(toPaise(inv.discount)),
        discount_type: inv.discount_type,
        place_of_supply: inv.place_of_supply,
        is_inter_state: Boolean(inv.is_inter_state),
        terms: inv.terms,
        notes: inv.notes,
        due_days: dueDays,
        create_status: "draft",
        lines: itemsRes.rows.map((r) => ({
          item_id: r.item_id,
          description: r.description,
          hsn_code: r.hsn_code,
          quantity: Number(r.quantity),
          unit_price: fromPaiseNumber(toPaise(r.unit_price)),
          gst_rate: fromPaiseNumber(toPaise(r.gst_rate)),
        })),
      },
    },
  });
}
