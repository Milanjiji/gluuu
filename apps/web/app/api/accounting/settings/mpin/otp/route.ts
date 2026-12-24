import crypto from "crypto";
import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { hashOtp, sendMpinOtpEmail } from "@/lib/accounting/mpin";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { businessId: userId, actorId } = authResult;

  // Rate limit: max 5 OTP requests in 15 minutes
  const recentRes = await query<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt
     FROM accounting_mpin_otps
     WHERE user_id = $1 AND created_at > now() - interval '15 minutes'`,
    [userId]
  );
  if ((recentRes.rows[0]?.cnt ?? 0) >= 5) {
    return NextResponse.json(
      { success: false, error: "Too many OTP requests. Please wait 15 minutes and try again." },
      { status: 429 }
    );
  }

  const userRes = await query<{ email: string }>(
    `SELECT email FROM auth_users WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
    [actorId]
  );
  const email = userRes.rows[0]?.email;
  if (!email) {
    return NextResponse.json({ success: false, error: "Owner email not found" }, { status: 400 });
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashOtp(otp);

  await query(
    `INSERT INTO accounting_mpin_otps (user_id, otp_hash, expires_at)
     VALUES ($1, $2, now() + interval '10 minutes')`,
    [userId, otpHash]
  );

  try {
    await sendMpinOtpEmail(email, otp);
  } catch (err) {
    console.error("[mpin/otp] send email error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to send verification email" },
      { status: 500 }
    );
  }

  const maskedEmail = email.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => {
    const stars = "*".repeat(Math.min(5, Math.max(1, String(b).length)));
    return `${a}${stars}${c}`;
  });

  return NextResponse.json({
    success: true,
    maskedEmail,
  });
}
