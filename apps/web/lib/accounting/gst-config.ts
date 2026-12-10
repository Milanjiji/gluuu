/**
 * Centralized GST configuration constants.
 * Verify each value against current Indian GST rules before production filing.
 */

// Verify against current GST rules: inter-state B2C invoices strictly above ₹2,50,000 go to B2CL.
export const B2C_LARGE_THRESHOLD_PAISE = 25_000_000;

// Verify against current GST rules: standard GST slab rates (%) in India.
export const SUPPORTED_GST_RATES: readonly number[] = [
  0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 12, 18, 28,
] as const;

export const GST_REGISTRATION_TYPES = [
  "regular",
  "composition",
  "unregistered",
] as const;

export type GstRegistrationType = (typeof GST_REGISTRATION_TYPES)[number];

export function getDefaultLastCompletedMonth(referenceIso?: string): {
  from: string;
  to: string;
} {
  const ref =
    referenceIso ??
    (() => {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    })();
  const [y, m] = ref.split("-").map(Number);
  const prevYear = m === 1 ? y - 1 : y;
  const prevMonth = m === 1 ? 12 : m - 1;
  const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
  const mm = String(prevMonth).padStart(2, "0");
  return {
    from: `${prevYear}-${mm}-01`,
    to: `${prevYear}-${mm}-${String(lastDay).padStart(2, "0")}`,
  };
}
