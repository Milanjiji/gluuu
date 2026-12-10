import { z } from "zod";

export type FrequencyUnit = "day" | "week" | "month" | "year";
export type RecurringKind = "invoice" | "expense";
export type RecurringStatus = "active" | "paused" | "completed";

export const invoiceRecurringLineSchema = z.object({
  item_id: z.string().uuid().nullable().optional().default(null),
  description: z.string().trim().min(1, "Item description is required").max(500),
  quantity: z.number().finite().positive("Quantity must be greater than 0"),
  unit_price: z.number().finite().min(0, "Unit price cannot be negative"),
  gst_rate: z.number().finite().min(0).max(100),
  hsn_code: z.string().trim().max(50).nullable().optional().default(null),
});

export const invoiceRecurringPayloadSchema = z.object({
  contact_id: z.string().uuid("Valid customer contact_id is required"),
  lines: z.array(invoiceRecurringLineSchema).min(1, "At least one line item is required"),
  discount: z.number().finite().min(0).optional().default(0),
  discount_type: z.enum(["flat", "percent"]).optional().default("flat"),
  place_of_supply: z.string().trim().max(100).nullable().optional().default(null),
  is_inter_state: z.boolean().optional().default(false),
  terms: z.string().trim().max(2000).nullable().optional().default(null),
  notes: z.string().trim().max(2000).nullable().optional().default(null),
  due_days: z.number().int().min(0).max(365).optional().default(15),
  create_status: z.enum(["draft", "sent"]).optional().default("draft"),
});

export const expenseRecurringPayloadSchema = z.object({
  expense_account_id: z.string().uuid("Valid expense_account_id is required"),
  vendor_id: z.string().uuid().nullable().optional().default(null),
  amount: z.number().finite().positive("Amount before GST must be greater than 0"),
  gst_amount: z.number().finite().min(0, "GST amount cannot be negative").optional().default(0),
  is_inter_state: z.boolean().optional().default(false),
  payment_method: z
    .enum(["cash", "upi", "bank_transfer", "card", "cheque", "other"])
    .optional()
    .default("bank_transfer"),
  bank_account_id: z.string().uuid().nullable().optional().default(null),
  notes: z.string().trim().max(2000).nullable().optional().default(null),
});

export type InvoiceRecurringPayload = z.infer<typeof invoiceRecurringPayloadSchema>;
export type ExpenseRecurringPayload = z.infer<typeof expenseRecurringPayloadSchema>;

export function validateRecurringPayload(
  kind: RecurringKind,
  payload: unknown
):
  | { ok: true; data: InvoiceRecurringPayload | ExpenseRecurringPayload }
  | { ok: false; error: string } {
  if (kind === "invoice") {
    const parsed = invoiceRecurringPayloadSchema.safeParse(payload);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || "Invalid invoice template" };
    }
    return { ok: true, data: parsed.data };
  }
  const parsed = expenseRecurringPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || "Invalid expense template" };
  }
  return { ok: true, data: parsed.data };
}

/**
 * Returns today's YYYY-MM-DD calendar date in the given IANA timezone.
 * Used only by recurring scheduling; other accounting code is unchanged.
 */
export function todayInTimezone(tz: string, now: Date = new Date()): string {
  const safeTz = tz && tz.trim() ? tz.trim() : "Asia/Kolkata";
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to Asia/Kolkata if invalid timezone string
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")!.value;
  const m = parts.find((p) => p.type === "month")!.value;
  const d = parts.find((p) => p.type === "day")!.value;
  return `${y}-${m}-${d}`;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  if (month === 4 || month === 6 || month === 9 || month === 11) return 30;
  return 31;
}

function parseYmd(iso: string): [number, number, number] {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return [y, m, d];
}

