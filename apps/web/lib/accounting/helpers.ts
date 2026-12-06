import type { NextResponse } from "next/server";
import { NextResponse as NextRes } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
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

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function toNum(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? round2(value) : 0;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? round2(parsed) : 0;
  }
  return 0;
}

export async function requireAuthUser(): Promise<
  { userId: string } | { response: NextResponse }
> {
  const session = await auth();
  if (!session?.user?.id) {
    return {
      response: NextRes.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      ),
    };
  }
  await ensureDefaultAccounts(session.user.id);
  return { userId: session.user.id };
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
    purchase_price: nullablePaiseNum(row.purchase_price),
    gst_rate: paiseNum(row.gst_rate),
    stock_qty: Number.isFinite(stockNum) ? stockNum : 0,
    is_active: Boolean(row.is_active ?? true),
  };
}

export function serializeSettings(row: Record<string, unknown>) {
  return {
    ...row,
    invoice_next_number: Number(row.invoice_next_number),
    financial_year_start_month: Number(row.financial_year_start_month),
    default_payment_terms_days: Number(row.default_payment_terms_days),
    lock_date: formatPlainDate(row.lock_date),
    opening_balance_date: formatPlainDate(row.opening_balance_date),
    business_state:
      typeof row.business_state === "string" && row.business_state.trim()
        ? row.business_state.trim()
        : null,
  };
}

export function serializeInvoice(row: Record<string, unknown>) {
  const totalPaise = toPaise((row.total as string | number) ?? 0);
  const paidPaise = toPaise((row.amount_paid as string | number) ?? 0);
  const duePaise = Math.max(0, totalPaise - paidPaise);
  return {
    ...row,
    issue_date: formatPlainDate(row.issue_date) ?? row.issue_date,
    due_date: formatPlainDate(row.due_date),
    subtotal: paiseNum(row.subtotal),
    discount: paiseNum(row.discount),
    tax_total: paiseNum(row.tax_total),
    total: fromPaiseNumber(totalPaise),
    amount_paid: fromPaiseNumber(paidPaise),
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
