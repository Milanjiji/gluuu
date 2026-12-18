import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ACTIVE_BUSINESS_COOKIE,
  resolveBusinessContext,
} from "@/lib/accounting/business-context";
import { badRequest, uuidSchema } from "@/lib/accounting/helpers";
import { query } from "@/lib/db";

const switchSchema = z.object({
  businessId: uuidSchema,
});

export async function POST(request: Request) {
  const ctx = await resolveBusinessContext(request);
  if (!ctx) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = switchSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Valid businessId is required");
  }

  const { businessId } = parsed.data;
  const memRes = await query<{ business_id: string; role: string }>(
    `SELECT m.business_id, m.role
     FROM accounting_business_members m
     JOIN auth_users owner ON owner.id = m.business_id AND owner.deleted_at IS NULL
     WHERE m.member_user_id = $1 AND m.business_id = $2
     LIMIT 1`,
    [ctx.actorId, businessId]
  );

  const mem = memRes.rows[0];
  if (!mem) {
    return NextResponse.json(
      { success: false, error: "Business not found" },
      { status: 404 }
    );
  }

  const res = NextResponse.json({
    success: true,
    businessId: mem.business_id,
    role: mem.role,
  });
  res.cookies.set(ACTIVE_BUSINESS_COOKIE, mem.business_id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}
