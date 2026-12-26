import type { NextResponse } from "next/server";
import { NextResponse as NextRes } from "next/server";
import { z } from "zod";
import {
  resolveBusinessContext,
  type BusinessContext,
} from "@/lib/accounting/business-context";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { ensureDefaultAccounts } from "@/lib/accounting/chart";

export const GSTIN_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const PAYMENT_METHODS = [
  "cash",
  "upi",
  "bank_transfer",
  "card",
  "cheque",
  "other",
] as const;

export const INVOICE_STATUSES = [
  "draft",
  "sent",
  "partially_paid",
  "paid",
  "cancelled",
] as const;

export const BILL_STATUSES = [
  "draft",
  "open",
  "partially_paid",
  "paid",
  "cancelled",
] as const;

export const CREDIT_NOTE_STATUSES = [
  "draft",
  "open",
  "closed",
  "cancelled",
] as const;

export const uuidSchema = z.string().uuid("Invalid ID format");

export const optionalGstinSchema = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v.toUpperCase()))
  .nullable()
  .optional()
  .refine((v) => v === undefined || v === null || GSTIN_REGEX.test(v), {
    message: "Invalid GSTIN format (expected 15-character GST number)",
  });

export const optionalTrimmedString = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export function formatPlainDate(value: unknown): string | null {
  if (value instanceof Date) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof value === "string" && value.trim() !== "") {
    return value.slice(0, 10);
  }
  return null;
}

export type AuthBusinessResult = BusinessContext;

export async function requireAuthUser(
  request?: Request | null
): Promise<AuthBusinessResult | { response: NextResponse }> {
  const ctx = await resolveBusinessContext(request);
  if (!ctx) {
    return {
      response: NextRes.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      ),
    };
  }
  await ensureDefaultAccounts(ctx.businessId);
  return ctx;
}

export function parsePagination(url: URL): {
  page: number;
  limit: number;
  offset: number;
} {
  const rawPage = Number(url.searchParams.get("page") || "1");
  const rawLimit = Number(url.searchParams.get("limit") || "20");
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(100, Math.floor(rawLimit))
      : 20;
  return { page, limit, offset: (page - 1) * limit };
}

export function badRequest(message: string) {
  return NextRes.json({ success: false, error: message }, { status: 400 });
}

export function notFound(entity = "Record") {
  return NextRes.json(
    { success: false, error: `${entity} not found` },
    { status: 404 }
  );
}

function paiseNum(value: unknown): number {
  if (value === null || value === undefined || value === "") return 0;
  return fromPaiseNumber(toPaise(value as string | number));
}

function nullablePaiseNum(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  return fromPaiseNumber(toPaise(value as string | number));
}

export function serializeContact(row: Record<string, unknown>) {
  return {
    ...row,
    opening_balance: paiseNum(row.opening_balance),
  };
}

export function serializeItem(row: Record<string, unknown>) {
  const stockNum = Number(row.stock_qty ?? 0);
  return {
    ...row,
    sale_price: paiseNum(row.sale_price),
    mrp: nullablePaiseNum(row.mrp),
    purchase_price: nullablePaiseNum(row.purchase_price),
    wholesale_price: nullablePaiseNum(row.wholesale_price),
    last_purchase_price: nullablePaiseNum(row.last_purchase_price),
    opening_unit_cost: paiseNum(row.opening_unit_cost ?? 0),
    average_cost: nullablePaiseNum(row.average_cost),
    gst_rate: paiseNum(row.gst_rate),
    stock_qty: Number.isFinite(stockNum) ? stockNum : 0,
    is_loose_item: Boolean(row.is_loose_item ?? false),
    pack_size:
      row.pack_size !== null && row.pack_size !== undefined
        ? Number(row.pack_size)
        : null,
    requires_serial: Boolean(row.requires_serial ?? false),
    warranty_months:
      row.warranty_months !== null && row.warranty_months !== undefined
        ? Number(row.warranty_months)
        : null,
    coverage_sqft_per_unit:
      row.coverage_sqft_per_unit !== null && row.coverage_sqft_per_unit !== undefined
        ? Number(row.coverage_sqft_per_unit)
        : null,
    net_weight_grams:
      row.net_weight_grams !== null && row.net_weight_grams !== undefined
        ? Number(row.net_weight_grams)
        : null,
    making_charge_per_gram:
      row.making_charge_per_gram !== null && row.making_charge_per_gram !== undefined
        ? Number(row.making_charge_per_gram)
        : null,
    is_active: Boolean(row.is_active ?? true),
    image_urls: Array.isArray(row.image_urls)
      ? row.image_urls
      : typeof row.image_url === "string" && row.image_url.trim()
        ? [row.image_url.trim()]
        : [],
  };
}

