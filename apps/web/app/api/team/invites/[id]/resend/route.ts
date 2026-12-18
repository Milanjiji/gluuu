import { NextResponse } from "next/server";
import { buildAuditContext } from "@/lib/accounting/audit";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { TeamError } from "@/lib/accounting/team";
import { resendInvite } from "@/lib/accounting/team-invites";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return badRequest("Invalid invitation id");
  }

  try {
    const audit = await buildAuditContext(request, "web", authResult);
    const result = await resendInvite(authResult.businessId, audit, id);
    return NextResponse.json({
      success: true,
      invite: result.invite,
      inviteUrl: result.inviteUrl,
      emailSent: result.emailSent,
    });
  } catch (err) {
    if (err instanceof TeamError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error("[team/invites/resend] Error:", err);
    return NextResponse.json({ success: false, error: "Failed to resend invitation" }, { status: 500 });
  }
}
