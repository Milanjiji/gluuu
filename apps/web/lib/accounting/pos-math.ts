export const POS_MAX_LINES = 100;
export const POS_MIN_QTY = 0.001;
export const POS_MAX_QTY = 9999;
export const POS_HOLD_MAX_LINES = 50;
export const POS_HOLD_TTL_HOURS = 24;

export type PosPaymentMethod = "cash" | "upi" | "card";

export interface PosTenderInput {
  method: PosPaymentMethod;
  amountPaise: number;
  reference?: string | null;
}

export interface ValidatedPosTenders {
  appliedPayments: Array<{
    method: PosPaymentMethod;
    amountPaise: number;
    reference: string | null;
  }>;
  cashTenderedPaise: number;
  netCashPaise: number;
  changeDuePaise: number;
  totalAppliedPaise: number;
}

export function validatePosTenders(params: {
  tenders: PosTenderInput[];
  invoiceTotalPaise: number;
  allowPayLater: boolean;
}): { ok: true; data: ValidatedPosTenders } | { ok: false; error: string } {
  const { tenders, invoiceTotalPaise, allowPayLater } = params;
  if (!Number.isSafeInteger(invoiceTotalPaise) || invoiceTotalPaise < 0) {
    return { ok: false, error: "Invalid invoice total" };
  }

  let nonCashPaise = 0;
  let cashTenderedPaise = 0;

  for (const t of tenders) {
    if (!Number.isSafeInteger(t.amountPaise) || t.amountPaise <= 0) {
      return { ok: false, error: "Each payment amount must be a positive integer paise" };
    }
    if (t.method === "cash") {
      cashTenderedPaise += t.amountPaise;
    } else {
      nonCashPaise += t.amountPaise;
    }
  }

  if (nonCashPaise > invoiceTotalPaise) {
    return { ok: false, error: "Card and UPI payments cannot exceed the invoice total" };
  }

  const remainingForCash = invoiceTotalPaise - nonCashPaise;
  const netCashPaise = Math.min(cashTenderedPaise, remainingForCash);
  const changeDuePaise = cashTenderedPaise - netCashPaise;
  const totalAppliedPaise = nonCashPaise + netCashPaise;

  if (totalAppliedPaise < invoiceTotalPaise && !allowPayLater) {
    return {
      ok: false,
      error: "Full payment is required for walk-in customers. Select a customer for pay later.",
    };
  }

  // Build applied payments list (non-cash as-is; cash capped to netCashPaise)
  const appliedPayments: ValidatedPosTenders["appliedPayments"] = [];
  let cashRemainingToAllocate = netCashPaise;
  for (const t of tenders) {
    if (t.method !== "cash") {
      appliedPayments.push({
        method: t.method,
        amountPaise: t.amountPaise,
        reference: t.reference?.trim() || null,
      });
    } else if (cashRemainingToAllocate > 0) {
      const alloc = Math.min(t.amountPaise, cashRemainingToAllocate);
      if (alloc > 0) {
        appliedPayments.push({
          method: "cash",
          amountPaise: alloc,
          reference: t.reference?.trim() || null,
        });
        cashRemainingToAllocate -= alloc;
      }
    }
  }

  return {
    ok: true,
    data: {
      appliedPayments,
      cashTenderedPaise,
      netCashPaise,
      changeDuePaise,
      totalAppliedPaise,
    },
  };
}

export function computeExpectedCashPaise(params: {
  openingCashPaise: number;
  cashPaymentsPaise: number;
  cashRefundsPaise?: number;
}): number {
  const { openingCashPaise, cashPaymentsPaise, cashRefundsPaise = 0 } = params;
  return openingCashPaise + cashPaymentsPaise - cashRefundsPaise;
}

export function computeCashDifferencePaise(params: {
  countedCashPaise: number;
  expectedCashPaise: number;
}): number {
  return params.countedCashPaise - params.expectedCashPaise;
}

export function computeEan13CheckDigit(twelveDigits: string): string {
  if (!/^\d{12}$/.test(twelveDigits)) {
    throw new Error("EAN-13 prefix must be exactly 12 digits");
  }
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(twelveDigits[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const mod = sum % 10;
  return String(mod === 0 ? 0 : 10 - mod);
}

export function isValidEan13(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false;
  return computeEan13CheckDigit(code.slice(0, 12)) === code[12];
}

export function generateInternalEan13(prefix3 = "200"): string {
  const cleanPrefix = /^\d{3}$/.test(prefix3) ? prefix3 : "200";
  const rand = new Uint32Array(9);
  globalThis.crypto.getRandomValues(rand);
  let body = "";
  for (let i = 0; i < 9; i += 1) {
    body += String(rand[i] % 10);
  }
  const twelve = `${cleanPrefix}${body}`;
  return `${twelve}${computeEan13CheckDigit(twelve)}`;
}

export function isValidIdempotencyKey(key: unknown): key is string {
  return typeof key === "string" && /^[a-zA-Z0-9._:-]{8,128}$/.test(key);
}
