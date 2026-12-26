import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT o.*, inv.invoice_number
     FROM accounting_jewellery_old_gold o
     LEFT JOIN accounting_invoices inv ON inv.id = o.invoice_id
     WHERE o.user_id = $1
     ORDER BY o.created_at DESC
     LIMIT 100`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    oldGold: res.rows.map((r) => ({
      ...r,
      weight_grams: Number(r.weight_grams),
      exchange_value: Number(r.exchange_value),
    })),
  });
}
