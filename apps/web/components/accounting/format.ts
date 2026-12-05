export const GSTIN_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]$/;

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "₹0.00";
  }
  return inrFormatter.format(value);
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface ClientInvoiceLineInput {
  quantity: number;
  unit_price: number;
  gst_rate: number;
}

export function computeClientInvoiceTotals(
  items: ClientInvoiceLineInput[],
  discountInput: number,
  discountType: "flat" | "percent"
) {
  const computedLines = items.map((item) => {
    const qty = round2(Math.max(0, Number.isFinite(item.quantity) ? item.quantity : 0));
    const unitPrice = round2(Math.max(0, Number.isFinite(item.unit_price) ? item.unit_price : 0));
    const gstRate = round2(Math.max(0, Number.isFinite(item.gst_rate) ? item.gst_rate : 0));
    const line_total = round2(qty * unitPrice);
    const tax_amount = round2(line_total * (gstRate / 100));
    return { line_total, tax_amount };
  });

  const subtotal = round2(
    computedLines.reduce((acc, l) => acc + l.line_total, 0)
  );
  const safeDiscount = Math.max(
    0,
    round2(Number.isFinite(discountInput) ? discountInput : 0)
  );
  const discountAmount =
    discountType === "percent"
      ? round2(subtotal * (Math.min(safeDiscount, 100) / 100))
      : round2(Math.min(safeDiscount, subtotal));
  const taxable = round2(Math.max(0, subtotal - discountAmount));
  const rawTaxSum = computedLines.reduce((acc, l) => acc + l.tax_amount, 0);
  const tax_total =
    subtotal > 0 && discountAmount > 0
      ? round2(rawTaxSum * (taxable / subtotal))
      : round2(rawTaxSum);
  const total = round2(taxable + tax_total);

  return {
    lines: computedLines,
    subtotal,
    discountAmount,
    taxable,
    tax_total,
    total,
  };
}

export function isInvoiceOverdue(
  status: string,
  dueDate: string | null | undefined
): boolean {
  if (status !== "sent" && status !== "partially_paid") return false;
  if (!dueDate) return false;
  const due = dueDate.slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  return due < today;
}

export function formatIsoDate(value: string | null | undefined): string {
  if (!value) return "—";
  return value.slice(0, 10);
}
