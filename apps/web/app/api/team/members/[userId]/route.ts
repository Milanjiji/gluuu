import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext } from "@/lib/accounting/audit";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { changeRole, removeMember, TeamError } from "@/lib/accounting/team";

const patchRoleSchema = z.object({
  role: z.enum(["accountant", "staff", "cashier"]),
});

function handleTeamError(err: unknown) {
  if (err instanceof TeamError) {
    return NextResponse.json({ success: false, error: err.message }, { status: err.status });
  }
  console.error("[team] Route error:", err);
  return NextResponse.json({ success: false, error: "Team operation failed" }, { status: 500 });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { userId } = await context.params;
  if (!uuidSchema.safeParse(userId).success) {
    return badRequest("Invalid userId format");
  }

  const body = await request.json().catch(() => null);
  const parsed = patchRoleSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Role must be accountant, staff, or cashier");
  }

  try {
    const audit = await buildAuditContext(request, "web", authResult);
    const member = await changeRole(authResult.businessId, userId, parsed.data.role, audit);
    return NextResponse.json({ success: true, member });
  } catch (err) {
    return handleTeamError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { userId } = await context.params;
  if (!uuidSchema.safeParse(userId).success) {
    return badRequest("Invalid userId format");
  }

  try {
    const audit = await buildAuditContext(request, "web", authResult);
    await removeMember(authResult.businessId, userId, audit);
    return NextResponse.json({ success: true });
  } catch (err) {
    return handleTeamError(err);
  }
}
