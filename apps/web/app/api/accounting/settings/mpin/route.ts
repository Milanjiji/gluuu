import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { hashMpin, hashOtp } from "@/lib/accounting/mpin";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const updateMpinSchema = z.object({
  otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit email OTP"),
  newMpin: z.string().trim().regex(/^\d{4}$/, "MPIN must be exactly 4 digits"),
});

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = updateMpinSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid MPIN payload");
  }

  const { businessId: userId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);
  const expectedHash = hashOtp(parsed.data.otp);

  const txResult = await withTransaction(async (client) => {
    const otpRes = await client.query<{
      id: string;
      otp_hash: string;
      attempts: number;
    }>(
      `SELECT id, otp_hash, attempts
       FROM accounting_mpin_otps
       WHERE user_id = $1 AND used_at IS NULL AND expires_at > now()
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [userId]
    );

    const row = otpRes.rows[0];
    if (!row) {
      return { error: "OTP expired or not found. Request a new code.", status: 400 as const };
    }
    if (row.attempts >= 5) {
      return { error: "Too many wrong attempts. Request a new OTP.", status: 429 as const };
    }
    if (row.otp_hash !== expectedHash) {
      await client.query(
        `UPDATE accounting_mpin_otps SET attempts = attempts + 1 WHERE id = $1`,
        [row.id]
      );
      return { error: "Invalid verification code", status: 400 as const };
    }

    await client.query(
      `UPDATE accounting_mpin_otps SET used_at = now() WHERE id = $1`,
      [row.id]
    );

    const mpinHash = hashMpin(parsed.data.newMpin);
    await client.query(
      `UPDATE accounting_settings
       SET pos_mpin_hash = $1, pos_mpin_updated_at = now(), updated_at = now()
       WHERE user_id = $2`,
      [mpinHash, userId]
    );

    await recordAudit(client, {
      userId,
      actor: auditCtx,
      action: "settings.mpin_update",
      entityType: "settings",
      entityId: userId,
      entityLabel: "Manager MPIN",
      summary: "Counter Billing Manager MPIN updated via Email OTP",
    });

    return { ok: true as const };
  });

  if ("error" in txResult) {
    return NextResponse.json(
      { success: false, error: txResult.error },
      { status: txResult.status }
    );
  }

  return NextResponse.json({ success: true });
}
