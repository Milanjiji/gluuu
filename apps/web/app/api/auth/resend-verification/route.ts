import { NextResponse } from "next/server";
import { z } from "zod";
import { getBaseUrl, validateWebEnv } from "@/lib/auth/constants";
import { getClientIp, incrementRateLimit } from "@/lib/auth/rate-limit";
import { createAuthToken } from "@/lib/auth/tokens";
import { query } from "@/lib/db";
import { sendVerificationEmail } from "@/lib/mail";

const resendSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(320),
});

const NEUTRAL_MESSAGE = "If this account needs confirmation, we sent a new link.";

export async function POST(request: Request) {
  try {
    validateWebEnv();
    const body = await request.json().catch(() => null);
    const parsed = resendSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid email" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const ip = getClientIp(request.headers);

    const [emailLimit, ipLimit] = await Promise.all([
      incrementRateLimit(`resend:email:${email}`, 3, 3600),
      incrementRateLimit(`resend:ip:${ip}`, 10, 3600),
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

    const res = await query<{
      id: string;
      email_verified_at: string | null;
      deleted_at: string | null;
    }>(
      `SELECT id, email_verified_at, deleted_at
       FROM auth_users
       WHERE lower(email) = $1
       LIMIT 1`,
      [email]
    );

    const user = res.rows[0];
    if (user && !user.deleted_at && !user.email_verified_at) {
      const rawToken = await createAuthToken(user.id, "verify_email", 24 * 3600);
      const verifyUrl = `${getBaseUrl()}/auth/verify?token=${encodeURIComponent(rawToken)}`;
      await sendVerificationEmail(email, verifyUrl);
    }

    return NextResponse.json({ success: true, message: NEUTRAL_MESSAGE });
  } catch (err) {
    console.error("[resend-verification] Error:", err);
    return NextResponse.json(
      { success: false, error: "Unable to send verification email right now" },
      { status: 500 }
    );
  }
}
