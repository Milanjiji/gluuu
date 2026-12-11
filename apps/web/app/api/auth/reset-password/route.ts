import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { COMMON_WEAK_PASSWORDS, validateWebEnv } from "@/lib/auth/constants";
import { hashToken } from "@/lib/auth/tokens";
import { withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";

const resetSchema = z.object({
  token: z.string().trim().min(1, "Reset token is required"),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters")
    .max(72, "Password must be at most 72 characters"),
});

export async function POST(request: Request) {
  try {
    validateWebEnv();
    const body = await request.json().catch(() => null);
    const parsed = resetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { token, password } = parsed.data;
    if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
      return NextResponse.json(
        { success: false, error: "Please choose a stronger password" },
        { status: 400 }
      );
    }

    const tokenHash = hashToken(token);
    const passwordHash = await bcrypt.hash(password, 12);
    const auditCtx = await buildAuditContext(request, "auth");

    const ok = await withTransaction(async (client) => {
      const tokenRes = await client.query<{
        id: string;
        user_id: string;
        expires_at: string;
        used_at: string | null;
        deleted_at: string | null;
      }>(
        `SELECT t.id, t.user_id, t.expires_at, t.used_at, u.deleted_at
         FROM auth_tokens t
         JOIN auth_users u ON u.id = t.user_id
         WHERE t.token_hash = $1 AND t.type = 'reset_password'
         LIMIT 1
         FOR UPDATE`,
        [tokenHash]
      );

      const row = tokenRes.rows[0];
      if (!row || row.used_at || row.deleted_at) {
        return false;
      }
      if (new Date(row.expires_at).getTime() <= Date.now()) {
        return false;
      }

      await client.query(
        `UPDATE auth_users
         SET password_hash = $2,
             password_changed_at = NOW(),
             email_verified_at = COALESCE(email_verified_at, NOW()),
             updated_at = NOW()
         WHERE id = $1`,
        [row.user_id, passwordHash]
      );

      await client.query(
        `UPDATE auth_tokens
         SET used_at = NOW()
         WHERE user_id = $1 AND type = 'reset_password' AND used_at IS NULL`,
        [row.user_id]
      );

      await recordAudit(client, {
        userId: row.user_id,
        actor: auditCtx,
        source: "auth",
        action: "auth.password_reset",
        entityType: "auth_user",
        entityId: row.user_id,
        entityLabel: "Password reset",
        summary: "Password changed via reset link",
        snapshot: { password_changed: true },
      });

      return true;
    });

    if (!ok) {
      return NextResponse.json(
        { success: false, error: "This reset link is invalid or has expired." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Your password has been updated. You can now sign in.",
    });
  } catch (err) {
    console.error("[reset-password] Error:", err);
    return NextResponse.json(
      { success: false, error: "Unable to reset password right now" },
      { status: 500 }
    );
  }
}
