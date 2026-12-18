import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext } from "@/lib/accounting/audit";
import {
  ACTIVE_BUSINESS_COOKIE,
  resolveBusinessContext,
} from "@/lib/accounting/business-context";
import { badRequest, uuidSchema } from "@/lib/accounting/helpers";
import { leaveBusiness, TeamError } from "@/lib/accounting/team";

const leaveSchema = z.object({
  businessId: uuidSchema,
});

export async function POST(request: Request) {
  const ctx = await resolveBusinessContext(request);
  if (!ctx) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = leaveSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Valid businessId is required");
  }

  try {
    const audit = await buildAuditContext(request, "web", ctx);
    await leaveBusiness(ctx.actorId, parsed.data.businessId, audit);
    const res = NextResponse.json({ success: true });
    if (ctx.businessId === parsed.data.businessId) {
      res.cookies.delete(ACTIVE_BUSINESS_COOKIE);
    }
    return res;
  } catch (err) {
    if (err instanceof TeamError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error("[team/leave] Error:", err);
    return NextResponse.json({ success: false, error: "Failed to leave business" }, { status: 500 });
  }
}
