import {
  AGING_BUCKETS,
  type AgingBasis,
  type AgingBucketKey,
} from "@/lib/accounting/aging-config";
import { fromPaise } from "@/lib/accounting/money";
import {
  parseValidDate,
  ReportValidationError,
  todayIsoDate,
} from "@/lib/accounting/reports";

export function validateAgingAsOfDate(asOf?: string | null): string {
  const today = todayIsoDate();
  const raw = asOf?.trim() || today;
  const valid = parseValidDate(raw, "asOf date");
  const [ty, tm, td] = today.split("-").map(Number);
  const tomorrow = new Date(Date.UTC(ty, tm - 1, td + 1))
    .toISOString()
    .slice(0, 10);
  if (valid > tomorrow) {
    throw new ReportValidationError(
      "asOf date cannot be later than tomorrow"
    );
  }
  return valid;
}

export function validateAgingBasis(basis?: string | null): AgingBasis {
  if (!basis || !basis.trim()) return "due";
  const b = basis.trim().toLowerCase();
  if (b === "due" || b === "date") return b;
  throw new ReportValidationError("basis must be 'due' or 'date'");
}

/**
 * Calendar day difference: asOfIso - basisDateIso in whole days.
 * Positive means overdue; <= 0 means not yet due.
 */
export function computeDaysOverdue(
  asOfIso: string,
  basisDateIso: string
): number {
  const [ay, am, ad] = asOfIso.split("-").map(Number);
  const [by, bm, bd] = basisDateIso.split("-").map(Number);
  const asOfMs = Date.UTC(ay, am - 1, ad);
  const basisMs = Date.UTC(by, bm - 1, bd);
  return Math.round((asOfMs - basisMs) / (1000 * 60 * 60 * 24));
}

export function classifyAgingBucket(daysOverdue: number): AgingBucketKey {
  for (const b of AGING_BUCKETS) {
    const minOk = b.minDays === null || daysOverdue >= b.minDays;
    const maxOk = b.maxDays === null || daysOverdue <= b.maxDays;
    if (minOk && maxOk) return b.key;
  }
  return "over_90";
}

export function isOnOrBeforeDate(dateIso: string, asOfIso: string): boolean {
  return dateIso <= asOfIso;
}

export function computeBucketPercentages(
  buckets: Record<AgingBucketKey, number>,
  totalPaise: number
): Record<AgingBucketKey, string> {
  const out = {} as Record<AgingBucketKey, string>;
  if (totalPaise <= 0) {
    for (const b of AGING_BUCKETS) out[b.key] = "0.00";
    return out;
  }
  const denom = BigInt(totalPaise);
  const items = AGING_BUCKETS.map((b, idx) => {
    const val = Math.max(0, Math.trunc(buckets[b.key] ?? 0));
    const scaled = BigInt(val) * BigInt(10000);
    const floorBps = Number(scaled / denom);
    const rem = scaled % denom;
    return { key: b.key, val, idx, floorBps, rem };
  });

  let remainder = 10000 - items.reduce((s, item) => s + item.floorBps, 0);
  const sorted = [...items].sort((a, b) => {
    if (b.rem !== a.rem) return b.rem > a.rem ? 1 : -1;
    if (b.val !== a.val) return b.val - a.val;
    return a.idx - b.idx;
  });

  for (let i = 0; i < sorted.length && remainder > 0; i += 1) {
    sorted[i].floorBps += 1;
    remainder -= 1;
  }

  for (const item of items) {
    out[item.key] = fromPaise(item.floorBps);
  }
  return out;
}
