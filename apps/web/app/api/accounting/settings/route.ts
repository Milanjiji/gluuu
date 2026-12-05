import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  optionalGstinSchema,
  optionalTrimmedString,
  requireAuthUser,
  serializeSettings,
} from "@/lib/accounting/helpers";

const settingsSchema = z.object({
  business_name: optionalTrimmedString,
  business_address: optionalTrimmedString,
  business_gstin: optionalGstinSchema,
  business_phone: optionalTrimmedString,
  business_email: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .refine(
      (v) => v === undefined || v === null || z.string().email().safeParse(v).success,
      { message: "Invalid business email address" }
    ),
  invoice_prefix: z.string().trim().min(1).max(20).optional(),
  invoice_next_number: z.number().int().min(1).optional(),
  financial_year_start_month: z.number().int().min(1).max(12).optional(),
  currency: z.string().trim().min(1).max(10).optional(),
  default_payment_terms_days: z.number().int().min(0).max(365).optional(),
});

export async function GET() {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  await query(
    `INSERT INTO accounting_settings (user_id)
     VALUES ($1)
     ON CONFLICT (user_id) DO NOTHING`,
    [userId]
  );

  const res = await query(
    `SELECT * FROM accounting_settings WHERE user_id = $1 AND deleted_at IS NULL LIMIT 1`,
    [userId]
  );

  return NextResponse.json({
    success: true,
    settings: res.rows[0] ? serializeSettings(res.rows[0]) : null,
  });
}

export async function PUT(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid settings data");
  }

  const d = parsed.data;

  const res = await query(
    `INSERT INTO accounting_settings (
       user_id, business_name, business_address, business_gstin,
       business_phone, business_email, invoice_prefix, invoice_next_number,
       financial_year_start_month, currency, default_payment_terms_days
     )
     VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, 'INV-'), COALESCE($8, 1), COALESCE($9, 4), COALESCE($10, 'INR'), COALESCE($11, 15))
     ON CONFLICT (user_id) DO UPDATE SET
       business_name = COALESCE($2, accounting_settings.business_name),
       business_address = COALESCE($3, accounting_settings.business_address),
       business_gstin = COALESCE($4, accounting_settings.business_gstin),
       business_phone = COALESCE($5, accounting_settings.business_phone),
       business_email = COALESCE($6, accounting_settings.business_email),
       invoice_prefix = COALESCE($7, accounting_settings.invoice_prefix),
       invoice_next_number = COALESCE($8, accounting_settings.invoice_next_number),
       financial_year_start_month = COALESCE($9, accounting_settings.financial_year_start_month),
       currency = COALESCE($10, accounting_settings.currency),
       default_payment_terms_days = COALESCE($11, accounting_settings.default_payment_terms_days),
       deleted_at = NULL,
       updated_at = NOW()
     RETURNING *`,
    [
      userId,
      d.business_name ?? null,
      d.business_address ?? null,
      d.business_gstin ?? null,
      d.business_phone ?? null,
      d.business_email ?? null,
      d.invoice_prefix ?? null,
      d.invoice_next_number ?? null,
      d.financial_year_start_month ?? null,
      d.currency ?? null,
      d.default_payment_terms_days ?? null,
    ]
  );

  return NextResponse.json({
    success: true,
    settings: serializeSettings(res.rows[0]),
  });
}
