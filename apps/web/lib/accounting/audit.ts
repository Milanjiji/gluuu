/**
 * Audit writer/reader. recordAudit() MUST use the same pg client inside the
 * open transaction; never opens its own transaction. Insert failures propagate.
 * Money in changes/snapshot: strings in rupees with 2 decimals, or integer
 * strings in paise (as stored) — never floats.
 */
import type { PoolClient } from "pg";
import {
  resolveBusinessContext,
  type BusinessContext,
} from "@/lib/accounting/business-context";
import { query, withTransaction } from "@/lib/db";
import { redactForAudit } from "@/lib/accounting/audit-redact";
import {
  capAuditPayload, computeChanges, decodeAuditCursor, encodeAuditCursor,
  maskIp, truncateUserAgent,
} from "@/lib/accounting/audit-math";
import { getClientIp } from "@/lib/auth/rate-limit";

export type AuditSource = "web" | "recurring" | "bank" | "system" | "auth";
export interface AuditContext {
  actorUserId: string | null; actorRole: string | null; actorLabel: string | null;
  requestId: string | null; ip: string | null; userAgent: string | null; source: AuditSource;
}
export const SYSTEM_AUDIT_CONTEXT: AuditContext = {
  actorUserId: null, actorRole: null, actorLabel: null, requestId: null, ip: null, userAgent: null, source: "system",
};
export function recurringAuditContext(recurringProfileId?: string | null): AuditContext {
  return { ...SYSTEM_AUDIT_CONTEXT, source: "recurring", requestId: recurringProfileId ?? null };
}
export async function buildAuditContext(
  request?: Request | null,
  source: AuditSource = "web",
  businessContext?: BusinessContext | null
): Promise<AuditContext> {
  let actorUserId: string | null = null, actorRole: string | null = null, actorLabel: string | null = null;
  try {
    const ctx = businessContext ?? (source === "auth" ? null : await resolveBusinessContext(request));
    if (ctx) {
      actorUserId = ctx.actorId;
      actorRole = ctx.role;
      actorLabel = ctx.actorLabel;
    }
  } catch { /* system */ }
  let ip: string | null = null, userAgent: string | null = null, requestId: string | null = null;
  if (request) {
    try { ip = maskIp(getClientIp(request.headers)); } catch { ip = null; }
    userAgent = truncateUserAgent(request.headers.get("user-agent"));
    requestId = request.headers.get("x-request-id");
  }
  return { actorUserId, actorRole, actorLabel, requestId, ip, userAgent, source };
}

export interface RecordAuditInput {
  userId: string; actor?: AuditContext | null; source?: AuditSource;
  action: string; entityType: string; entityId?: string | null; entityLabel?: string | null;
  summary?: string; before?: Record<string, unknown> | null; after?: Record<string, unknown> | null;
  snapshot?: Record<string, unknown> | null; related?: Record<string, unknown> | null;
  labels?: Record<string, string>; ignore?: string[]; _forceInsertError?: boolean;
}
export interface RecordAuditResult { recorded: boolean; skipped?: boolean; id?: string; seq?: string | number; }

export async function recordAudit(client: PoolClient, input: RecordAuditInput): Promise<RecordAuditResult> {
  if (input._forceInsertError) throw new Error("Injected audit insert failure (test hook)");
  const actor = input.actor ?? null;
  const source: AuditSource = input.source ?? actor?.source ?? "web";
  let changes: unknown = null;
  let summary = input.summary ?? "";
  if ((input.before !== undefined || input.after !== undefined) && !input.action.endsWith(".create") && !input.action.endsWith(".delete")) {
    const computed = computeChanges(input.before ?? null, input.after ?? null, { labels: input.labels, ignore: input.ignore });
    if (computed.isNoop) return { recorded: false, skipped: true };
    changes = capAuditPayload(computed.changes);
    if (!summary) summary = computed.summary;
  }
  let snapshot: unknown = null;
  if (input.snapshot) snapshot = capAuditPayload(redactForAudit(input.snapshot));
  else if (input.action.endsWith(".create") && input.after) snapshot = capAuditPayload(redactForAudit(input.after));
  else if (input.action.endsWith(".delete") && input.before) snapshot = capAuditPayload(redactForAudit(input.before));
  if (!summary) {
    if (input.action.endsWith(".create")) summary = `${input.entityType} created`;
    else if (input.action.endsWith(".delete")) summary = `${input.entityType} deleted`;
    else summary = `${input.entityType} changed`;
  }
  const related = input.related ? (redactForAudit(input.related) as Record<string, unknown>) : null;
  const res = await client.query<{ id: string; seq: string }>(
    `INSERT INTO accounting_audit_log
       (user_id, actor_user_id, actor_role, actor_label, source, action,
        entity_type, entity_id, entity_label, summary, changes, snapshot, related,
        request_id, ip, user_agent)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
     RETURNING id, seq`,
    [input.userId, actor?.actorUserId ?? null, actor?.actorRole ?? null, actor?.actorLabel ?? null,
     source, input.action, input.entityType, input.entityId ?? null, input.entityLabel ?? null,
     summary, changes ? JSON.stringify(changes) : null, snapshot ? JSON.stringify(snapshot) : null,
     related ? JSON.stringify(related) : null, actor?.requestId ?? null, actor?.ip ?? null, actor?.userAgent ?? null]
  );
  return { recorded: true, id: res.rows[0]?.id, seq: res.rows[0]?.seq };
}

