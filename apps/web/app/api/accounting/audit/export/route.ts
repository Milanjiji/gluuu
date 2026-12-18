import { NextResponse } from "next/server";
import { requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  buildAuditContext, listAuditForExport, recordAudit, type AuditListParams,
} from "@/lib/accounting/audit";
import { csvEscape } from "@/lib/accounting/audit-math";
import { withTransaction } from "@/lib/db";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HEADERS = [
  "seq", "created_at", "actor", "actor_role", "source", "action",
  "entity_type", "entity_id", "entity_label", "summary", "changes", "snapshot", "related",
] as const;

function parseParams(url: URL): AuditListParams | { error: string } {
  const p = url.searchParams;
  const from = p.get("from")?.trim() || null;
  if (from && !DATE_RE.test(from)) return { error: "Invalid from date" };
  const to = p.get("to")?.trim() || null;
  if (to && !DATE_RE.test(to)) return { error: "Invalid to date" };
  const actorUserId = p.get("actor")?.trim() || null;
  if (actorUserId && !uuidSchema.safeParse(actorUserId).success) return { error: "Invalid actor" };
  const entityId = p.get("entityId")?.trim() || null;
  if (entityId && !uuidSchema.safeParse(entityId).success) return { error: "Invalid entityId" };
  return {
    from, to, actorUserId, entityId,
    source: p.get("source")?.trim() || null,
    entityType: p.get("entityType")?.trim() || null,
    action: p.get("action")?.trim() || null,
    q: p.get("q")?.trim() || null,
  };
}

function jsonCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  return typeof value === "string" ? value : JSON.stringify(value);
}

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;
  // Owner-only, also enforced by the audit write below (360d retention intent).
  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const params = parseParams(new URL(request.url));
  if ("error" in params) {
    return NextResponse.json({ success: false, error: params.error }, { status: 400 });
  }

  const rows = await listAuditForExport(userId, params);
  const lines: string[] = [HEADERS.join(",")];
  for (const r of rows as Array<Record<string, unknown>>) {
    lines.push([
      csvEscape(r.seq), csvEscape(r.created_at), csvEscape(r.actor_label),
      csvEscape(r.actor_role), csvEscape(r.source), csvEscape(r.action),
      csvEscape(r.entity_type), csvEscape(r.entity_id), csvEscape(r.entity_label),
      csvEscape(r.summary), csvEscape(jsonCell(r.changes)),
      csvEscape(jsonCell(r.snapshot)), csvEscape(jsonCell(r.related)),
    ].join(","));
  }
  const csv = lines.join("\n");

  // The export itself is an audited event (best-effort: file still downloads).
  try {
    const auditCtx = await buildAuditContext(request);
    const exported = csv.split("\n").length - 1;
    await withTransaction(async (client) => {
      await recordAudit(client, {
        userId, actor: auditCtx, action: "audit.export", entityType: "audit_log",
        entityLabel: "Audit CSV export",
        summary: `Audit trail exported as CSV (${exported} rows)`,
        related: { rows: exported, ...params },
      });
    });
  } catch (err) {
    console.error("[audit-export] self-audit failed (non-blocking):", err);
  }

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="audit-export-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
