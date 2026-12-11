/**
 * Pure audit diff/summary helpers. No DB, never floats for money:
 * money values are strings in rupees with 2 decimals, or integer strings in paise.
 */
import { redactForAudit, isRedactedKey, isPhoneLikeKey, maskPhone } from "@/lib/accounting/audit-redact";
import { fromPaise, toPaise } from "@/lib/accounting/money";

export const AUDIT_SIZE_LIMIT = 16 * 1024;
export const DEFAULT_IGNORED_KEYS = new Set([
  "updated_at", "created_at", "deleted_at", "stock_qty", "average_cost",
]);
const MONEY_KEYS = new Set([
  "amount", "total", "subtotal", "discount", "tax_total", "taxable_total",
  "cgst_total", "sgst_total", "igst_total", "tax_amount", "line_total",
  "unit_price", "sale_price", "purchase_price", "opening_balance",
  "amount_applied", "amount_refunded", "amount_paid", "gst_amount",
  "taxable_value", "cgst_amount", "sgst_amount", "igst_amount",
]);
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

export function formatAuditDate(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const s = String(value).slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return String(value);
  return `${String(Number(m[3])).padStart(2, "0")} ${MONTHS[Number(m[2]) - 1] || m[2]} ${m[1]}`;
}

export function formatIndianRupees(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  let paise: number;
  try { paise = toPaise(String(value)); } catch { return String(value); }
  const neg = paise < 0;
  const abs = Math.abs(paise);
  const grouped = Math.floor(abs / 100).toLocaleString("en-IN");
  return `${neg ? "-" : ""}Rs ${grouped}.${String(abs % 100).padStart(2, "0")}`;
}

export function formatAuditValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (isRedactedKey(field)) return "•••";
  if (isPhoneLikeKey(field) && typeof value === "string") return maskPhone(value);
  const f = field.toLowerCase();
  if (f.includes("date") || f.endsWith("_date")) return formatAuditDate(value);
  if (f.endsWith("_paise")) {
    const n = Number(String(value));
    return Number.isInteger(n) ? formatIndianRupees(String(n / 100)) : String(value);
  }
  if (MONEY_KEYS.has(f)) return formatIndianRupees(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return "Changed";
  return String(value);
}

function normaliseMoney(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = typeof v === "number" ? String(v) : String(v).trim();
  if (s === "") return "";
  try { return fromPaise(toPaise(s)); } catch { return s; }
}

function valuesEqual(field: string, a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if ((a == null || a === "") && (b == null || b === "")) return true;
  const f = field.toLowerCase();
  if (MONEY_KEYS.has(f) || f.endsWith("_paise")) return normaliseMoney(a) === normaliseMoney(b);
  if (a instanceof Date || b instanceof Date) return String(a).slice(0, 10) === String(b).slice(0, 10);
  if (typeof a === "number" && typeof b === "number") return String(a) === String(b);
  if (typeof a === "string" && typeof b === "string") return a.trim() === b.trim();
  return JSON.stringify(a) === JSON.stringify(b);
}

export interface LineSnapshot {
  id?: string | null;
  description?: string | null;
  quantity?: unknown;
  rate?: unknown;
  unit_price?: unknown;
  amount?: unknown;
  line_total?: unknown;
  [key: string]: unknown;
}
export interface LinesDiff {
  added: LineSnapshot[];
  removed: Array<{ line: LineSnapshot; index: number }>;
  changed: Array<{ id: string | null; index: number; fields: Record<string, { from: unknown; to: unknown }> }>;
}

export function diffLines(before: LineSnapshot[] | undefined, after: LineSnapshot[] | undefined): LinesDiff {
  const b = before ?? [], a = after ?? [];
  const byIdB = new Map(b.map((l, i) => [l.id ?? `__idx_${i}`, { line: l, index: i }]));
  const byIdA = new Map(a.map((l, i) => [l.id ?? `__idx_${i}`, { line: l, index: i }]));
  const added: LineSnapshot[] = [], removed: LinesDiff["removed"] = [], changed: LinesDiff["changed"] = [];
  for (const [key, av] of byIdA) {
    if (!byIdB.has(key)) { added.push(av.line); continue; }
    const bv = byIdB.get(key)!;
    const fields: Record<string, { from: unknown; to: unknown }> = {};
    for (const k of new Set([...Object.keys(bv.line), ...Object.keys(av.line)])) {
      if (k === "id" || DEFAULT_IGNORED_KEYS.has(k) || isRedactedKey(k)) continue;
      if (!valuesEqual(k, bv.line[k], av.line[k])) fields[k] = { from: bv.line[k] ?? null, to: av.line[k] ?? null };
    }
    if (Object.keys(fields).length) changed.push({ id: av.line.id ?? null, index: av.index, fields });
  }
  for (const [key, bv] of byIdB) if (!byIdA.has(key)) removed.push({ line: bv.line, index: bv.index });
  return { added, removed, changed };
}

function serialiseLine(l: LineSnapshot): Record<string, unknown> {
  const r = redactForAudit(l) as Record<string, unknown>;
  return { id: r.id ?? null, description: r.description ?? null, quantity: r.quantity ?? null, rate: r.rate ?? r.unit_price ?? null, amount: r.amount ?? r.line_total ?? null };
}

