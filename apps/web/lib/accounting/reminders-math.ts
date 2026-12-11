import { fromPaise } from "@/lib/accounting/money";
import { todayInTimezone } from "@/lib/accounting/recurrence";
import {
  MAX_INVOICES_IN_LIST,
  MAX_MESSAGE_LENGTH,
} from "@/lib/accounting/reminders-config";

const MONTH_ABBR = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/**
 * Formats integer paise in Indian grouping (e.g. 12500050 -> "1,25,000.50").
 */
export function formatIndianNumberPaise(paise: number): string {
  const raw = fromPaise(paise);
  const neg = raw.startsWith("-");
  const unsigned = neg ? raw.slice(1) : raw;
  const [intPart, decPart] = unsigned.split(".");

  if (intPart.length <= 3) {
    return `${neg ? "-" : ""}${intPart}.${decPart}`;
  }

  const lastThree = intPart.slice(-3);
  const rest = intPart.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}${groupedRest},${lastThree}.${decPart}`;
}

/**
 * Formats YYYY-MM-DD as DD MMM YYYY (e.g. "2026-08-05" -> "05 Aug 2026").
 */
export function formatReminderDate(isoDate: string): string {
  const m = isoDate.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  const [, yyyy, mm, dd] = m;
  const monthIdx = Number(mm) - 1;
  const monthName = MONTH_ABBR[monthIdx] || mm;
  return `${dd} ${monthName} ${yyyy}`;
}

export function validatePlaceholders(
  template: string,
  allowed: readonly string[]
): { ok: true } | { ok: false; unknown: string[] } {
  const allowedSet = new Set(allowed);
  const unknown: string[] = [];
  const regex = /\{([a-zA-Z0-9_]+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(template)) !== null) {
    const key = match[1];
    if (!allowedSet.has(key) && !unknown.includes(key)) {
      unknown.push(key);
    }
  }
  if (unknown.length > 0) {
    return { ok: false, unknown };
  }
  return { ok: true };
}

export interface ReminderInvoiceInput {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  duePaise: number;
  daysOverdue: number;
}

export function renderReminderText(params: {
  template: string;
  lineTemplate: string;
  customerName: string;
  businessName: string;
  asOfDate: string;
  invoices: ReminderInvoiceInput[];
}): { text: string; invoiceIds: string[] } {
  const {
    template,
    lineTemplate,
    customerName,
    businessName,
    asOfDate,
    invoices,
  } = params;

  const totalDuePaise = invoices.reduce((s, inv) => s + inv.duePaise, 0);
  const oldestDays = invoices.reduce(
    (max, inv) => (inv.daysOverdue > max ? inv.daysOverdue : max),
    0
  );

  const visibleInvoices = invoices.slice(0, MAX_INVOICES_IN_LIST);
  const remainingCount = Math.max(0, invoices.length - visibleInvoices.length);

  const renderedLines = visibleInvoices.map((inv) =>
    replaceTokens(lineTemplate, {
      invoice_number: inv.invoiceNumber,
      issue_date: formatReminderDate(inv.issueDate),
      due_date: formatReminderDate(inv.dueDate),
      amount_due: formatIndianNumberPaise(inv.duePaise),
      days_overdue: String(inv.daysOverdue),
    })
  );

  if (remainingCount > 0) {
    renderedLines.push(`and ${remainingCount} more`);
  }

  let text = replaceTokens(template, {
    customer: customerName,
    business: businessName,
    total_due: formatIndianNumberPaise(totalDuePaise),
    invoice_list: renderedLines.join("\n"),
    oldest_days: String(oldestDays),
    today: formatReminderDate(asOfDate),
  }).trim();

  if (text.length > MAX_MESSAGE_LENGTH) {
    text = `${text.slice(0, MAX_MESSAGE_LENGTH - 3)}...`;
  }

  return {
    text,
    invoiceIds: invoices.map((i) => i.id),
  };
}

function replaceTokens(
  template: string,
  values: Record<string, string>
): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (full, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? values[key] : full
  );
}

/**
 * Validates and normalizes phone numbers for WhatsApp.
 * Accepts optional leading '+' with digits, spaces, dashes, or parentheses.
 * 10-digit numbers default to India (+91).
 */
export function normalizeWhatsAppNumber(
  raw: string | null | undefined
):
  | { ok: true; digits: string; e164: string; jid: string }
  | { ok: false; error: string } {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return { ok: false, error: "Phone number is missing" };
  }
  if (!/^\+?[\d\s\-()]+$/.test(trimmed)) {
    return {
      ok: false,
      error: "Phone number must contain only digits with an optional leading +",
    };
  }
  let digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10) {
    digits = `91${digits}`;
  }
  if (digits.length < 10 || digits.length > 15) {
    return {
      ok: false,
      error: "Phone number must be between 10 and 15 digits",
    };
  }
  return {
    ok: true,
    digits,
    e164: `+${digits}`,
    jid: `${digits}@s.whatsapp.net`,
  };
}

export function maskPhone(raw: string | null | undefined): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length <= 4) return "*".repeat(digits.length);
  return `${"*".repeat(digits.length - 4)}${digits.slice(-4)}`;
}

export function buildWhatsAppLink(digitsOrPhone: string, text: string): string {
  const norm = normalizeWhatsAppNumber(digitsOrPhone);
  const digits = norm.ok ? norm.digits : digitsOrPhone.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function parseHHMM(hhmm: string): number {
  const parts = hhmm.trim().split(":");
  const h = Number(parts[0] || 0);
  const m = Number(parts[1] || 0);
  return h * 60 + m;
}

/**
 * Checks whether nowTime (HH:MM) is inside [quietStart, quietEnd),
 * supporting ranges that cross midnight (e.g. 21:00 to 08:00).
 */
export function isWithinQuietHours(
  nowTimeHHMM: string,
  quietStartHHMM: string,
  quietEndHHMM: string
): boolean {
  const nowM = parseHHMM(nowTimeHHMM);
  const startM = parseHHMM(quietStartHHMM);
  const endM = parseHHMM(quietEndHHMM);
  if (startM === endM) return false;
  if (startM < endM) {
    return nowM >= startM && nowM < endM;
  }
  // Crosses midnight (e.g. 21:00 -> 08:00)
  return nowM >= startM || nowM < endM;
}

export function currentTimeInTimezoneHHMM(
  tz: string,
  now: Date = new Date()
): string {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const h = parts.find((p) => p.type === "hour")?.value || "00";
    const m = parts.find((p) => p.type === "minute")?.value || "00";
    return `${h === "24" ? "00" : h}:${m}`;
  } catch {
    return `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}`;
  }
}

function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function diffDaysYmd(laterYmd: string, earlierYmd: string): number {
  const [ly, lm, ld] = laterYmd.split("-").map(Number);
  const [ey, em, ed] = earlierYmd.split("-").map(Number);
  return Math.round(
    (Date.UTC(ly, lm - 1, ld) - Date.UTC(ey, em - 1, ed)) / 86400000
  );
}

export function computeCooldownStatus(
  lastSentAtIso: string | null,
  cooldownDays: number,
  todayYmd: string,
  timezone: string
): { inCooldown: boolean; cooldownEndsOn: string | null } {
  if (!lastSentAtIso || cooldownDays <= 0) {
    return { inCooldown: false, cooldownEndsOn: null };
  }
  const sentDateYmd = todayInTimezone(timezone, new Date(lastSentAtIso));
  const daysElapsed = diffDaysYmd(todayYmd, sentDateYmd);
  if (daysElapsed < cooldownDays) {
    return {
      inCooldown: true,
      cooldownEndsOn: addDaysYmd(sentDateYmd, cooldownDays),
    };
  }
  return { inCooldown: false, cooldownEndsOn: null };
}

export function isDisconnectedWhatsAppError(errorMsg: string): boolean {
  const lower = errorMsg.toLowerCase();
  return (
    lower.includes("not linked") ||
    lower.includes("recovering") ||
    lower.includes("disconnected") ||
    lower.includes("not connected") ||
    lower.includes("scan the qr") ||
    lower.includes("connection closed") ||
    lower.includes("status 401") ||
    lower.includes("status 503")
  );
}
