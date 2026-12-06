/**
 * Exact integer-paise money helpers (1 INR = 100 paise).
 * All arithmetic uses integer / BigInt math — never IEEE-754 floating point.
 */

const BI_ZERO = BigInt(0);
const BI_ONE = BigInt(1);
const BI_TWO = BigInt(2);
const BI_TEN = BigInt(10);
const BI_HUNDRED = BigInt(100);

function assertSafePaise(paise: number, label = "paise"): number {
  if (!Number.isInteger(paise) || !Number.isSafeInteger(paise)) {
    throw new Error(`Invalid ${label}: expected safe integer paise, got ${paise}`);
  }
  return paise;
}

/**
 * Parse a decimal string or number into integer paise.
 * Rounds half away from zero at the 3rd decimal digit.
 * Throws on NaN, Infinity, empty/non-numeric strings, or unsafe integer overflow.
 */
export function toPaise(value: number | string): number {
  let raw: string;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`Invalid money value: ${value}`);
    }
    raw = value.toString();
  } else if (typeof value === "string") {
    raw = value.trim();
  } else {
    throw new Error(`Invalid money value type: ${typeof value}`);
  }

  if (!raw) {
    throw new Error("Invalid money value: empty string");
  }

  // Handle scientific notation if a number stringified with e/E
  if (/[eE]/.test(raw)) {
    const matchSci = /^([+-]?)(\d+)(?:\.(\d+))?[eE]([+-]?\d+)$/.exec(raw);
    if (!matchSci) {
      throw new Error(`Invalid money value: "${raw}"`);
    }
    const isNegSci = matchSci[1] === "-";
    const intPart = matchSci[2];
    const fracPart = matchSci[3] || "";
    const exp = parseInt(matchSci[4], 10);
    const digits = intPart + fracPart;
    const decimalPos = intPart.length + exp;

    let normalized: string;
    if (decimalPos <= 0) {
      normalized = "0." + "0".repeat(-decimalPos) + digits;
    } else if (decimalPos >= digits.length) {
      normalized = digits + "0".repeat(decimalPos - digits.length);
    } else {
      normalized = digits.slice(0, decimalPos) + "." + digits.slice(decimalPos);
    }
    return toPaise((isNegSci ? "-" : "") + normalized);
  }

  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(raw);
  if (!match) {
    throw new Error(`Invalid money value: "${raw}"`);
  }

  const isNegative = match[1] === "-";
  const intStr = match[2];
  const fracStr = match[3] || "";

  const paddedFrac = fracStr.padEnd(3, "0");
  const twoDigits = paddedFrac.slice(0, 2);
  const thirdDigit = Number(paddedFrac[2]);

  let mag = BigInt(intStr) * BI_HUNDRED + BigInt(twoDigits);
  // Round half away from zero
  if (thirdDigit >= 5) {
    mag += BI_ONE;
  }

  const signed = isNegative && mag !== BI_ZERO ? -mag : mag;
  const num = Number(signed);
  if (!Number.isSafeInteger(num)) {
    throw new Error(`Money value exceeds safe integer range: "${raw}"`);
  }
  return num;
}

/**
 * Format integer paise as an exact decimal string with 2 decimal places (e.g. 1050 -> "10.50").
 */
export function fromPaise(paise: number): string {
  assertSafePaise(paise);
  const neg = paise < 0;
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  return `${neg ? "-" : ""}${rupees}.${String(rem).padStart(2, "0")}`;
}

/**
 * Convert integer paise to a JS number (e.g. 1050 -> 10.5) for JSON API compatibility.
 */
export function fromPaiseNumber(paise: number): number {
  return Number(fromPaise(paise));
}

/**
 * Sum multiple integer-paise amounts exactly.
 */
export function addPaise(...values: number[]): number {
  return sumPaise(values);
}

/**
 * Sum an array of integer-paise amounts exactly.
 */
export function sumPaise(values: readonly number[]): number {
  let total = BI_ZERO;
  for (const v of values) {
    assertSafePaise(v, "sumPaise item");
    total += BigInt(v);
  }
  const num = Number(total);
  if (!Number.isSafeInteger(num)) {
    throw new Error("sumPaise overflowed safe integer range");
  }
  return num;
}

/**
 * Divide BigInt numerator by positive BigInt denominator using half-up rounding
 * (ties round toward +infinity: e.g. 2.5 -> 3, -2.5 -> -2).
 */
function divHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= BI_ZERO) {
    throw new Error("Denominator must be positive");
  }
  if (numerator >= BI_ZERO) {
    return (numerator + denominator / BI_TWO) / denominator;
  }
  const absNum = -numerator;
  const q = absNum / denominator;
  const r = absNum % denominator;
  // Half-up: only round more negative if strictly > half (ties stay at -q, i.e. toward +inf)
  return r * BI_TWO > denominator ? -(q + BI_ONE) : -q;
}

/**
 * Parse a decimal number/string into a scaled BigInt integer at 10^scale (half-up).
 */
function parseScaledDecimal(value: number | string, scale: number): bigint {
  if (!Number.isInteger(scale) || scale < 0 || scale > 10) {
    throw new Error(`Invalid scale: ${scale}`);
  }
  const raw =
    typeof value === "number"
      ? Number.isFinite(value)
        ? value.toString()
        : ""
      : value.trim();
  if (!raw) {
    throw new Error(`Invalid decimal value: ${value}`);
  }
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(raw);
  if (!match) {
    throw new Error(`Invalid decimal value: "${raw}"`);
  }
  const isNeg = match[1] === "-";
  const intStr = match[2];
  const fracStr = match[3] || "";

  const padded = fracStr.padEnd(scale + 1, "0");
  const kept = padded.slice(0, scale);
  const nextDigit = Number(padded[scale]);

  const factor = BI_TEN ** BigInt(scale);
  let mag = BigInt(intStr) * factor + (kept ? BigInt(kept) : BI_ZERO);

  if (!isNeg && nextDigit >= 5) {
    mag += BI_ONE;
  } else if (isNeg && nextDigit > 5) {
    mag += BI_ONE;
  }

  return isNeg && mag !== BI_ZERO ? -mag : mag;
}

/**
 * Multiply integer paise by a quantity (parsed at `scale` decimal places, default 2)
 * using exact BigInt arithmetic with half-up rounding.
 */
export function mulPaise(paise: number, qty: number | string, scale = 2): number {
  assertSafePaise(paise);
  const scaledQty = parseScaledDecimal(qty, scale);
  const denominator = BI_TEN ** BigInt(scale);
  const result = divHalfUp(BigInt(paise) * scaledQty, denominator);
  const num = Number(result);
  if (!Number.isSafeInteger(num)) {
    throw new Error("mulPaise overflowed safe integer range");
  }
  return num;
}

/**
 * Compute `ratePercent`% of `paise` using exact BigInt arithmetic with half-up rounding.
 * Supports fractional GST rates (e.g. 0, 2.5, 5, 12, 18, 28).
 */
export function percentOfPaise(
  paise: number,
  ratePercent: number | string
): number {
  assertSafePaise(paise);
  const rateScale = 4;
  const scaledRate = parseScaledDecimal(ratePercent, rateScale);
  const denominator = BI_HUNDRED * BI_TEN ** BigInt(rateScale);
  const result = divHalfUp(BigInt(paise) * scaledRate, denominator);
  const num = Number(result);
  if (!Number.isSafeInteger(num)) {
    throw new Error("percentOfPaise overflowed safe integer range");
  }
  return num;
}
