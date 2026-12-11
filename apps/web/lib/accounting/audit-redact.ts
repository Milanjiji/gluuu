/**
 * Redaction for audit log payloads.
 * Money values are never floats here: they stay as strings in rupees with
 * 2 decimals, or integer strings in paise, exactly as stored in DB rows.
 */

const REDACT_EXACT = new Set([
  "password",
  "password_hash",
  "passwordhash",
  "token",
  "secret",
  "key",
  "api_key",
  "apikey",
  "signature",
  "authorization",
  "cookie",
  "credentials",
  "encryption_key",
  "encryptionkey",
  "private_key",
  "privatekey",
  "access_token",
  "refresh_token",
  "token_hash",
  "tokenhash",
  "wa_auth_keys",
  "whatsapp_key",
  "whatsapp_keys",
]);

const REDACT_SUBSTRINGS = ["secret", "token", "password"];

export function isRedactedKey(key: string): boolean {
  const k = key.trim().toLowerCase();
  if (REDACT_EXACT.has(k)) return true;
  const compact = k.replace(/[^a-z0-9]/g, "");
  if (REDACT_EXACT.has(compact)) return true;
  // *_key / api*key style keys
  if (k === "key" || k.endsWith("_key") || k.endsWith("keyid") === false && compact.endsWith("apikey")) return true;
  if (compact.includes("apikey") || compact.includes("encryptionkey") || compact.includes("privatekey")) return true;
  return REDACT_SUBSTRINGS.some((s) => k.includes(s) || compact.includes(s));
}

export function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length <= 4) return digits ? "••••" : value;
  const last4 = digits.slice(-4);
  // Keep formatting simple: mask all but last 4 digits.
  return "•".repeat(Math.max(0, digits.length - 4)) + last4;
}

export function isPhoneLikeKey(key: string): boolean {
  const k = key.trim().toLowerCase();
  return (
    k === "phone" ||
    k === "business_phone" ||
    k === "whatsapp_number" ||
    k === "whatsapp" ||
    k.endsWith("_phone") ||
    k.includes("whatsapp") && (k.includes("phone") || k.includes("number") || k === "whatsapp")
  );
}

type UnknownRecord = Record<string, unknown>;

/**
 * Deep-redact a value for audit storage:
 * - redacted keys removed entirely
 * - phone-like string values masked to last 4 digits
 * - reminder message text removed (store reminder log id instead)
 * - Date objects -> ISO date string (YYYY-MM-DD slice for plain dates handled by caller format)
 */
export function redactForAudit(value: unknown, keyHint?: string): unknown {
  if (keyHint) {
    const lk = keyHint.trim().toLowerCase();
    if (lk === "message" || lk === "reminder_message" || lk === "message_text" || lk === "text") {
      // Only drop when parent context is a reminder payload; generic "text" fields
      // in other snapshots are kept. Caller passes keyHint "reminder:message" to force.
      if (lk !== "text") return undefined;
    }
    if (keyHint === "reminder:message") return undefined;
  }
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    return value.map((v) => redactForAudit(v));
  }
  if (typeof value === "object") {
    const out: UnknownRecord = {};
    for (const [k, v] of Object.entries(value as UnknownRecord)) {
      if (isRedactedKey(k)) continue;
      const lk = k.trim().toLowerCase();
      if (lk === "reminder_message" || lk === "message_text") continue;
      if (isPhoneLikeKey(k) && typeof v === "string" && v.trim() !== "") {
        out[k] = maskPhone(v);
        continue;
      }
      if (v === undefined) continue;
      const redacted = redactForAudit(v, k);
      if (redacted !== undefined) out[k] = redacted;
    }
    return out;
  }
  if (keyHint && typeof value === "string" && value.trim() !== "" && isPhoneLikeKey(keyHint)) {
    return maskPhone(value);
  }
  return value;
}

/** Redact a flat snapshot/metadata object; reminder message text is dropped. */
export function redactSnapshot<T extends Record<string, unknown>>(obj: T | null | undefined): Record<string, unknown> | null {
  if (!obj) return null;
  const r = redactForAudit(obj);
  return (r as Record<string, unknown>) ?? null;
}
