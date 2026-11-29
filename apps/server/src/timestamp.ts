/**
 * Converts a WhatsApp / Baileys timestamp (number, numeric string, bigint,
 * or protobuf Long { low, high, unsigned } / toNumber()) into Unix epoch milliseconds.
 * Converts seconds (< 100_000_000_000) to milliseconds.
 * Returns null if the input is missing or invalid; never falls back to Date.now().
 */
export function toMillis(rawTs: unknown): number | null {
  if (rawTs === null || rawTs === undefined) return null;

  let num: number;

  if (typeof rawTs === "number") {
    num = rawTs;
  } else if (typeof rawTs === "bigint") {
    num = Number(rawTs);
  } else if (typeof rawTs === "string") {
    const trimmed = rawTs.trim();
    if (!trimmed) return null;
    num = Number(trimmed);
  } else if (typeof rawTs === "object") {
    const obj = rawTs as {
      toNumber?: () => number;
      low?: number;
      high?: number;
      unsigned?: boolean;
      toString?: () => string;
    };

    if (typeof obj.toNumber === "function") {
      num = obj.toNumber();
    } else if (typeof obj.low === "number" && typeof obj.high === "number") {
      const low = obj.low >>> 0;
      const high = obj.high;
      num = obj.unsigned ? (high >>> 0) * 4294967296 + low : high * 4294967296 + low;
    } else if (typeof obj.low === "number") {
      num = obj.low >>> 0;
    } else if (typeof obj.toString === "function" && obj.toString !== Object.prototype.toString) {
      num = Number(obj.toString());
    } else {
      return null;
    }
  } else {
    return null;
  }

  if (!Number.isFinite(num) || num <= 0) return null;
  return num < 100_000_000_000 ? Math.round(num * 1000) : Math.round(num);
}
