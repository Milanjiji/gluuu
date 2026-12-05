import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import {
  badRequest,
  EXPENSE_CATEGORIES,
  requireAuthUser,
  round2,
  toNum,
} from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const dateParamSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (expected YYYY-MM-DD)");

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

  const roleCheck = await requireRole(["owner", "accountant", "staff"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const rawFrom = url.searchParams.get("from")?.trim() || "";
  const rawTo = url.searchParams.get("to")?.trim() || "";

  if (rawFrom && !dateParamSchema.safeParse(rawFrom).success) {
    return badRequest("Invalid 'from' date (expected YYYY-MM-DD)");
  }
  if (rawTo && !dateParamSchema.safeParse(rawTo).success) {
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

  const [invRes, linesRes, expensesRes] = await Promise.all([
    query<{
      id: string;
      invoice_number: string;
      status: string;
      issue_date: string;
      subtotal: string | number;
      discount: string | number;
      discount_type: "flat" | "percent";
      tax_total: string | number;
      total: string | number;
      is_inter_state: boolean;
      customer_name: string | null;
    }>(
      `SELECT
         i.id,
         i.invoice_number,
         i.status,
         i.issue_date::text AS issue_date,
         i.subtotal,
         i.discount,
         i.discount_type,
         i.tax_total,
         i.total,
         i.is_inter_state,
         c.name AS customer_name
       FROM accounting_invoices i
       LEFT JOIN accounting_contacts c ON c.id = i.contact_id
       WHERE i.user_id = $1
         AND i.deleted_at IS NULL
         AND i.status IN ('sent', 'partially_paid', 'paid')
         AND i.issue_date >= $2::date
         AND i.issue_date <= $3::date
       ORDER BY i.issue_date DESC, i.created_at DESC`,
      [userId, from, to]
    ),
    query<{
      invoice_id: string;
      gst_rate: string | number;
      line_total: string | number;
      tax_amount: string | number;
    }>(
      `SELECT
         ii.invoice_id,
         ii.gst_rate,
         ii.line_total,
         ii.tax_amount
       FROM accounting_invoice_items ii
       INNER JOIN accounting_invoices i ON i.id = ii.invoice_id
       WHERE i.user_id = $1
         AND i.deleted_at IS NULL
         AND ii.deleted_at IS NULL
         AND i.status IN ('sent', 'partially_paid', 'paid')
         AND i.issue_date >= $2::date
         AND i.issue_date <= $3::date`,
      [userId, from, to]
    ),
    query<{
      category: string;
      cat_gst: string | number;
    }>(
      `SELECT
         category,
         COALESCE(SUM(gst_amount), 0) AS cat_gst
       FROM accounting_expenses
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND expense_date >= $2::date
         AND expense_date <= $3::date
       GROUP BY category`,
      [userId, from, to]
    ),
  ]);

  const invoiceRatio = new Map<string, { ratio: number; is_inter_state: boolean }>();
  const outwardInvoices: Array<{
    invoice_id: string;
    invoice_number: string;
    issue_date: string;
    customer_name: string;
    status: string;
    is_inter_state: boolean;
    taxable_value: number;
    tax_amount: number;
    total: number;
  }> = [];

  for (const inv of invRes.rows) {
    const subtotal = toNum(inv.subtotal);
    const discount = toNum(inv.discount);
    const discountAmount =
      inv.discount_type === "percent"
        ? round2(subtotal * (Math.min(discount, 100) / 100))
        : round2(Math.min(discount, subtotal));
    const taxableValue = round2(Math.max(0, subtotal - discountAmount));
    const ratio = subtotal > 0 ? taxableValue / subtotal : 0;

    invoiceRatio.set(inv.id, {
      ratio,
      is_inter_state: Boolean(inv.is_inter_state),
    });

    outwardInvoices.push({
      invoice_id: inv.id,
      invoice_number: inv.invoice_number,
      issue_date: inv.issue_date.slice(0, 10),
      customer_name: inv.customer_name || "Unknown",
      status: inv.status,
      is_inter_state: Boolean(inv.is_inter_state),
      taxable_value: taxableValue,
      tax_amount: toNum(inv.tax_total),
      total: toNum(inv.total),
    });
  }

  let taxableValue = 0;
  let nilExempt = 0;
  let igst = 0;
  let cgst = 0;
  let sgst = 0;

  for (const line of linesRes.rows) {
    const meta = invoiceRatio.get(line.invoice_id);
    if (!meta) continue;

    const rate = toNum(line.gst_rate);
    const lineTaxable = round2(toNum(line.line_total) * meta.ratio);
    const lineTax = round2(toNum(line.tax_amount) * meta.ratio);

    taxableValue = round2(taxableValue + lineTaxable);
    if (rate === 0) {
      nilExempt = round2(nilExempt + lineTaxable);
    }

    if (meta.is_inter_state) {
      igst = round2(igst + lineTax);
    } else {
      const half = round2(lineTax / 2);
      cgst = round2(cgst + half);
      sgst = round2(sgst + round2(lineTax - half));
    }
  }

  const outwardTotalTax = round2(igst + cgst + sgst);
  const outwardTotal = round2(taxableValue + outwardTotalTax);

  const byCategory: Record<(typeof EXPENSE_CATEGORIES)[number], number> = {
    rent: 0,
    salary: 0,
    travel: 0,
    office: 0,
    utilities: 0,
    other: 0,
  };
  let itcTotal = 0;

  for (const row of expensesRes.rows) {
    const gst = toNum(row.cat_gst);
    if ((EXPENSE_CATEGORIES as readonly string[]).includes(row.category)) {
      byCategory[row.category as (typeof EXPENSE_CATEGORIES)[number]] = gst;
    }
    itcTotal = round2(itcTotal + gst);
  }

  const netPayable = round2(outwardTotalTax - itcTotal);

  return NextResponse.json({
    success: true,
    range: { from, to },
    outward: {
      taxable_value: taxableValue,
      zero_rated: 0,
      nil_exempt: nilExempt,
      total: outwardTotal,
      igst,
      cgst,
      sgst,
      total_tax: outwardTotalTax,
      cess: 0,
    },
    outward_invoices: outwardInvoices,
    itc: {
      total: itcTotal,
      by_category: byCategory,
    },
    net_payable: netPayable,
    reverse_charge: {
      taxable: 0,
      tax: 0,
    },
  });
}
