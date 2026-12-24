import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { verifyMpinHash } from "@/lib/accounting/mpin";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const verifySchema = z.object({
  mpin: z.string().trim().regex(/^\d{4}$/, "Enter a 4-digit MPIN"),
});

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid MPIN");
  }

  const res = await query<{ pos_mpin_hash: string | null }>(
    `SELECT pos_mpin_hash FROM accounting_settings WHERE user_id = $1 LIMIT 1`,
    [authResult.businessId]
  );

  const valid = verifyMpinHash(parsed.data.mpin, res.rows[0]?.pos_mpin_hash);
  if (!valid) {
    return NextResponse.json(
      { success: false, error: "Invalid Manager MPIN" },
      { status: 403 }
    );
  }

  return NextResponse.json({ success: true });
}
