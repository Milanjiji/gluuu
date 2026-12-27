import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const profileSchema = z.object({
  iecCode: z.string().trim().max(40).nullable().optional(),
  adCode: z.string().trim().max(40).nullable().optional(),
  lutNumber: z.string().trim().max(80).nullable().optional(),
  lutValidUntil: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  defaultPortCode: z.string().trim().max(40).default("INNSA1"),
  defaultCurrency: z.string().trim().max(10).default("USD"),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT * FROM accounting_exim_profile WHERE user_id = $1 LIMIT 1`,
    [authResult.businessId]
  );

  const row = res.rows[0] || null;
  return NextResponse.json({
    success: true,
    profile: row
      ? {
          ...row,
          lut_valid_until: row.lut_valid_until
            ? row.lut_valid_until instanceof Date
              ? row.lut_valid_until.toISOString().slice(0, 10)
              : String(row.lut_valid_until).slice(0, 10)
            : null,
        }
      : {
          iec_code: "",
          ad_code: "",
          lut_number: "",
          lut_valid_until: "",
          default_port_code: "INNSA1",
          default_currency: "USD",
        },
  });
}

export async function PUT(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = profileSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid EXIM profile");
  }

  const d = parsed.data;
  const res = await query(
    `INSERT INTO accounting_exim_profile
       (user_id, iec_code, ad_code, lut_number, lut_valid_until, default_port_code, default_currency, updated_at)
     VALUES ($1, $2, $3, $4, $5::date, $6, $7, NOW())
     ON CONFLICT (user_id)
     DO UPDATE SET
       iec_code = EXCLUDED.iec_code,
       ad_code = EXCLUDED.ad_code,
       lut_number = EXCLUDED.lut_number,
       lut_valid_until = EXCLUDED.lut_valid_until,
       default_port_code = EXCLUDED.default_port_code,
       default_currency = EXCLUDED.default_currency,
       updated_at = NOW()
     RETURNING *`,
    [
      authResult.businessId,
      d.iecCode ?? null,
      d.adCode ?? null,
      d.lutNumber ?? null,
      d.lutValidUntil ?? null,
      d.defaultPortCode,
      d.defaultCurrency,
    ]
  );

  return NextResponse.json({ success: true, profile: res.rows[0] });
}
