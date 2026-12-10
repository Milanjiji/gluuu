/**
 * Centralized aging bucket boundaries.
 * Days overdue = asOfDate - basisDate (due_date or document_date).
 */
export const AGING_BUCKETS = [
  { key: "not_due", label: "Not yet due", minDays: null, maxDays: 0 },
  { key: "1_30", label: "1-30", minDays: 1, maxDays: 30 },
  { key: "31_60", label: "31-60", minDays: 31, maxDays: 60 },
  { key: "61_90", label: "61-90", minDays: 61, maxDays: 90 },
  { key: "over_90", label: "Over 90", minDays: 91, maxDays: null },
] as const;

export type AgingBucketKey = (typeof AGING_BUCKETS)[number]["key"];
export type AgingBasis = "due" | "date";
export type AgingSide = "receivable" | "payable";
