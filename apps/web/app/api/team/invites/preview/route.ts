import { NextResponse } from "next/server";
import { resolveBusinessContext } from "@/lib/accounting/business-context";
import { TeamError } from "@/lib/accounting/team";
import { getInvitePreview } from "@/lib/accounting/team-invites";
import { INVALID_INVITE_MESSAGE } from "@/lib/accounting/team-config";
import { getClientIp } from "@/lib/auth/rate-limit";

export async function GET(request: Request) {
  const ctx = await resolveBusinessContext(request);
  if (!ctx) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const rawToken = url.searchParams.get("token") || "";
  const clientIp = getClientIp(request.headers);

  try {
    const preview = await getInvitePreview(rawToken, ctx.actorId, clientIp);
    return NextResponse.json({ success: true, ...preview });
  } catch (err) {
    if (err instanceof TeamError) {
      return NextResponse.json(
        { success: false, valid: false, error: err.message },
        { status: err.status }
      );
    }
    console.error("[team/invites/preview] Error:", err);
    return NextResponse.json(
      { success: false, valid: false, error: INVALID_INVITE_MESSAGE },
      { status: 404 }
    );
  }
}
