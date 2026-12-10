import { fromPaise, fromPaiseNumber, toPaise } from "@/lib/accounting/money";

function roundHalfUpBigInt(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= BigInt(0)) {
    throw new Error("Denominator must be positive");
  }
  if (numerator >= BigInt(0)) {
    return (numerator * BigInt(2) + denominator) / (denominator * BigInt(2));
  }
  return -((-numerator * BigInt(2) + denominator) / (denominator * BigInt(2)));
}

function formatPlainDate(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof value === "string") {
    return value.slice(0, 10);
  }
  return null;
}

export const ESTIMATE_STATUSES = [
  "draft",
  "sent",
  "accepted",
  "declined",
  "invoiced",
] as const;

export type EstimateStatus = (typeof ESTIMATE_STATUSES)[number];

export interface EstimateLineInput {
  item_id: string | null;
  description: string;
  hsn_code: string | null;
  quantity: number;
  unit_price: number;
  gst_rate: number;
}

export interface EstimateToInvoiceSource {
  contact_id: string;
  discount: number;
  discount_type: "flat" | "percent";
  is_inter_state: boolean;
  place_of_supply: string | null;
  notes: string | null;
  terms: string | null;
}

export interface CreateInvoicePayload {
  contact_id: string;
  status: "draft" | "sent";
  issue_date?: string;
  due_date?: string | null;
  discount: number;
  discount_type: "flat" | "percent";
  is_inter_state: boolean;
  place_of_supply: string | null;
  notes: string | null;
  terms: string | null;
  items: EstimateLineInput[];
}

export function getLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

export function addCalendarDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Derived flag: expired if status is draft or sent and valid_until < today.
 * Valid_until equal to today is NOT expired.
 */
export function isEstimateExpired(
  status: string,
  validUntil: string | null | undefined,
  todayIso: string = getLocalTodayIso()
): boolean {
  if (status !== "draft" && status !== "sent") return false;
  if (!validUntil) return false;
  const plain = validUntil.slice(0, 10);
  return plain < todayIso;
}

/**
 * Manual status transitions allowed via PATCH /estimates/[id]/status.
 * 'invoiced' can only be set by the convert action, never by hand.
 */
export function canTransitionEstimateStatus(
  fromStatus: EstimateStatus,
  toStatus: EstimateStatus
): boolean {
  if (fromStatus === "invoiced" || toStatus === "invoiced") return false;
  if (fromStatus === toStatus) return false;
  const allowed: Record<Exclude<EstimateStatus, "invoiced">, EstimateStatus[]> = {
    draft: ["sent"],
    sent: ["accepted", "declined", "draft"],
    accepted: ["declined", "sent"],
    declined: ["draft"],
  };
  return allowed[fromStatus].includes(toStatus);
}

/**
 * Acceptance rate = (accepted + invoiced) / (sent + accepted + declined + invoiced),
 * in basis points with 2 decimals using integer math, or "-" when base is 0.
 */
export function computeEstimateAcceptanceRate(counts: {
  sent: number;
  accepted: number;
  declined: number;
  invoiced: number;
}): string {
  const base = counts.sent + counts.accepted + counts.declined + counts.invoiced;
  if (base <= 0) return "-";
  const num = counts.accepted + counts.invoiced;
  const bps = roundHalfUpBigInt(BigInt(num) * BigInt(10000), BigInt(base));
  return fromPaise(Number(bps));
}

export function mapEstimateToCreateInvoiceInput(
  estimate: EstimateToInvoiceSource,
  items: EstimateLineInput[],
  options: {
    issueDate?: string;
    dueDate?: string | null;
    status?: "draft" | "sent";
  } = {}
): CreateInvoicePayload {
  return {
    contact_id: estimate.contact_id,
    status: options.status ?? "draft",
    issue_date: options.issueDate,
    due_date: options.dueDate ?? null,
    discount: estimate.discount,
    discount_type: estimate.discount_type,
    is_inter_state: estimate.is_inter_state,
    place_of_supply: estimate.place_of_supply,
    notes: estimate.notes,
    terms: estimate.terms,
    items: items.map((line) => ({
      item_id: line.item_id,
      description: line.description,
      hsn_code: line.hsn_code,
      quantity: line.quantity,
      unit_price: line.unit_price,
      gst_rate: line.gst_rate,
    })),
  };
}

function paiseStr(val: unknown): string {
  return fromPaise(toPaise((val as string | number | null | undefined) ?? 0));
}

export function serializeEstimate(
  row: Record<string, unknown>,
  todayIso: string = getLocalTodayIso()
) {
  const estimateDate = formatPlainDate(row.estimate_date) ?? String(row.estimate_date ?? "");
  const validUntil = formatPlainDate(row.valid_until);
  const status = String(row.status || "draft");
  return {
    ...row,
    estimate_date: estimateDate,
    valid_until: validUntil,
    subtotal: paiseStr(row.subtotal),
    discount: paiseStr(row.discount),
    taxable_total: paiseStr(row.taxable_total),
    cgst_total: paiseStr(row.cgst_total),
    sgst_total: paiseStr(row.sgst_total),
    igst_total: paiseStr(row.igst_total),
    tax_total: paiseStr(row.tax_total),
    total: paiseStr(row.total),
    is_inter_state: Boolean(row.is_inter_state),
    is_expired: isEstimateExpired(status, validUntil, todayIso),
  };
}

export function serializeEstimateItem(row: Record<string, unknown>) {
  const qty = Number(row.quantity ?? 0);
  return {
    ...row,
    quantity: Number.isFinite(qty) ? qty : 0,
    unit_price: paiseStr(row.unit_price),
    gst_rate: fromPaiseNumber(toPaise((row.gst_rate as string | number) ?? 0)),
    taxable_value: paiseStr(row.taxable_value),
    cgst_amount: paiseStr(row.cgst_amount),
    sgst_amount: paiseStr(row.sgst_amount),
    igst_amount: paiseStr(row.igst_amount),
    line_total: paiseStr(row.line_total),
  };
}
