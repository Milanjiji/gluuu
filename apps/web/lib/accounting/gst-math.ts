import {
  B2C_LARGE_THRESHOLD_PAISE,
  getDefaultLastCompletedMonth,
  SUPPORTED_GST_RATES,
} from "@/lib/accounting/gst-config";
import { INDIAN_STATES, normalizeStateCode } from "@/lib/accounting/indian-states";
import { fromPaise } from "@/lib/accounting/money";
import { parseValidDate, ReportValidationError } from "@/lib/accounting/reports";
import { getFinancialYearStart } from "@/lib/accounting/statements";

export { getDefaultLastCompletedMonth };

const GSTIN_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GSTIN_PATTERN =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export interface GstinValidationResult {
  valid: boolean;
  normalized: string | null;
  stateCode: string | null;
  reason?: string;
}

/**
 * Computes the 15th checksum character for a 14-character GSTIN prefix
 * using the standard base-36 weighted mod-36 algorithm.
 * Verify against current GST rules.
 */
export function computeGstinChecksum(prefix14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const val = GSTIN_CHARS.indexOf(prefix14[i]);
    if (val < 0) {
      throw new Error(`Invalid character in GSTIN at position ${i}`);
    }
    const factor = i % 2 === 0 ? 1 : 2;
    const prod = val * factor;
    const digit = Math.floor(prod / 36) + (prod % 36);
    sum += digit;
  }
  const rem = sum % 36;
  const checkVal = (36 - rem) % 36;
  return GSTIN_CHARS[checkVal];
}

export function validateGstin(
  raw: string | null | undefined
): GstinValidationResult {
  if (!raw || !raw.trim()) {
    return { valid: false, normalized: null, stateCode: null, reason: "Empty GSTIN" };
  }
  const normalized = raw.trim().toUpperCase();
  if (!GSTIN_PATTERN.test(normalized)) {
    return {
      valid: false,
      normalized,
      stateCode: null,
      reason: "Does not match 15-character GSTIN pattern",
    };
  }
  const stateCode = normalized.slice(0, 2);
  if (!INDIAN_STATES.some((s) => s.code === stateCode)) {
    return {
      valid: false,
      normalized,
      stateCode: null,
      reason: `Invalid GST state code "${stateCode}"`,
    };
  }
  const expectedChecksum = computeGstinChecksum(normalized.slice(0, 14));
  if (normalized[14] !== expectedChecksum) {
    return {
      valid: false,
      normalized,
      stateCode,
      reason: `Invalid GSTIN checksum character (expected ${expectedChecksum}, got ${normalized[14]})`,
    };
  }
  return { valid: true, normalized, stateCode };
}

export function isValidGstin(raw: string | null | undefined): boolean {
  return validateGstin(raw).valid;
}

export function isSupportedGstRate(rate: number): boolean {
  return SUPPORTED_GST_RATES.some((r) => Math.abs(r - rate) < 0.0001);
}

/**
 * B2C Large threshold rule (verify against current GST rules):
 * Unregistered customer + inter-state + invoice total strictly > ₹2,50,000.
 */
export function isB2clEligible(params: {
  isRegistered: boolean;
  isInterState: boolean;
  invoiceTotalPaise: number;
}): boolean {
  return (
    !params.isRegistered &&
    params.isInterState &&
    params.invoiceTotalPaise > B2C_LARGE_THRESHOLD_PAISE
  );
}

/**
 * Validates that `from`..`to` are real calendar dates, `from <= to`,
 * within a single financial year, and at most 12 months long.
 */
export function validateGstPeriod(
  fromInput: string,
  toInput: string,
  fyStartMonth = 4
): { from: string; to: string } {
  const from = parseValidDate(fromInput, "from date");
  const to = parseValidDate(toInput, "to date");
  if (from > to) {
    throw new ReportValidationError("from date cannot be after to date");
  }
  const fyFrom = getFinancialYearStart(from, fyStartMonth);
  const fyTo = getFinancialYearStart(to, fyStartMonth);
  if (fyFrom !== fyTo) {
    throw new ReportValidationError(
      "GST report period must be within a single financial year"
    );
  }
  const [fy, fm, fd] = from.split("-").map(Number);
  const maxEnd = new Date(Date.UTC(fy + 1, fm - 1, fd - 1))
    .toISOString()
    .slice(0, 10);
  if (to > maxEnd) {
    throw new ReportValidationError("GST report period cannot exceed 12 months");
  }
  return { from, to };
}

export function formatReturnPeriodMMYYYY(fromIso: string): string {
  const [y, m] = fromIso.split("-");
  return `${m}${y}`;
}

