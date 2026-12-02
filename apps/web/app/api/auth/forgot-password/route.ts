import { NextResponse } from "next/server";
import { z } from "zod";
import { getBaseUrl, validateWebEnv } from "@/lib/auth/constants";
import { getClientIp, incrementRateLimit } from "@/lib/auth/rate-limit";
import { createAuthToken } from "@/lib/auth/tokens";
import { query } from "@/lib/db";
import { sendPasswordResetEmail } from "@/lib/mail";

const forgotSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(320),
});

const NEUTRAL_MESSAGE = "If an account exists for that email, we sent a password reset link.";

export async function POST(request: Request) {
  try {
    validateWebEnv();
    const body = await request.json().catch(() => null);
    const parsed = forgotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid email" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const ip = getClientIp(request.headers);

    const [emailLimit, ipLimit] = await Promise.all([
      incrementRateLimit(`forgot:email:${email}`, 3, 3600),
      incrementRateLimit(`forgot:ip:${ip}`, 10, 3600),
    ]);

    if (!emailLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Too many attempts, try again in ${emailLimit.retryAfterMinutes} minutes`,
        },
        { status: 429 }
      );
    }
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Too many attempts, try again in ${ipLimit.retryAfterMinutes} minutes`,
        },
        { status: 429 }
      );
    }

    const res = await query<{ id: string; deleted_at: string | null }>(
      `SELECT id, deleted_at
       FROM auth_users
       WHERE lower(email) = $1
       LIMIT 1`,
      [email]
    );

    const user = res.rows[0];
    if (user && !user.deleted_at) {
      const rawToken = await createAuthToken(user.id, "reset_password", 3600);
      const resetUrl = `${getBaseUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;
      await sendPasswordResetEmail(email, resetUrl);
    }

    return NextResponse.json({ success: true, message: NEUTRAL_MESSAGE });
  } catch (err) {
    console.error("[forgot-password] Error:", err);
    return NextResponse.json(
      { success: false, error: "Unable to process request right now" },
      { status: 500 }
    );
  }
}
