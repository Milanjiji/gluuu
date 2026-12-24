import crypto from "crypto";
import { Resend } from "resend";
import { getAppName } from "@/lib/auth/constants";

const MPIN_REGEX = /^\d{4}$/;

export function isValidMpinFormat(pin: string): boolean {
  return MPIN_REGEX.test(pin);
}

export function hashMpin(pin: string): string {
  if (!isValidMpinFormat(pin)) {
    throw new Error("MPIN must be exactly 4 digits");
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(pin, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyMpinHash(
  pin: string,
  storedHash: string | null | undefined
): boolean {
  if (!isValidMpinFormat(pin)) return false;

  // Accounts that have not set a custom MPIN yet default to "0000"
  if (!storedHash || !storedHash.includes(":")) {
    const a = Buffer.from(pin, "utf8");
    const b = Buffer.from("0000", "utf8");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(pin, salt, 32);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function hashOtp(otp: string): string {
  return crypto.createHash("sha256").update(otp).digest("hex");
}

export async function sendMpinOtpEmail(toEmail: string, otp: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.MAIL_FROM?.trim() || "Gluuu <no-reply@gluuu.local>";
  const appName = getAppName();

  if (!apiKey) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY environment variable is required in production");
    }
    console.log(
      `\n[${appName} MPIN OTP (dev fallback)]\nTo: ${toEmail}\nYour 6-digit OTP to change Manager MPIN is: ${otp} (expires in 10 minutes)\n`
    );
    return;
  }

  const resend = new Resend(apiKey);
  const html = `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #28282E;">
      <p style="font-size: 14px; font-weight: 700; color: #6B5B7B; margin: 0 0 16px;">${appName}</p>
      <h2 style="font-size: 18px; margin: 0 0 12px;">Manager MPIN Change Verification</h2>
      <p style="font-size: 14px; line-height: 1.6; margin: 0 0 16px;">
        Use this 6-digit code to change your Counter Billing Manager MPIN:
      </p>
      <div style="font-size: 28px; font-weight: 700; letter-spacing: 6px; font-family: monospace; background: #F8F7F9; border: 1px solid #E3E0E8; padding: 14px 20px; text-align: center; border-radius: 2px; margin: 0 0 16px;">
        ${otp}
      </div>
      <p style="font-size: 12px; color: #6C6877; margin: 0;">
        This code expires in 10 minutes. If you did not request this, you can safely ignore this email.
      </p>
    </div>
  `;

  const result = await resend.emails.send({
    from,
    to: toEmail,
    subject: `${appName}: Your Manager MPIN verification code`,
    html,
  });

  if (result.error) {
    throw new Error(`Failed to send MPIN OTP email: ${result.error.message}`);
  }
}
