import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext } from "@/lib/accounting/audit";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { TeamError } from "@/lib/accounting/team";
import { createInvite, listInvites } from "@/lib/accounting/team-invites";

const createInviteSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(254),
  role: z.enum(["accountant", "staff", "cashier"]),
  customRoleId: z.string().uuid().optional().nullable(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const invites = await listInvites(authResult.businessId);
  return NextResponse.json({ success: true, invites });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createInviteSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid invitation input");
  }

  try {
    const audit = await buildAuditContext(request, "web", authResult);
    const result = await createInvite(authResult.businessId, audit, parsed.data);
    return NextResponse.json(
      {
        success: true,
        invite: result.invite,
        inviteUrl: result.inviteUrl,
        emailSent: result.emailSent,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof TeamError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error("[team/invites] POST error:", err);
    return NextResponse.json({ success: false, error: "Failed to create invitation" }, { status: 500 });
  }
}
