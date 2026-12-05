import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import {
  badRequest,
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

function extractPlaceOfSupply(billingAddress: string | null): string {
  if (!billingAddress) return "—";
  const parts = billingAddress.trim().split(/\s+/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : "—";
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

  const [invRes, linesRes, cancelledRes] = await Promise.all([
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
      customer_gstin: string | null;
      billing_address: string | null;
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
         c.name AS customer_name,
         c.gstin AS customer_gstin,
         c.billing_address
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
    query<{ cancelled_total: string | number }>(
      `SELECT COALESCE(SUM(total), 0) AS cancelled_total
       FROM accounting_invoices
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND status = 'cancelled'
         AND issue_date >= $2::date
         AND issue_date <= $3::date`,
      [userId, from, to]
    ),
  ]);

  const invoiceMeta = new Map<
    string,
    {
      id: string;
      invoice_number: string;
      status: string;
      issue_date: string;
      customer_name: string;
      is_inter_state: boolean;
      ratio: number;
      taxable_value: number;
    }
  >();

  const b2b: Array<{
    invoice_id: string;
    invoice_number: string;
    issue_date: string;
    customer_name: string;
    customer_gstin: string | null;
    is_inter_state: boolean;
    taxable_value: number;
    tax_amount: number;
    total: number;
    place_of_supply: string;
  }> = [];

  const b2c: typeof b2b = [];

  for (const inv of invRes.rows) {
    const subtotal = toNum(inv.subtotal);
    const discount = toNum(inv.discount);
    const discountAmount =
      inv.discount_type === "percent"
        ? round2(subtotal * (Math.min(discount, 100) / 100))
        : round2(Math.min(discount, subtotal));
    const taxableValue = round2(Math.max(0, subtotal - discountAmount));
    const ratio = subtotal > 0 ? taxableValue / subtotal : 0;

    invoiceMeta.set(inv.id, {
      id: inv.id,
      invoice_number: inv.invoice_number,
      status: inv.status,
      issue_date: inv.issue_date.slice(0, 10),
      customer_name: inv.customer_name || "Unknown",
      is_inter_state: Boolean(inv.is_inter_state),
      ratio,
      taxable_value: taxableValue,
    });

    const entry = {
      invoice_id: inv.id,
      invoice_number: inv.invoice_number,
      issue_date: inv.issue_date.slice(0, 10),
      customer_name: inv.customer_name || "Unknown",
      customer_gstin: inv.customer_gstin || null,
      is_inter_state: Boolean(inv.is_inter_state),
      taxable_value: taxableValue,
      tax_amount: toNum(inv.tax_total),
      total: toNum(inv.total),
      place_of_supply: extractPlaceOfSupply(inv.billing_address),
    };

    if (inv.customer_gstin && inv.customer_gstin.trim() !== "") {
      b2b.push(entry);
    } else {
      b2c.push(entry);
    }
  }

  const rateMap = new Map<
    number,
    {
      gst_rate: number;
      invoiceIds: Set<string>;
      taxable_value: number;
      igst_amount: number;
      cgst_amount: number;
      sgst_amount: number;
      total_tax: number;
      byInvoice: Map<
        string,
        {
          invoice_id: string;
          invoice_number: string;
          issue_date: string;
          customer_name: string;
          status: string;
          taxable_value: number;
          tax_amount: number;
        }
      >;
    }
  >();

  let nilRatedTaxable = 0;

  for (const line of linesRes.rows) {
    const inv = invoiceMeta.get(line.invoice_id);
    if (!inv) continue;

    const rate = toNum(line.gst_rate);
    const lineTaxable = round2(toNum(line.line_total) * inv.ratio);
    const lineTax = round2(toNum(line.tax_amount) * inv.ratio);

    const igst = inv.is_inter_state ? lineTax : 0;
    const cgst = inv.is_inter_state ? 0 : round2(lineTax / 2);
    const sgst = inv.is_inter_state ? 0 : round2(lineTax - cgst);

    if (rate === 0) {
      nilRatedTaxable = round2(nilRatedTaxable + lineTaxable);
    }

    let bucket = rateMap.get(rate);
    if (!bucket) {
      bucket = {
        gst_rate: rate,
        invoiceIds: new Set<string>(),
        taxable_value: 0,
        igst_amount: 0,
        cgst_amount: 0,
        sgst_amount: 0,
        total_tax: 0,
        byInvoice: new Map(),
      };
      rateMap.set(rate, bucket);
    }

    bucket.invoiceIds.add(inv.id);
    bucket.taxable_value = round2(bucket.taxable_value + lineTaxable);
    bucket.igst_amount = round2(bucket.igst_amount + igst);
    bucket.cgst_amount = round2(bucket.cgst_amount + cgst);
    bucket.sgst_amount = round2(bucket.sgst_amount + sgst);
    bucket.total_tax = round2(bucket.total_tax + lineTax);

    const existingInvRow = bucket.byInvoice.get(inv.id);
    if (existingInvRow) {
      existingInvRow.taxable_value = round2(
        existingInvRow.taxable_value + lineTaxable
      );
      existingInvRow.tax_amount = round2(existingInvRow.tax_amount + lineTax);
    } else {
      bucket.byInvoice.set(inv.id, {
        invoice_id: inv.id,
        invoice_number: inv.invoice_number,
        issue_date: inv.issue_date,
        customer_name: inv.customer_name,
        status: inv.status,
        taxable_value: lineTaxable,
        tax_amount: lineTax,
      });
    }
  }

  const sortedRates = Array.from(rateMap.values()).sort(
    (a, b) => b.gst_rate - a.gst_rate
  );

  const summary_by_rate = sortedRates.map((b) => ({
    gst_rate: b.gst_rate,
    invoice_count: b.invoiceIds.size,
    taxable_value: b.taxable_value,
    igst_amount: b.igst_amount,
    cgst_amount: b.cgst_amount,
    sgst_amount: b.sgst_amount,
    total_tax: b.total_tax,
  }));

  const by_rate_invoices: Record<
    string,
    Array<{
      invoice_id: string;
      invoice_number: string;
      issue_date: string;
      customer_name: string;
      status: string;
      taxable_value: number;
      tax_amount: number;
    }>
  > = {};

  for (const b of sortedRates) {
    by_rate_invoices[String(b.gst_rate)] = Array.from(b.byInvoice.values());
  }

  const totals = {
    taxable_value: round2(
      summary_by_rate.reduce((acc, r) => acc + r.taxable_value, 0)
    ),
    igst: round2(summary_by_rate.reduce((acc, r) => acc + r.igst_amount, 0)),
    cgst: round2(summary_by_rate.reduce((acc, r) => acc + r.cgst_amount, 0)),
    sgst: round2(summary_by_rate.reduce((acc, r) => acc + r.sgst_amount, 0)),
    total_tax: round2(
      summary_by_rate.reduce((acc, r) => acc + r.total_tax, 0)
    ),
    invoice_count: invRes.rows.length,
    credit_notes_total: toNum(cancelledRes.rows[0]?.cancelled_total ?? 0),
  };

  return NextResponse.json({
    success: true,
    range: { from, to },
    summary_by_rate,
    by_rate_invoices,
    b2b,
    b2c,
    totals,
    nil_rated: {
      taxable_value: nilRatedTaxable,
    },
  });
}