export interface ComputeChangesOptions { ignore?: string[]; labels?: Record<string, string>; linesKey?: string; }
export interface ComputeChangesResult { changes: Record<string, unknown> | null; summary: string; isNoop: boolean; }
function labelFor(field: string, labels?: Record<string, string>): string {
  if (labels?.[field]) return labels[field];
  return field.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
export function computeChanges(before: Record<string, unknown> | null | undefined, after: Record<string, unknown> | null | undefined, options: ComputeChangesOptions = {}): ComputeChangesResult {
  const ignore = new Set([...DEFAULT_IGNORED_KEYS, ...(options.ignore ?? [])]);
  const linesKey = options.linesKey ?? "lines";
  const b = (before ?? {}) as Record<string, unknown>;
  const a = (after ?? {}) as Record<string, unknown>;
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  const parts: string[] = [];
  let passwordChanged = false;
  for (const k of Object.keys({ ...b, ...a })) {
    if (k.toLowerCase().includes("password") && b[k] !== a[k]) passwordChanged = true;
  }
  for (const k of new Set([...Object.keys(b), ...Object.keys(a)])) {
    if (ignore.has(k) || k === linesKey || k === "items" || k === "lines") continue;
    if (isRedactedKey(k)) continue;
    if (!valuesEqual(k, b[k], a[k])) {
      changes[k] = { from: redactForAudit(b[k], k) ?? null, to: redactForAudit(a[k], k) ?? null };
      parts.push(`${labelFor(k, options.labels)} changed from ${formatAuditValue(k, b[k])} to ${formatAuditValue(k, a[k])}`);
    }
  }
  const beforeLines = (b[linesKey] ?? b.items ?? b.lines) as LineSnapshot[] | undefined;
  const afterLines = (a[linesKey] ?? a.items ?? a.lines) as LineSnapshot[] | undefined;
  if (Array.isArray(beforeLines) || Array.isArray(afterLines)) {
    const d = diffLines(Array.isArray(beforeLines) ? beforeLines : undefined, Array.isArray(afterLines) ? afterLines : undefined);
    if (d.added.length || d.removed.length || d.changed.length) {
      (changes as Record<string, unknown>).lines = { added: d.added.map(serialiseLine), removed: d.removed.map((r) => serialiseLine(r.line)), changed: d.changed.map((c) => ({ id: c.id, index: c.index + 1, fields: c.fields })) };
      for (const c of d.changed) for (const [fk, fv] of Object.entries(c.fields)) parts.push(`${labelFor(fk, options.labels)} of line ${c.index + 1} changed from ${formatAuditValue(fk, fv.from)} to ${formatAuditValue(fk, fv.to)}`);
      for (const r of d.removed) parts.push(`line ${r.index + 1} removed`);
      const afterArr = Array.isArray(afterLines) ? afterLines : [];
      for (const ad of d.added) { const idx = afterArr.findIndex((x) => x === ad || (x.id && x.id === ad.id)); parts.push(`line ${idx >= 0 ? idx + 1 : "?"} added`); }
    }
  }
  if (passwordChanged) parts.push("Password changed");
  const isNoop = Object.keys(changes).length === 0 && !passwordChanged;
  if (isNoop) return { changes: null, summary: "", isNoop: true };
  let summary = parts.join("; ") || "Record changed";
  summary = summary.charAt(0).toUpperCase() + summary.slice(1);
  return { changes, summary, isNoop: false };
}

export function capAuditPayload(payload: unknown): unknown {
  if (payload === null || payload === undefined) return payload ?? null;
  let text: string;
  try { text = JSON.stringify(payload); } catch { return { truncated: true }; }
  if (Buffer.byteLength(text, "utf8") <= AUDIT_SIZE_LIMIT) return payload;
  if (typeof payload === "object" && payload !== null && !Array.isArray(payload)) {
    const copy: Record<string, unknown> = { ...(payload as Record<string, unknown>), truncated: true };
    const keys = Object.keys(copy).sort((x, y) => String(JSON.stringify(copy[y])).length - String(JSON.stringify(copy[x])).length);
    for (const k of keys) { if (k === "truncated") continue; delete copy[k]; if (Buffer.byteLength(JSON.stringify(copy), "utf8") <= AUDIT_SIZE_LIMIT) break; }
    return copy;
  }
  return { value: text.slice(0, 2000), truncated: true };
}

export function maskIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  const v = ip.trim(); if (!v) return null;
  if (v.includes(".")) { const p = v.split("."); return p.length === 4 && p.every((x) => /^\d+$/.test(x)) ? `${p[0]}.${p[1]}.${p[2]}.0` : null; }
  if (v.includes(":")) {
    const groups = v.split("::"); let hextets: string[];
    if (groups.length === 2) { const l = groups[0] ? groups[0].split(":") : []; const r = groups[1] ? groups[1].split(":") : []; hextets = [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill("0"), ...r]; }
    else hextets = v.split(":");
    const first3 = hextets.slice(0, 3).map((h) => h || "0"); while (first3.length < 3) first3.push("0");
    return `${first3.join(":")}::`;
  }
  return null;
}
export function truncateUserAgent(ua: string | null | undefined): string | null { return ua ? ua.slice(0, 200) : null; }
export function encodeAuditCursor(seq: number | string): string { return Buffer.from(JSON.stringify({ seq: Number(seq) }), "utf8").toString("base64url"); }
export function decodeAuditCursor(cursor: string): number | null { try { const n = Number((JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as { seq?: unknown }).seq); return Number.isFinite(n) && n > 0 ? n : null; } catch { return null; } }
export function csvSafeCell(value: unknown): string { const s = value == null ? "" : String(value); return /^[=+\-@]/.test(s) ? `'${s}` : s; }
export function csvEscape(value: unknown): string { const s = csvSafeCell(value); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