export function resolvePosState(
  placeOfSupply: string | null | undefined,
  fallbackBusinessState?: string | null
): { code: string | null; name: string | null } {
  const code =
    normalizeStateCode(placeOfSupply) ??
    normalizeStateCode(fallbackBusinessState ?? null);
  if (!code) return { code: null, name: null };
  const found = INDIAN_STATES.find((s) => s.code === code);
  return { code, name: found?.name ?? null };
}

export interface TaxHeadsPaise {
  igst: number;
  cgst: number;
  sgst: number;
}

export interface IndicativeUtilisationResult {
  igstUsedFor: TaxHeadsPaise;
  cgstUsedFor: { igst: number; cgst: number };
  sgstUsedFor: { igst: number; sgst: number };
  paidByItc: TaxHeadsPaise;
  cashPayable: TaxHeadsPaise & { total: number };
  carryForwardItc: TaxHeadsPaise & { total: number };
}

/**
 * Standard GST cross-head ITC utilisation order (verify against current GST rules):
 * 1. IGST credit -> IGST payable, then CGST payable, then SGST payable.
 * 2. CGST credit -> CGST payable, then IGST payable (never SGST).
 * 3. SGST credit -> SGST payable, then IGST payable (never CGST).
 */
export function computeIndicativeUtilisation(params: {
  taxPayable: TaxHeadsPaise;
  itcAvailable: TaxHeadsPaise;
}): IndicativeUtilisationResult {
  let remPayIgst = Math.max(0, Math.trunc(params.taxPayable.igst));
  let remPayCgst = Math.max(0, Math.trunc(params.taxPayable.cgst));
  let remPaySgst = Math.max(0, Math.trunc(params.taxPayable.sgst));

  let remItcIgst = Math.max(0, Math.trunc(params.itcAvailable.igst));
  let remItcCgst = Math.max(0, Math.trunc(params.itcAvailable.cgst));
  let remItcSgst = Math.max(0, Math.trunc(params.itcAvailable.sgst));

  // 1. IGST credit -> IGST, then CGST, then SGST
  const igstOnIgst = Math.min(remItcIgst, remPayIgst);
  remItcIgst -= igstOnIgst;
  remPayIgst -= igstOnIgst;

  const igstOnCgst = Math.min(remItcIgst, remPayCgst);
  remItcIgst -= igstOnCgst;
  remPayCgst -= igstOnCgst;

  const igstOnSgst = Math.min(remItcIgst, remPaySgst);
  remItcIgst -= igstOnSgst;
  remPaySgst -= igstOnSgst;

  // 2. CGST credit -> CGST, then IGST
  const cgstOnCgst = Math.min(remItcCgst, remPayCgst);
  remItcCgst -= cgstOnCgst;
  remPayCgst -= cgstOnCgst;

  const cgstOnIgst = Math.min(remItcCgst, remPayIgst);
  remItcCgst -= cgstOnIgst;
  remPayIgst -= cgstOnIgst;

  // 3. SGST credit -> SGST, then IGST
  const sgstOnSgst = Math.min(remItcSgst, remPaySgst);
  remItcSgst -= sgstOnSgst;
  remPaySgst -= sgstOnSgst;

  const sgstOnIgst = Math.min(remItcSgst, remPayIgst);
  remItcSgst -= sgstOnIgst;
  remPayIgst -= sgstOnIgst;

  return {
    igstUsedFor: { igst: igstOnIgst, cgst: igstOnCgst, sgst: igstOnSgst },
    cgstUsedFor: { igst: cgstOnIgst, cgst: cgstOnCgst },
    sgstUsedFor: { igst: sgstOnIgst, sgst: sgstOnSgst },
    paidByItc: {
      igst: igstOnIgst + cgstOnIgst + sgstOnIgst,
      cgst: igstOnCgst + cgstOnCgst,
      sgst: igstOnSgst + sgstOnSgst,
    },
    cashPayable: {
      igst: remPayIgst,
      cgst: remPayCgst,
      sgst: remPaySgst,
      total: remPayIgst + remPayCgst + remPaySgst,
    },
    carryForwardItc: {
      igst: remItcIgst,
      cgst: remItcCgst,
      sgst: remItcSgst,
      total: remItcIgst + remItcCgst + remItcSgst,
    },
  };
}

export function serializeHeads(h: TaxHeadsPaise) {
  const total = h.igst + h.cgst + h.sgst;
  return {
    igstPaise: h.igst,
    cgstPaise: h.cgst,
    sgstPaise: h.sgst,
    totalPaise: total,
    igst: fromPaise(h.igst),
    cgst: fromPaise(h.cgst),
    sgst: fromPaise(h.sgst),
    total: fromPaise(total),
  };
}