export function serializeSettings(row: Record<string, unknown>) {
  return {
    ...row,
    invoice_next_number: Number(row.invoice_next_number),
    bill_prefix:
      typeof row.bill_prefix === "string" && row.bill_prefix.trim()
        ? row.bill_prefix.trim()
        : "BILL-",
    bill_next_number: Number(row.bill_next_number ?? 1),
    credit_note_prefix:
      typeof row.credit_note_prefix === "string" && row.credit_note_prefix.trim()
        ? row.credit_note_prefix.trim()
        : "CN-",
    credit_note_next_number: Number(row.credit_note_next_number ?? 1),
    vendor_credit_prefix:
      typeof row.vendor_credit_prefix === "string" && row.vendor_credit_prefix.trim()
        ? row.vendor_credit_prefix.trim()
        : "VC-",
    vendor_credit_next_number: Number(row.vendor_credit_next_number ?? 1),
    estimate_prefix:
      typeof row.estimate_prefix === "string" && row.estimate_prefix.trim()
        ? row.estimate_prefix.trim()
        : "EST-",
    estimate_next_number: Number(row.estimate_next_number ?? 1),
    estimate_validity_days: Number(row.estimate_validity_days ?? 15),
    estimate_default_terms:
      typeof row.estimate_default_terms === "string"
        ? row.estimate_default_terms
        : null,
    financial_year_start_month: Number(row.financial_year_start_month),
    default_payment_terms_days: Number(row.default_payment_terms_days),
    lock_date: formatPlainDate(row.lock_date),
    opening_balance_date: formatPlainDate(row.opening_balance_date),
    business_state:
      typeof row.business_state === "string" && row.business_state.trim()
        ? row.business_state.trim()
        : null,
    timezone:
      typeof row.timezone === "string" && row.timezone.trim()
        ? row.timezone.trim()
        : "Asia/Kolkata",
  };
}

export function serializeInvoice(row: Record<string, unknown>) {
  const totalPaise = toPaise((row.total as string | number) ?? 0);
  const paidPaise = toPaise((row.amount_paid as string | number) ?? 0);
  const creditsAppliedPaise = toPaise((row.credits_applied as string | number) ?? 0);
  const duePaise = Math.max(0, totalPaise - paidPaise - creditsAppliedPaise);
  return {
    ...row,
    issue_date: formatPlainDate(row.issue_date) ?? row.issue_date,
    due_date: formatPlainDate(row.due_date),
    subtotal: paiseNum(row.subtotal),
    discount: paiseNum(row.discount),
    tax_total: paiseNum(row.tax_total),
    total: fromPaiseNumber(totalPaise),
    amount_paid: fromPaiseNumber(paidPaise),
    credits_applied: fromPaiseNumber(creditsAppliedPaise),
    amount_due: fromPaiseNumber(duePaise),
  };
}

export function serializeInvoiceItem(row: Record<string, unknown>) {
  const qty = Number(row.quantity ?? 0);
  return {
    ...row,
    quantity: Number.isFinite(qty) ? qty : 0,
    unit_price: paiseNum(row.unit_price),
    gst_rate: paiseNum(row.gst_rate),
    line_total: paiseNum(row.line_total),
    tax_amount: paiseNum(row.tax_amount),
    taxable_value: paiseNum(row.taxable_value),
    cgst_amount: paiseNum(row.cgst_amount),
    sgst_amount: paiseNum(row.sgst_amount),
    igst_amount: paiseNum(row.igst_amount),
  };
}

export function serializePayment(row: Record<string, unknown>) {
  return {
    ...row,
    payment_date: formatPlainDate(row.payment_date) ?? row.payment_date,
    amount: paiseNum(row.amount),
  };
}

export function serializeExpense(row: Record<string, unknown>) {
  return {
    ...row,
    expense_date: formatPlainDate(row.expense_date) ?? row.expense_date,
    amount: paiseNum(row.amount),
    gst_amount: paiseNum(row.gst_amount),
    cgst_amount: paiseNum(row.cgst_amount),
    sgst_amount: paiseNum(row.sgst_amount),
    igst_amount: paiseNum(row.igst_amount),
  };
}

export function serializeBill(row: Record<string, unknown>) {
  const totalPaise = toPaise((row.total as string | number) ?? 0);
  const paidPaise = toPaise((row.amount_paid as string | number) ?? 0);
  const creditsAppliedPaise = toPaise((row.credits_applied as string | number) ?? 0);
  const duePaise = Math.max(0, totalPaise - paidPaise - creditsAppliedPaise);
  const dueDate = formatPlainDate(row.due_date);
  const status = String(row.status || "draft");
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const overdue =
    Boolean(dueDate) &&
    (status === "open" || status === "partially_paid") &&
    (dueDate as string) < todayIso;

  return {
    ...row,
    bill_date: formatPlainDate(row.bill_date) ?? row.bill_date,
    due_date: dueDate,
    subtotal: paiseNum(row.subtotal),
    discount: paiseNum(row.discount),
    taxable_total: paiseNum(row.taxable_total),
    cgst_total: paiseNum(row.cgst_total),
    sgst_total: paiseNum(row.sgst_total),
    igst_total: paiseNum(row.igst_total),
    tax_total: paiseNum(row.tax_total),
    total: fromPaiseNumber(totalPaise),
    amount_paid: fromPaiseNumber(paidPaise),
    credits_applied: fromPaiseNumber(creditsAppliedPaise),
    amount_due: fromPaiseNumber(duePaise),
    overdue,
  };
}