function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function addDaysYmd(iso: string, deltaDays: number): string {
  const [y, m, d] = parseYmd(iso);
  // Pure integer Julian-like day arithmetic using UTC epoch days (no DST/local shift)
  const ms = Date.UTC(y, m - 1, d) + deltaDays * 86400000;
  const dt = new Date(ms);
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Computes the n-th occurrence (0-indexed: n=0 is start_date) from the anchor,
 * never from the previous result. Clamps month-end and Feb 29 cleanly.
 */
export function nthOccurrence(
  startDate: string,
  unit: FrequencyUnit,
  interval: number,
  n: number,
  anchorDay?: number | null
): string {
  const [sy, sm, sd] = parseYmd(startDate);
  if (n <= 0) return formatYmd(sy, sm, sd);

  if (unit === "day") {
    return addDaysYmd(formatYmd(sy, sm, sd), n * interval);
  }
  if (unit === "week") {
    return addDaysYmd(formatYmd(sy, sm, sd), n * interval * 7);
  }
  const anchor = anchorDay && anchorDay >= 1 && anchorDay <= 31 ? anchorDay : sd;
  if (unit === "month") {
    const totalMonths = (sy * 12 + (sm - 1)) + n * interval;
    const ty = Math.floor(totalMonths / 12);
    const tm = (totalMonths % 12) + 1;
    const td = Math.min(anchor, daysInMonth(ty, tm));
    return formatYmd(ty, tm, td);
  }
  // unit === "year"
  const ty = sy + n * interval;
  const td = Math.min(anchor, daysInMonth(ty, sm));
  return formatYmd(ty, sm, td);
}

export interface RecurrenceScheduleShape {
  start_date: string;
  frequency_unit: FrequencyUnit;
  frequency_interval: number;
  anchor_day: number | null;
  end_date: string | null;
  max_occurrences: number | null;
  occurrences_created: number;
}

export function nextRunAfter(profile: RecurrenceScheduleShape): string | null {
  const idx = profile.occurrences_created;
  if (profile.max_occurrences !== null && idx >= profile.max_occurrences) {
    return null;
  }
  const candidate = nthOccurrence(
    profile.start_date,
    profile.frequency_unit,
    profile.frequency_interval,
    idx,
    profile.anchor_day
  );
  if (profile.end_date && candidate > profile.end_date) {
    return null;
  }
  return candidate;
}

/**
 * Returns every unprocessed scheduled date <= todayIso,
 * stopped by end_date, max_occurrences, and cap (default 12).
 */
export function listDueDates(
  profile: RecurrenceScheduleShape,
  todayIso: string,
  cap: number = 12
): string[] {
  const out: string[] = [];
  for (let i = 0; i < cap; i += 1) {
    const idx = profile.occurrences_created + i;
    if (profile.max_occurrences !== null && idx >= profile.max_occurrences) {
      break;
    }
    const candidate = nthOccurrence(
      profile.start_date,
      profile.frequency_unit,
      profile.frequency_interval,
      idx,
      profile.anchor_day
    );
    if (profile.end_date && candidate > profile.end_date) {
      break;
    }
    if (candidate > todayIso) {
      break;
    }
    out.push(candidate);
  }
  return out;
}

export function previewNextDates(
  profile: Omit<RecurrenceScheduleShape, "occurrences_created"> & {
    occurrences_created?: number;
  },
  count: number = 12
): string[] {
  const out: string[] = [];
  const baseCount = profile.occurrences_created ?? 0;
  for (let i = 0; i < count; i += 1) {
    const idx = baseCount + i;
    if (profile.max_occurrences !== null && idx >= profile.max_occurrences) {
      break;
    }
    const candidate = nthOccurrence(
      profile.start_date,
      profile.frequency_unit,
      profile.frequency_interval,
      idx,
      profile.anchor_day
    );
    if (profile.end_date && candidate > profile.end_date) {
      break;
    }
    out.push(candidate);
  }
  return out;
}

/**
 * Used when resuming a paused profile without backfill:
 * returns the first occurrence index >= targetDateIso (and its date),
 * or null if end_date / max_occurrences would be exceeded.
 */
export function findFirstOccurrenceOnOrAfter(
  profile: RecurrenceScheduleShape,
  targetDateIso: string
): { nextDate: string | null; nextIndex: number } {
  let idx = profile.occurrences_created;
  // Bound loop safely (up to 5000 iterations covers >100 years even for daily)
  for (let guard = 0; guard < 5000; guard += 1) {
    if (profile.max_occurrences !== null && idx >= profile.max_occurrences) {
      return { nextDate: null, nextIndex: idx };
    }
    const candidate = nthOccurrence(
      profile.start_date,
      profile.frequency_unit,
      profile.frequency_interval,
      idx,
      profile.anchor_day
    );
    if (profile.end_date && candidate > profile.end_date) {
      return { nextDate: null, nextIndex: idx };
    }
    if (candidate >= targetDateIso) {
      return { nextDate: candidate, nextIndex: idx };
    }
    idx += 1;
  }
  return { nextDate: null, nextIndex: idx };
}

export function canTransitionRecurringStatus(
  fromStatus: RecurringStatus,
  toStatus: RecurringStatus
): boolean {
  if (fromStatus === "completed") return false;
  if (fromStatus === toStatus) return false;
  return (
    (fromStatus === "active" && toStatus === "paused") ||
    (fromStatus === "paused" && toStatus === "active")
  );
}

export function computeNextFailureState(consecutiveFailures: number): {
  nextFailures: number;
  nextStatus: "active" | "paused";
} {
  const nextFailures = consecutiveFailures + 1;
  return {
    nextFailures,
    nextStatus: nextFailures >= 3 ? "paused" : "active",
  };
}

export function describeRecurrence(unit: FrequencyUnit, interval: number): string {
  const labels: Record<FrequencyUnit, [string, string]> = {
    day: ["day", "days"],
    week: ["week", "weeks"],
    month: ["month", "months"],
    year: ["year", "years"],
  };
  const [sing, plur] = labels[unit];
  return interval === 1 ? `Every ${sing}` : `Every ${interval} ${plur}`;
}
