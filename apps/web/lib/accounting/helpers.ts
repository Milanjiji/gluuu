import { NextResponse } from "next/server";
import type { PoolClient } from "pg";
import { z } from "zod";
import { auth } from "@/auth";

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

export const EXPENSE_CATEGORIES = [
  "rent",
  "salary",
  "travel",
  "office",
  "utilities",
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

export function toNullableNum(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? round2(value) : null;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? round2(parsed) : null;
  }
  return null;
}

export async function requireAuthUser(): Promise<
  { userId: string } | { response: NextResponse }
> {
  const session = await auth();
  if (!session?.user?.id) {
    return {
      response: NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      ),
    };
  }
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
  return NextResponse.json({ success: false, error: message }, { status: 400 });
}

export function notFound(entity = "Record") {
  return NextResponse.json(
    { success: false, error: `${entity} not found` },
    { status: 404 }
  );
}

export interface InvoiceLineInput {
  item_id?: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  gst_rate: number;
}

export interface ComputedInvoiceLine extends InvoiceLineInput {
  line_total: number;
  tax_amount: number;
}

export function computeInvoiceTotals(
  items: InvoiceLineInput[],
  discountInput: number,
  discountType: "flat" | "percent"
): {
  items: ComputedInvoiceLine[];
  subtotal: number;
  discount: number;
  tax_total: number;
  total: number;
} {
  const computedItems: ComputedInvoiceLine[] = items.map((item) => {
    const qty = round2(item.quantity);
    const unitPrice = round2(item.unit_price);
    const gstRate = round2(item.gst_rate);
    const lineTotal = round2(qty * unitPrice);
    const taxAmount = round2(lineTotal * (gstRate / 100));
    return {
      item_id: item.item_id ?? null,
      description: item.description,
      quantity: qty,
      unit_price: unitPrice,
      gst_rate: gstRate,
      line_total: lineTotal,
      tax_amount: taxAmount,
    };
  });

  const subtotal = round2(
    computedItems.reduce((acc, item) => acc + item.line_total, 0)
  );

  const safeDiscountInput = Math.max(0, round2(discountInput));
  const discountAmount =
    discountType === "percent"
      ? round2(subtotal * (Math.min(safeDiscountInput, 100) / 100))
      : round2(Math.min(safeDiscountInput, subtotal));

  const taxable = round2(Math.max(0, subtotal - discountAmount));
  const rawTaxSum = computedItems.reduce((acc, item) => acc + item.tax_amount, 0);

  const taxTotal =
    subtotal > 0 && discountAmount > 0
      ? round2(rawTaxSum * (taxable / subtotal))
      : round2(rawTaxSum);

  const total = round2(taxable + taxTotal);

  return {
    items: computedItems,
    subtotal,
    discount: round2(safeDiscountInput),
    tax_total: taxTotal,
    total,
  };
}

export async function recalculateInvoicePaymentState(
  client: PoolClient,
  userId: string,
  invoiceId: string
): Promise<void> {
  const invRes = await client.query<{
    id: string;
    total: string | number;
    status: string;
  }>(
    `SELECT id, total, status
     FROM accounting_invoices
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [invoiceId, userId]
  );

  const inv = invRes.rows[0];
  if (!inv) return;

  const payRes = await client.query<{ total_paid: string | number }>(
    `SELECT COALESCE(SUM(amount), 0) AS total_paid
     FROM accounting_payments
     WHERE invoice_id = $1
       AND user_id = $2
       AND direction = 'received'
       AND deleted_at IS NULL`,
    [invoiceId, userId]
  );

  const amountPaid = toNum(payRes.rows[0]?.total_paid ?? 0);
  const total = toNum(inv.total);

  let nextStatus = inv.status;
  if (inv.status !== "cancelled") {
    if (total > 0 && amountPaid >= total) {
      nextStatus = "paid";
    } else if (amountPaid > 0) {
      nextStatus = "partially_paid";
    } else if (inv.status === "paid" || inv.status === "partially_paid") {
      nextStatus = "sent";
    }
  }

  await client.query(
    `UPDATE accounting_invoices
     SET amount_paid = $1, status = $2, updated_at = NOW()
     WHERE id = $3 AND user_id = $4`,
    [amountPaid, nextStatus, invoiceId, userId]
  );
}

export function serializeContact(row: Record<string, unknown>) {
  return {
    ...row,
    opening_balance: toNum(row.opening_balance),
  };
}

export function serializeItem(row: Record<string, unknown>) {
  return {
    ...row,
    sale_price: toNum(row.sale_price),
    purchase_price: toNullableNum(row.purchase_price),
    gst_rate: toNum(row.gst_rate),
    stock_qty: toNum(row.stock_qty),
  };
}

export function serializeSettings(row: Record<string, unknown>) {
  return {
    ...row,
    invoice_next_number: Number(row.invoice_next_number),
    financial_year_start_month: Number(row.financial_year_start_month),
    default_payment_terms_days: Number(row.default_payment_terms_days),
  };
}

export function serializeInvoice(row: Record<string, unknown>) {
  return {
    ...row,
    subtotal: toNum(row.subtotal),
    discount: toNum(row.discount),
    tax_total: toNum(row.tax_total),
    total: toNum(row.total),
    amount_paid: toNum(row.amount_paid),
  };
}

export function serializeInvoiceItem(row: Record<string, unknown>) {
  return {
    ...row,
    quantity: toNum(row.quantity),
    unit_price: toNum(row.unit_price),
    gst_rate: toNum(row.gst_rate),
    line_total: toNum(row.line_total),
    tax_amount: toNum(row.tax_amount),
  };
}

export function serializePayment(row: Record<string, unknown>) {
  return {
    ...row,
    amount: toNum(row.amount),
  };
}

export function serializeExpense(row: Record<string, unknown>) {
  return {
    ...row,
    amount: toNum(row.amount),
    gst_amount: toNum(row.gst_amount),
  };
}
