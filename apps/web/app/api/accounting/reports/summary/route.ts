import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import {
  badRequest,
  EXPENSE_CATEGORIES,
  requireAuthUser,
  round2,
  toNum,
} from "@/lib/accounting/helpers";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function computeFinancialYearStart(fyStartMonth: number, today: Date): string {
  const safeMonth =
    Number.isFinite(fyStartMonth) && fyStartMonth >= 1 && fyStartMonth <= 12
      ? Math.floor(fyStartMonth)
      : 4;
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth() + 1;
  const fyYear = month >= safeMonth ? year : year - 1;
  return `${fyYear}-${String(safeMonth).padStart(2, "0")}-01`;
}

export async function GET(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const url = new URL(request.url);
  const rawFrom = url.searchParams.get("from")?.trim() || "";
  const rawTo = url.searchParams.get("to")?.trim() || "";

  if (rawFrom && !DATE_REGEX.test(rawFrom)) {
    return badRequest("Invalid 'from' date (expected YYYY-MM-DD)");
  }
  if (rawTo && !DATE_REGEX.test(rawTo)) {
    return badRequest("Invalid 'to' date (expected YYYY-MM-DD)");
  }

  let fyStartMonth = 4;
  if (!rawFrom) {
    const settingsRes = await query<{ financial_year_start_month: number }>(
      `SELECT financial_year_start_month
       FROM accounting_settings
       WHERE user_id = $1 AND deleted_at IS NULL
       LIMIT 1`,
      [userId]
    );
    if (settingsRes.rows[0]?.financial_year_start_month) {
      fyStartMonth = Number(settingsRes.rows[0].financial_year_start_month);
    }
  }

  const today = new Date();
  const from = rawFrom || computeFinancialYearStart(fyStartMonth, today);
  const to = rawTo || today.toISOString().slice(0, 10);

  if (from > to) {
    return badRequest("'from' date cannot be after 'to' date");
  }

  const [salesRes, paymentsRes, expensesRes, outstandingRes] = await Promise.all([
    query<{
      invoice_count: number;
      billed_total: string | number;
      collected_total: string | number;
      cancelled_total: string | number;
      output_tax: string | number;
    }>(
      `SELECT
         COUNT(*) FILTER (WHERE status IN ('sent', 'partially_paid', 'paid'))::int AS invoice_count,
         COALESCE(SUM(total) FILTER (WHERE status IN ('sent', 'partially_paid', 'paid')), 0) AS billed_total,
         COALESCE(SUM(amount_paid) FILTER (WHERE status IN ('sent', 'partially_paid', 'paid')), 0) AS collected_total,
         COALESCE(SUM(total) FILTER (WHERE status = 'cancelled'), 0) AS cancelled_total,
         COALESCE(SUM(tax_total) FILTER (WHERE status IN ('sent', 'partially_paid', 'paid')), 0) AS output_tax
       FROM accounting_invoices
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND issue_date >= $2::date
         AND issue_date <= $3::date`,
      [userId, from, to]
    ),
    query<{
      received_total: string | number;
      paid_total: string | number;
    }>(
      `SELECT
         COALESCE(SUM(amount) FILTER (WHERE direction = 'received'), 0) AS received_total,
         COALESCE(SUM(amount) FILTER (WHERE direction = 'paid'), 0) AS paid_total
       FROM accounting_payments
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND payment_date >= $2::date
         AND payment_date <= $3::date`,
      [userId, from, to]
    ),
    query<{
      category: string;
      cat_total: string | number;
      cat_gst: string | number;
    }>(
      `SELECT
         category,
         COALESCE(SUM(amount), 0) AS cat_total,
         COALESCE(SUM(gst_amount), 0) AS cat_gst
       FROM accounting_expenses
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND expense_date >= $2::date
         AND expense_date <= $3::date
       GROUP BY category`,
      [userId, from, to]
    ),
    query<{
      contact_id: string;
      name: string | null;
      pending_total: string | number;
      invoice_count: number;
    }>(
      `SELECT
         i.contact_id,
         COALESCE(c.name, 'Unknown') AS name,
         COALESCE(SUM(i.total - i.amount_paid), 0) AS pending_total,
         COUNT(*)::int AS invoice_count
       FROM accounting_invoices i
       LEFT JOIN accounting_contacts c ON c.id = i.contact_id
       WHERE i.user_id = $1
         AND i.deleted_at IS NULL
         AND i.status IN ('sent', 'partially_paid')
         AND i.issue_date >= $2::date
         AND i.issue_date <= $3::date
         AND (i.total - i.amount_paid) > 0
       GROUP BY i.contact_id, c.name
       ORDER BY pending_total DESC
       LIMIT 10`,
      [userId, from, to]
    ),
  ]);

  const salesRow = salesRes.rows[0];
  const billedTotal = toNum(salesRow?.billed_total ?? 0);
  const collectedTotal = toNum(salesRow?.collected_total ?? 0);
  const pendingTotal = round2(Math.max(0, billedTotal - collectedTotal));
  const cancelledTotal = toNum(salesRow?.cancelled_total ?? 0);
  const outputTax = toNum(salesRow?.output_tax ?? 0);

  const payRow = paymentsRes.rows[0];
  const receivedTotal = toNum(payRow?.received_total ?? 0);
  const paidTotal = toNum(payRow?.paid_total ?? 0);
  const paymentsNet = round2(receivedTotal - paidTotal);

  const byCategory: Record<(typeof EXPENSE_CATEGORIES)[number], number> = {
    rent: 0,
    salary: 0,
    travel: 0,
    office: 0,
    utilities: 0,
    other: 0,
  };
  let expensesTotal = 0;
  let inputTax = 0;

  for (const row of expensesRes.rows) {
    const catAmt = toNum(row.cat_total);
    const catGst = toNum(row.cat_gst);
    if ((EXPENSE_CATEGORIES as readonly string[]).includes(row.category)) {
      byCategory[row.category as (typeof EXPENSE_CATEGORIES)[number]] = catAmt;
    }
    expensesTotal = round2(expensesTotal + catAmt);
    inputTax = round2(inputTax + catGst);
  }

  const netPayable = round2(outputTax - inputTax);

  return NextResponse.json({
    success: true,
    range: { from, to },
    sales: {
      invoice_count: Number(salesRow?.invoice_count ?? 0),
      billed_total: billedTotal,
      collected_total: collectedTotal,
      pending_total: pendingTotal,
      cancelled_total: cancelledTotal,
    },
    payments: {
      received_total: receivedTotal,
      paid_total: paidTotal,
      net: paymentsNet,
    },
    expenses: {
      total: expensesTotal,
      gst_total: inputTax,
      by_category: byCategory,
    },
    gst: {
      output_tax: outputTax,
      input_tax: inputTax,
      net_payable: netPayable,
    },
    outstanding: outstandingRes.rows.map((r) => ({
      contact_id: r.contact_id,
      name: r.name || "Unknown",
      pending_total: toNum(r.pending_total),
      invoice_count: Number(r.invoice_count),
    })),
  });
}