/** Rate-limited best-effort blocked-attempt log (own short transaction, after rollback). */
export async function recordBlockedAttempt(userId: string, actor: AuditContext | null, opts: { action?: string; entityType: string; entityId?: string | null; entityLabel?: string | null; reason: string }): Promise<boolean> {
  try {
    return await withTransaction(async (client) => {
      const cnt = await client.query<{ n: string }>(`SELECT COUNT(*)::text AS n FROM accounting_audit_log WHERE user_id=$1 AND action='access.denied_locked_period' AND created_at > now() - interval '1 hour'`, [userId]);
      if (Number(cnt.rows[0]?.n ?? 0) >= 20) return false;
      await recordAudit(client, { userId, actor, source: actor?.source ?? "web", action: opts.action ?? "access.denied_locked_period", entityType: opts.entityType, entityId: opts.entityId ?? null, entityLabel: opts.entityLabel ?? null, summary: opts.reason });
      return true;
    });
  } catch (err) { console.error("[audit] recordBlockedAttempt failed (swallowed):", err); return false; }
}

export interface AuditListParams { from?: string | null; to?: string | null; actorUserId?: string | null; source?: string | null; entityType?: string | null; action?: string | null; entityId?: string | null; q?: string | null; cursor?: string | null; limit?: number; }
export function clampAuditLimit(limit: unknown): number { const n = Number(limit ?? 50); if (!Number.isFinite(n) || n < 1) return 50; return Math.min(100, Math.floor(n)); }

async function fetchAuditRows(userId: string, opts: AuditListParams, forExport: boolean) {
  const limit = forExport ? 50000 : clampAuditLimit(opts.limit);
  const params: unknown[] = [userId];
  const where: string[] = ["user_id = $1"];
  const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replace("?", `$${params.length}`)); };
  if (opts.from) add("created_at >= ?::timestamptz", opts.from);
  if (opts.to) add("created_at < (?::timestamptz + interval '1 day')", opts.to);
  if (opts.actorUserId) add("actor_user_id = ?", opts.actorUserId);
  if (opts.source) add("source = ?", opts.source);
  if (opts.entityType) add("entity_type = ?", opts.entityType);
  if (opts.action) add("action = ?", opts.action);
  if (opts.entityId) add("entity_id = ?", opts.entityId);
  if (opts.q) { params.push(`%${opts.q}%`); const i = `$${params.length}`; where.push(`(entity_label ILIKE ${i} OR summary ILIKE ${i} OR action ILIKE ${i})`); }
  if (!forExport && opts.cursor) { const seq = decodeAuditCursor(opts.cursor); if (seq !== null) add("seq < ?", seq); }
  params.push(limit + (forExport ? 0 : 1));
  const sql = `SELECT * FROM accounting_audit_log WHERE ${where.join(" AND ")} ORDER BY seq DESC LIMIT $${params.length}`;
  const res = await query(sql, params);
  return res.rows;
}

export async function listAudit(userId: string, opts: AuditListParams = {}) {
  const rows = await fetchAuditRows(userId, opts, false) as Array<Record<string, unknown>>;
  const limit = clampAuditLimit(opts.limit);
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  return { rows: page, nextCursor: hasMore && last ? encodeAuditCursor(String(last.seq)) : null, hasMore };
}
export async function listAuditForExport(userId: string, opts: AuditListParams = {}) { return fetchAuditRows(userId, opts, true); }
export async function getAuditEntry(userId: string, id: string) { const r = await query(`SELECT * FROM accounting_audit_log WHERE id=$1 AND user_id=$2 LIMIT 1`, [id, userId]); return r.rows[0] ?? null; }
export async function listEntityHistory(userId: string, entityType: string, entityId: string, opts: { cursor?: string | null; limit?: number } = {}) { return listAudit(userId, { entityType, entityId, cursor: opts.cursor ?? null, limit: opts.limit }); }
export async function getAuditFilters(userId: string) {
  const [a, e, ac] = await Promise.all([
    query(
      `SELECT actor_user_id, MAX(actor_label) AS actor_label, MAX(actor_role) AS actor_role
       FROM (
         SELECT actor_user_id, actor_label, actor_role
         FROM accounting_audit_log
         WHERE user_id = $1 AND actor_user_id IS NOT NULL
         UNION ALL
         SELECT m.member_user_id AS actor_user_id, COALESCE(u.name, u.email) AS actor_label, m.role AS actor_role
         FROM accounting_business_members m
         JOIN auth_users u ON u.id = m.member_user_id AND u.deleted_at IS NULL
         WHERE m.business_id = $1
       ) combined
       GROUP BY actor_user_id
       ORDER BY MAX(actor_label) NULLS LAST`,
      [userId]
    ),
    query(`SELECT DISTINCT entity_type FROM accounting_audit_log WHERE user_id=$1 ORDER BY entity_type`, [userId]),
    query(`SELECT DISTINCT action FROM accounting_audit_log WHERE user_id=$1 ORDER BY action`, [userId]),
  ]);
  return { actors: a.rows, entityTypes: e.rows.map((r) => String((r as { entity_type: string }).entity_type)), actions: ac.rows.map((r) => String((r as { action: string }).action)) };
}
export { encodeAuditCursor, decodeAuditCursor };

/** Convenience: record with AuditContext passthrough (routes build context once). */
export async function recordAuditInTx(client: PoolClient, input: RecordAuditInput): Promise<RecordAuditResult> {
  return recordAudit(client, input);
}

/** Wrap a PeriodLockedError response path: best-effort blocked log, never alters response. */
export async function logBlockedIfLocked(userId: string, actor: AuditContext | null, err: unknown, entityType: string, entityLabel?: string | null): Promise<void> {
  if (err && typeof err === "object" && (err as { name?: string }).name === "PeriodLockedError") {
    await recordBlockedAttempt(userId, actor, { entityType, entityLabel: entityLabel ?? null, reason: `Blocked save in locked period (${entityType})` });
  }
}
