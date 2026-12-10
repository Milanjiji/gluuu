import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { ensureDefaultAccounts } from "@/lib/accounting/chart";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
  postEntry,
  reverseEntry,
} from "@/lib/accounting/ledger";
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
  lock_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "lock_date must be YYYY-MM-DD")
    .nullable()
    .optional(),
  opening_balance_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "opening_balance_date must be YYYY-MM-DD")
    .nullable()
    .optional(),
  business_state: optionalTrimmedString,
  gst_registration_type: z
    .enum(["regular", "composition", "unregistered"])
    .nullable()
    .optional(),
  estimate_prefix: z.string().trim().min(1).max(20).optional(),
  estimate_next_number: z.number().int().min(1).optional(),
  estimate_validity_days: z.number().int().min(1).max(365).optional(),
  estimate_default_terms: optionalTrimmedString,
  timezone: z.string().trim().min(1).max(100).optional(),
});

export async function GET() {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"]);
  if (!roleCheck.ok) return forbiddenResponse();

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

  await ensureDefaultAccounts(userId);

  if (d.invoice_next_number !== undefined || d.invoice_prefix !== undefined) {
    const curRes = await query<{
      invoice_prefix: string;
      invoice_next_number: number;
    }>(
      `SELECT invoice_prefix, invoice_next_number
       FROM accounting_settings
       WHERE user_id = $1
       LIMIT 1`,
      [userId]
    );
    const effectivePrefix =
      d.invoice_prefix ?? curRes.rows[0]?.invoice_prefix ?? "INV-";
    const effectiveNext =
      d.invoice_next_number ?? curRes.rows[0]?.invoice_next_number ?? 1;

    const existingNumsRes = await query<{ invoice_number: string }>(
      `SELECT invoice_number
       FROM accounting_invoices
       WHERE user_id = $1`,
      [userId]
    );

    let maxUsed = 0;
    const candidateNext = `${effectivePrefix}${effectiveNext}`;
    for (const row of existingNumsRes.rows) {
      if (d.invoice_prefix !== undefined && row.invoice_number === candidateNext) {
        return NextResponse.json(
          {
            success: false,
            error: `Invoice number "${candidateNext}" already exists for this prefix`,
          },
          { status: 409 }
        );
      }
      if (row.invoice_number.startsWith(effectivePrefix)) {
        const suffix = row.invoice_number.slice(effectivePrefix.length);
        if (/^\d+$/.test(suffix)) {
          const n = parseInt(suffix, 10);
          if (n > maxUsed) maxUsed = n;
        }
      }
    }

    if (d.invoice_next_number !== undefined && d.invoice_next_number <= maxUsed) {
      return NextResponse.json(
        {
          success: false,
          error: `Next invoice number must be greater than the highest used number (${maxUsed}) for prefix "${effectivePrefix}"`,
        },
        { status: 400 }
      );
    }
  }

  const lockDateProvided = d.lock_date !== undefined;
  const openingDateProvided = d.opening_balance_date !== undefined;
  const businessStateProvided = d.business_state !== undefined;
  const estimateDefaultTermsProvided = d.estimate_default_terms !== undefined;

  if (d.estimate_next_number !== undefined || d.estimate_prefix !== undefined) {
    const curEstRes = await query<{
      estimate_prefix: string;
      estimate_next_number: number;
    }>(
      `SELECT estimate_prefix, estimate_next_number
       FROM accounting_settings
       WHERE user_id = $1
       LIMIT 1`,
      [userId]
    );
    const effectivePrefix =
      d.estimate_prefix ?? curEstRes.rows[0]?.estimate_prefix ?? "EST-";
    const effectiveNext =
      d.estimate_next_number ?? curEstRes.rows[0]?.estimate_next_number ?? 1;

    const existingEstNumsRes = await query<{ estimate_number: string }>(
      `SELECT estimate_number
       FROM accounting_estimates
       WHERE user_id = $1`,
      [userId]
    );

    let maxUsed = 0;
    const candidateNext = `${effectivePrefix}${effectiveNext}`;
    for (const row of existingEstNumsRes.rows) {
      if (d.estimate_prefix !== undefined && row.estimate_number === candidateNext) {
        return NextResponse.json(
          {
            success: false,
            error: `Estimate number "${candidateNext}" already exists for this prefix`,
          },
          { status: 409 }
        );
      }
      if (row.estimate_number.startsWith(effectivePrefix)) {
        const suffix = row.estimate_number.slice(effectivePrefix.length);
        if (/^\d+$/.test(suffix)) {
          const n = parseInt(suffix, 10);
          if (n > maxUsed) maxUsed = n;
        }
      }
    }

    if (d.estimate_next_number !== undefined && d.estimate_next_number <= maxUsed) {
      return NextResponse.json(
        {
          success: false,
          error: `Next estimate number must be greater than the highest used number (${maxUsed}) for prefix "${effectivePrefix}"`,
        },
        { status: 400 }
      );
    }
  }

  try {
    const updatedSettings = await withTransaction(async (client) => {
      const prevRes = await client.query<{
        opening_balance_date: string | null;
      }>(
        `SELECT opening_balance_date::text AS opening_balance_date
         FROM accounting_settings
         WHERE user_id = $1
         LIMIT 1`,
        [userId]
      );
      const prevOpeningDate = prevRes.rows[0]?.opening_balance_date?.slice(0, 10) || null;

      const res = await client.query(
        `INSERT INTO accounting_settings (
           user_id, business_name, business_address, business_gstin,
           business_phone, business_email, invoice_prefix, invoice_next_number,
           financial_year_start_month, currency, default_payment_terms_days,
           lock_date, opening_balance_date, business_state, gst_registration_type,
           estimate_prefix, estimate_next_number, estimate_validity_days, estimate_default_terms,
           timezone
         )
         VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, 'INV-'), COALESCE($8, 1), COALESCE($9, 4), COALESCE($10, 'INR'), COALESCE($11, 15), $12::date, $14::date, $16, COALESCE($18, 'regular'), COALESCE($19, 'EST-'), COALESCE($20, 1), COALESCE($21, 15), $22, COALESCE($24, 'Asia/Kolkata'))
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
           lock_date = CASE WHEN $13::boolean THEN $12::date ELSE accounting_settings.lock_date END,
           opening_balance_date = CASE WHEN $15::boolean THEN $14::date ELSE accounting_settings.opening_balance_date END,
           business_state = CASE WHEN $17::boolean THEN $16 ELSE accounting_settings.business_state END,
           gst_registration_type = COALESCE($18, accounting_settings.gst_registration_type),
           estimate_prefix = COALESCE($19, accounting_settings.estimate_prefix),
           estimate_next_number = COALESCE($20, accounting_settings.estimate_next_number),
           estimate_validity_days = COALESCE($21, accounting_settings.estimate_validity_days),
           estimate_default_terms = CASE WHEN $23::boolean THEN $22 ELSE accounting_settings.estimate_default_terms END,
           timezone = COALESCE($24, accounting_settings.timezone),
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
          d.lock_date ?? null,
          lockDateProvided,
          d.opening_balance_date ?? null,
          openingDateProvided,
          d.business_state ?? null,
          businessStateProvided,
          d.gst_registration_type ?? null,
          d.estimate_prefix ?? null,
          d.estimate_next_number ?? null,
          d.estimate_validity_days ?? null,
          d.estimate_default_terms ?? null,
          estimateDefaultTermsProvided,
          d.timezone ?? null,
        ]
      );

      const saved = res.rows[0];
      const nextOpeningDate =
        d.opening_balance_date !== undefined
          ? d.opening_balance_date
          : prevOpeningDate;

      if (openingDateProvided && nextOpeningDate && nextOpeningDate !== prevOpeningDate) {
        const liveOpenings = await client.query<{
          id: string;
          narration: string;
          source_id: string | null;
        }>(
          `SELECT id, narration, source_id
           FROM accounting_ledger_entries
           WHERE user_id = $1
             AND source_type = 'opening_balance'
             AND reversed_by_entry_id IS NULL
           ORDER BY entry_number ASC`,
          [userId]
        );

        for (const orig of liveOpenings.rows) {
          const linesRes = await client.query<{
            account_id: string;
            debit_paise: string | number;
            credit_paise: string | number;
            contact_id: string | null;
            line_narration: string | null;
          }>(
            `SELECT account_id, debit_paise, credit_paise, contact_id, line_narration
             FROM accounting_ledger_lines
             WHERE entry_id = $1 AND user_id = $2`,
            [orig.id, userId]
          );

          await reverseEntry(client, {
            userId,
            entryId: orig.id,
            entryDate: nextOpeningDate,
            createdBy: userId,
          });

          await postEntry(client, {
            userId,
            entryDate: nextOpeningDate,
            narration: orig.narration,
            sourceType: "opening_balance",
            voucherType: "journal",
            sourceId: orig.source_id,
            createdBy: userId,
            lines: linesRes.rows.map((l) => ({
              accountId: l.account_id,
              debitPaise: Number(l.debit_paise),
              creditPaise: Number(l.credit_paise),
              contactId: l.contact_id,
              narration: l.line_narration,
            })),
          });
        }
      }

      return saved;
    });

    return NextResponse.json({
      success: true,
      settings: serializeSettings(updatedSettings),
    });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof LedgerImbalanceError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
    if (err instanceof LedgerValidationError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.statusCode }
      );
    }
    throw err;
  }
}
