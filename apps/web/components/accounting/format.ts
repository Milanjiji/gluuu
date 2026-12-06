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

export function localTodayIso(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isInvoiceOverdue(
  status: string,
  dueDate: string | null | undefined
): boolean {
  if (status !== "sent" && status !== "partially_paid") return false;
  if (!dueDate) return false;
  const due = dueDate.slice(0, 10);
  const today = localTodayIso();
  return due < today;
}

export function formatIsoDate(value: string | null | undefined): string {
  if (!value) return "—";
  return value.slice(0, 10);
}
