import { NextResponse } from "next/server";
import { notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { getAuditEntry } from "@/lib/accounting/audit";

export async function GET(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;
  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ success: false, error: "Invalid audit entry id" }, { status: 400 });
  }

  const row = await getAuditEntry(userId, id);
  if (!row) return notFound("Audit entry");

  return NextResponse.json({ success: true, row });
}
