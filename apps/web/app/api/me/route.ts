import { NextResponse } from "next/server";
import {
  ACTIVE_BUSINESS_COOKIE,
  resolveBusinessContext,
} from "@/lib/accounting/business-context";
import { listUserBusinesses } from "@/lib/accounting/team";
import { MAX_WHATSAPP_ACCOUNTS_PER_USER } from "@/lib/auth/constants";
import { query } from "@/lib/db";

export async function GET(request: Request) {
  const ctx = await resolveBusinessContext(request);
  if (!ctx) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const [userRes, accountsRes, businesses] = await Promise.all([
    query<{
      id: string;
      email: string;
      name: string | null;
      image: string | null;
      email_verified_at: string | null;
      has_password: boolean;
    }>(
      `SELECT id, email, name, image, email_verified_at, (password_hash IS NOT NULL) AS has_password
       FROM auth_users
       WHERE id = $1 AND deleted_at IS NULL
       LIMIT 1`,
      [ctx.actorId]
    ),
    query<{ count: string | number }>(
      `SELECT COUNT(*)::int AS count FROM accounts WHERE user_id = $1`,
      [ctx.actorId]
    ).catch(() => ({ rows: [{ count: 0 }] })),
    listUserBusinesses(ctx.actorId),
  ]);

  const user = userRes.rows[0];
  if (!user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const res = NextResponse.json({
    id: user.id,
    email: user.email,
    name: user.name,
    image: user.image,
    emailVerified: Boolean(user.email_verified_at),
    hasPassword: Boolean(user.has_password),
    accountsUsed: Number(accountsRes.rows[0]?.count || 0),
    accountsLimit: MAX_WHATSAPP_ACCOUNTS_PER_USER,
    activeBusiness: {
      id: ctx.businessId,
      ownerLabel: ctx.businessOwnerLabel,
      role: ctx.role,
      isOwnBusiness: ctx.businessId === ctx.actorId,
    },
    businesses,
  });

  if (ctx.shouldClearCookie) {
    res.cookies.delete(ACTIVE_BUSINESS_COOKIE);
  }

  return res;
}
