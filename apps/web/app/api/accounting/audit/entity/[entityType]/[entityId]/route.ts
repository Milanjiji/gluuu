import { NextResponse } from "next/server";
import { requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { clampAuditLimit, listEntityHistory } from "@/lib/accounting/audit";

export async function GET(
  request: Request,
  context: { params: Promise<{ entityType: string; entityId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;
  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { entityType, entityId } = await context.params;
  if (!uuidSchema.safeParse(entityId).success) {
    return NextResponse.json({ success: false, error: "Invalid entity id" }, { status: 400 });
  }

  const url = new URL(request.url);
  const limitRaw = url.searchParams.get("limit");
  let limitNum: number | undefined;
  if (limitRaw !== null) {
    limitNum = Number(limitRaw);
    if (!Number.isFinite(limitNum) || limitNum < 1) {
      return NextResponse.json({ success: false, error: "Invalid limit" }, { status: 400 });
    }
  }

  const result = await listEntityHistory(userId, entityType, entityId, {
    cursor: url.searchParams.get("cursor")?.trim() || null,
    limit: clampAuditLimit(limitNum ?? undefined),
  });
  return NextResponse.json({ success: true, ...result });
}
