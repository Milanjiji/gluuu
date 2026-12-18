import { NextResponse } from "next/server";
import { requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { clampAuditLimit, listAudit, type AuditListParams } from "@/lib/accounting/audit";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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
  const limitRaw = p.get("limit");
  let limitNum: number | undefined;
  if (limitRaw !== null) {
    limitNum = Number(limitRaw);
    if (!Number.isFinite(limitNum) || limitNum < 1 || limitNum > 100) {
      return { error: "Limit must be between 1 and 100" };
    }
  }
  return {
    from, to, actorUserId, entityId,
    source: p.get("source")?.trim() || null,
    entityType: p.get("entityType")?.trim() || null,
    action: p.get("action")?.trim() || null,
    q: p.get("q")?.trim() || null,
    cursor: p.get("cursor")?.trim() || null,
    limit: clampAuditLimit(limitNum ?? undefined),
  };
}

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;
  // Owner-only: audit history exposes every actor, IP and user agent.
  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const params = parseParams(new URL(request.url));
  if ("error" in params) {
    return NextResponse.json({ success: false, error: params.error }, { status: 400 });
  }

  const { rows, nextCursor, hasMore } = await listAudit(userId, params);
  return NextResponse.json({ success: true, rows, nextCursor, hasMore });
}