export function serializeBillItem(row: Record<string, unknown>) {
  const qty = Number(row.quantity ?? 0);
  return {
    ...row,
    quantity: Number.isFinite(qty) ? qty : 0,
    unit_price: paiseNum(row.unit_price),
    gst_rate: paiseNum(row.gst_rate),
    itc_eligible: Boolean(row.itc_eligible ?? true),
    taxable_value: paiseNum(row.taxable_value),
    cgst_amount: paiseNum(row.cgst_amount),
    sgst_amount: paiseNum(row.sgst_amount),
    igst_amount: paiseNum(row.igst_amount),
    line_total: paiseNum(row.line_total),
  };
}

export function serializeCreditNote(row: Record<string, unknown>) {
  const totalPaise = toPaise((row.total as string | number) ?? 0);
  const appliedPaise = toPaise((row.amount_applied as string | number) ?? 0);
  const refundedPaise = toPaise((row.amount_refunded as string | number) ?? 0);
  const balancePaise = Math.max(0, totalPaise - appliedPaise - refundedPaise);

  return {
    ...row,
    credit_note_date: formatPlainDate(row.credit_note_date) ?? row.credit_note_date,
    subtotal: paiseNum(row.subtotal),
    discount: paiseNum(row.discount),
    taxable_total: paiseNum(row.taxable_total),
    cgst_total: paiseNum(row.cgst_total),
    sgst_total: paiseNum(row.sgst_total),
    igst_total: paiseNum(row.igst_total),
    tax_total: paiseNum(row.tax_total),
    total: fromPaiseNumber(totalPaise),
    amount_applied: fromPaiseNumber(appliedPaise),
    amount_refunded: fromPaiseNumber(refundedPaise),
    balance: fromPaiseNumber(balancePaise),
  };
}

export function serializeCreditNoteItem(row: Record<string, unknown>) {
  const qty = Number(row.quantity ?? 0);
  return {
    ...row,
    quantity: Number.isFinite(qty) ? qty : 0,
    unit_price: paiseNum(row.unit_price),
    gst_rate: paiseNum(row.gst_rate),
    return_to_stock: Boolean(row.return_to_stock),
    taxable_value: paiseNum(row.taxable_value),
    cgst_amount: paiseNum(row.cgst_amount),
    sgst_amount: paiseNum(row.sgst_amount),
    igst_amount: paiseNum(row.igst_amount),
    line_total: paiseNum(row.line_total),
  };
}

export function serializeVendorCredit(row: Record<string, unknown>) {
  const totalPaise = toPaise((row.total as string | number) ?? 0);
  const appliedPaise = toPaise((row.amount_applied as string | number) ?? 0);
  const refundedPaise = toPaise((row.amount_refunded as string | number) ?? 0);
  const balancePaise = Math.max(0, totalPaise - appliedPaise - refundedPaise);

  return {
    ...row,
    vendor_credit_date:
      formatPlainDate(row.vendor_credit_date) ?? row.vendor_credit_date,
    subtotal: paiseNum(row.subtotal),
    discount: paiseNum(row.discount),
    taxable_total: paiseNum(row.taxable_total),
    cgst_total: paiseNum(row.cgst_total),
    sgst_total: paiseNum(row.sgst_total),
    igst_total: paiseNum(row.igst_total),
    tax_total: paiseNum(row.tax_total),
    total: fromPaiseNumber(totalPaise),
    amount_applied: fromPaiseNumber(appliedPaise),
    amount_refunded: fromPaiseNumber(refundedPaise),
    balance: fromPaiseNumber(balancePaise),
  };
}

export function serializeVendorCreditItem(row: Record<string, unknown>) {
  const qty = Number(row.quantity ?? 0);
  return {
    ...row,
    quantity: Number.isFinite(qty) ? qty : 0,
    unit_price: paiseNum(row.unit_price),
    gst_rate: paiseNum(row.gst_rate),
    itc_eligible: Boolean(row.itc_eligible ?? true),
    return_to_stock: Boolean(row.return_to_stock),
    taxable_value: paiseNum(row.taxable_value),
    cgst_amount: paiseNum(row.cgst_amount),
    sgst_amount: paiseNum(row.sgst_amount),
    igst_amount: paiseNum(row.igst_amount),
    line_total: paiseNum(row.line_total),
  };
}
