import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { MAX_WHATSAPP_ACCOUNTS_PER_USER } from "@/lib/auth/constants";
import { query } from "@/lib/db";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const roleCheck = await requireRole(["owner", "accountant", "staff"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const [userRes, accountsRes] = await Promise.all([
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
      [session.user.id]
    ),
    query<{ count: string | number }>(
      `SELECT COUNT(*)::int AS count FROM accounts WHERE user_id = $1`,
      [session.user.id]
    ),
  ]);

  const user = userRes.rows[0];
  if (!user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    id: user.id,
    email: user.email,
    name: user.name,
    image: user.image,
    emailVerified: Boolean(user.email_verified_at),
    hasPassword: Boolean(user.has_password),
    accountsUsed: Number(accountsRes.rows[0]?.count || 0),
    accountsLimit: MAX_WHATSAPP_ACCOUNTS_PER_USER,
  });
}
