import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext } from "@/lib/accounting/audit";
import {
  ACTIVE_BUSINESS_COOKIE,
  resolveBusinessContext,
} from "@/lib/accounting/business-context";
import { TeamError } from "@/lib/accounting/team";
import { acceptInvite } from "@/lib/accounting/team-invites";
import { getClientIp } from "@/lib/auth/rate-limit";

const acceptSchema = z.object({
  token: z.string().trim().min(1, "Invitation token is required"),
});

export async function POST(request: Request) {
  const ctx = await resolveBusinessContext(request);
  if (!ctx) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = acceptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Invalid invitation token" },
      { status: 400 }
    );
  }

  const clientIp = getClientIp(request.headers);
  try {
    const audit = await buildAuditContext(request, "web", ctx);
    const result = await acceptInvite(parsed.data.token, ctx.actorId, clientIp, audit);
    const res = NextResponse.json({
      success: true,
      businessId: result.businessId,
      role: result.role,
      businessName: result.businessName,
    });
    res.cookies.set(ACTIVE_BUSINESS_COOKIE, result.businessId, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
    });
    return res;
  } catch (err) {
    if (err instanceof TeamError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error("[team/invites/accept] Error:", err);
    return NextResponse.json({ success: false, error: "Failed to accept invitation" }, { status: 500 });
  }
}
