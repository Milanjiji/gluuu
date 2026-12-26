import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query<{
    contractor_name: string;
    bill_count: string | number;
    total_sales: string | number;
    total_commission: string | number;
  }>(
    `SELECT TRIM(contractor_name) AS contractor_name,
            COUNT(*)::int AS bill_count,
            COALESCE(SUM(total), 0)::numeric AS total_sales,
            COALESCE(SUM(total * COALESCE(contractor_commission_pct, 0) / 100.0), 0)::numeric AS total_commission
     FROM accounting_invoices
     WHERE user_id = $1
       AND deleted_at IS NULL
       AND status <> 'cancelled'
       AND contractor_name IS NOT NULL
       AND TRIM(contractor_name) <> ''
     GROUP BY 1
     ORDER BY total_sales DESC`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    contractors: res.rows.map((r) => ({
      contractorName: r.contractor_name,
      billCount: Number(r.bill_count),
      totalSales: Number(r.total_sales),
      totalCommission: Number(Number(r.total_commission).toFixed(2)),
    })),
  });
}
