import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { COMMON_WEAK_PASSWORDS, getBaseUrl, validateWebEnv } from "@/lib/auth/constants";
import { getClientIp, incrementRateLimit } from "@/lib/auth/rate-limit";
import { createAuthToken } from "@/lib/auth/tokens";
import { query, withTransaction } from "@/lib/db";
import { sendExistingAccountNoticeEmail, sendVerificationEmail } from "@/lib/mail";

const signupSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80, "Name must be at most 80 characters"),
  email: z.string().trim().email("Enter a valid email address").max(320),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters")
    .max(72, "Password must be at most 72 characters"),
});

const NEUTRAL_MESSAGE = "If this address can be used, we sent a confirmation email.";

export async function POST(request: Request) {
  try {
    validateWebEnv();
    const ip = getClientIp(request.headers);
    const ipLimit = await incrementRateLimit(`signup:ip:${ip}`, 5, 3600);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Too many attempts, try again in ${ipLimit.retryAfterMinutes} minutes`,
        },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || "Invalid input";
      return NextResponse.json({ success: false, error: firstIssue }, { status: 400 });
    }

    const name = parsed.data.name;
    const email = parsed.data.email.toLowerCase();
    const password = parsed.data.password;

    if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
      return NextResponse.json(
        { success: false, error: "Please choose a stronger password" },
        { status: 400 }
      );
    }

    const existingRes = await query<{ id: string; deleted_at: string | null }>(
      `SELECT id, deleted_at FROM auth_users WHERE lower(email) = $1 LIMIT 1`,
      [email]
    );
    const existing = existingRes.rows[0];

    const baseUrl = getBaseUrl();

    if (existing && !existing.deleted_at) {
      await sendExistingAccountNoticeEmail(email, `${baseUrl}/login`).catch((err) => {
        console.error("[signup] Failed sending existing account notice:", err);
      });
      return NextResponse.json({ success: true, message: NEUTRAL_MESSAGE });
    }

    if (existing && existing.deleted_at) {
      return NextResponse.json({ success: true, message: NEUTRAL_MESSAGE });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const userId = await withTransaction(async (client) => {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO auth_users (email, name, password_hash)
         VALUES ($1, $2, $3)
         ON CONFLICT (email) DO NOTHING
         RETURNING id`,
        [email, name, passwordHash]
      );
      const id = inserted.rows[0]?.id;
      if (id) {
        await client.query(
          `INSERT INTO accounting_business_members (business_id, member_user_id, role, added_by)
           VALUES ($1, $1, 'owner', $1)
           ON CONFLICT (business_id, member_user_id) DO NOTHING`,
          [id]
        );
      }
      return id;
    });
    if (userId) {
      const rawToken = await createAuthToken(userId, "verify_email", 24 * 3600);
      const verifyUrl = `${baseUrl}/auth/verify?token=${encodeURIComponent(rawToken)}`;
      await sendVerificationEmail(email, verifyUrl);
    }

    return NextResponse.json({ success: true, message: NEUTRAL_MESSAGE });
  } catch (err) {
    console.error("[signup] Error:", err);
    return NextResponse.json(
      { success: false, error: "Unable to complete sign up right now" },
      { status: 500 }
    );
  }
}
