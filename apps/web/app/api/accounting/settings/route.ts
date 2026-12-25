import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";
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
  DEFAULT_REMINDER_LINE_TEMPLATE,
  DEFAULT_REMINDER_TEMPLATE,
  REMINDER_LINE_PLACEHOLDERS,
  REMINDER_PLACEHOLDERS,
} from "@/lib/accounting/reminders-config";
import { validatePlaceholders } from "@/lib/accounting/reminders-math";
import { isAllowedSupabaseImageUrl } from "@/lib/store/store-math";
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
  fssai_number: z.string().trim().max(30).nullable().optional(),
  business_logo_url: z
    .string()
    .trim()
    .max(500)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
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
  reminder_template: z.string().trim().min(1, "Reminder template cannot be empty").max(3500).optional(),
  reminder_line_template: z
    .string()
    .trim()
    .min(1, "Reminder line template cannot be empty")
    .max(500)
    .optional(),
  reminder_min_days_overdue: z.number().int().min(0).max(365).optional(),
  reminder_cooldown_days: z.number().int().min(0).max(60).optional(),
  reminder_daily_cap: z.number().int().min(1).max(100).optional(),
  reminder_quiet_start: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, "reminder_quiet_start must be HH:MM")
    .optional(),
  reminder_quiet_end: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, "reminder_quiet_end must be HH:MM")
    .optional(),
  sales_order_prefix: z.string().trim().min(1).max(20).optional(),
  sales_order_next_number: z.number().int().min(1).optional(),
  purchase_order_prefix: z.string().trim().min(1).max(20).optional(),
  purchase_order_next_number: z.number().int().min(1).optional(),
  order_default_terms: optionalTrimmedString,
});

export async function GET(request?: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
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
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid settings data");
  }

  const d = parsed.data;

  if (d.reminder_template !== undefined) {
    const check = validatePlaceholders(d.reminder_template, REMINDER_PLACEHOLDERS);
    if (!check.ok) {
      return badRequest(
        `Unknown placeholder(s) in reminder_template: ${check.unknown.map((u) => `{${u}}`).join(", ")}`
      );
    }
  }
  if (d.reminder_line_template !== undefined) {
    const check = validatePlaceholders(
      d.reminder_line_template,
      REMINDER_LINE_PLACEHOLDERS
    );
    if (!check.ok) {
      return badRequest(
        `Unknown placeholder(s) in reminder_line_template: ${check.unknown.map((u) => `{${u}}`).join(", ")}`
      );
    }
  }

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
  const businessLogoProvided = d.business_logo_url !== undefined;
  if (d.business_logo_url && !isAllowedSupabaseImageUrl(d.business_logo_url)) {
    return badRequest("Business logo must be uploaded through the image uploader.");
  }
  const estimateDefaultTermsProvided = d.estimate_default_terms !== undefined;
  const orderDefaultTermsProvided = d.order_default_terms !== undefined;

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
      const prevFullRes = await client.query<Record<string, unknown>>(
        `SELECT * FROM accounting_settings WHERE user_id = $1 LIMIT 1`,
        [userId]
      );
      const prevFull = prevFullRes.rows[0] ?? null;
      const prevLockDate = prevFull?.lock_date ? String(prevFull.lock_date).slice(0, 10) : null;

      const res = await client.query(
        `INSERT INTO accounting_settings (
           user_id, business_name, business_address, business_gstin,
           business_phone, business_email, invoice_prefix, invoice_next_number,
           financial_year_start_month, currency, default_payment_terms_days,
           lock_date, opening_balance_date, business_state, gst_registration_type,
           estimate_prefix, estimate_next_number, estimate_validity_days, estimate_default_terms,
           timezone,
           reminder_template, reminder_line_template, reminder_min_days_overdue,
           reminder_cooldown_days, reminder_daily_cap, reminder_quiet_start, reminder_quiet_end,
           sales_order_prefix, sales_order_next_number, purchase_order_prefix,
           purchase_order_next_number, order_default_terms, business_logo_url
         )
         VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, 'INV-'), COALESCE($8, 1), COALESCE($9, 4), COALESCE($10, 'INR'), COALESCE($11, 15), $12::date, $14::date, $16, COALESCE($18, 'regular'), COALESCE($19, 'EST-'), COALESCE($20, 1), COALESCE($21, 15), $22, COALESCE($24, 'Asia/Kolkata'), COALESCE($25, $32), COALESCE($26, $33), COALESCE($27, 1), COALESCE($28, 3), COALESCE($29, 20), COALESCE($30::time, '21:00'::time), COALESCE($31::time, '08:00'::time), COALESCE($34, 'SO-'), COALESCE($35, 1), COALESCE($36, 'PO-'), COALESCE($37, 1), $38, $40)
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
           reminder_template = COALESCE($25, accounting_settings.reminder_template),
           reminder_line_template = COALESCE($26, accounting_settings.reminder_line_template),
           reminder_min_days_overdue = COALESCE($27, accounting_settings.reminder_min_days_overdue),
           reminder_cooldown_days = COALESCE($28, accounting_settings.reminder_cooldown_days),
           reminder_daily_cap = COALESCE($29, accounting_settings.reminder_daily_cap),
           reminder_quiet_start = COALESCE($30::time, accounting_settings.reminder_quiet_start),
           reminder_quiet_end = COALESCE($31::time, accounting_settings.reminder_quiet_end),
           sales_order_prefix = COALESCE($34, accounting_settings.sales_order_prefix),
           sales_order_next_number = COALESCE($35, accounting_settings.sales_order_next_number),
           purchase_order_prefix = COALESCE($36, accounting_settings.purchase_order_prefix),
           purchase_order_next_number = COALESCE($37, accounting_settings.purchase_order_next_number),
           order_default_terms = CASE WHEN $39::boolean THEN $38 ELSE accounting_settings.order_default_terms END,
           business_logo_url = CASE WHEN $41::boolean THEN $40 ELSE accounting_settings.business_logo_url END,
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
          d.reminder_template ?? null,
          d.reminder_line_template ?? null,
          d.reminder_min_days_overdue ?? null,
          d.reminder_cooldown_days ?? null,
          d.reminder_daily_cap ?? null,
          d.reminder_quiet_start ?? null,
          d.reminder_quiet_end ?? null,
          DEFAULT_REMINDER_TEMPLATE,
          DEFAULT_REMINDER_LINE_TEMPLATE,
          d.sales_order_prefix ?? null,
          d.sales_order_next_number ?? null,
          d.purchase_order_prefix ?? null,
          d.purchase_order_next_number ?? null,
          d.order_default_terms ?? null,
          orderDefaultTermsProvided,
          d.business_logo_url ?? null,
          businessLogoProvided,
        ]
      );

      if (d.fssai_number !== undefined) {
        await client.query(
          `UPDATE accounting_settings SET fssai_number = $1 WHERE user_id = $2`,
          [d.fssai_number?.trim() || null, userId]
        );
      }
      const saved = d.fssai_number !== undefined ? { ...res.rows[0], fssai_number: d.fssai_number?.trim() || null } : res.rows[0];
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
            createdBy: actorId,
          });

          await postEntry(client, {
            userId,
            entryDate: nextOpeningDate,
            narration: orig.narration,
            sourceType: "opening_balance",
            voucherType: "journal",
            sourceId: orig.source_id,
            createdBy: actorId,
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

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "settings.update", entityType: "settings", entityId: userId, entityLabel: "Business settings", before: prevFull ? { ...prevFull } : null, after: { ...saved } });
      if (lockDateProvided && (saved.lock_date ? String(saved.lock_date).slice(0, 10) : null) !== prevLockDate) {
        await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "settings.lock_date_change", entityType: "settings", entityId: userId, entityLabel: "Business settings", before: { lock_date: prevLockDate }, after: { lock_date: saved.lock_date ? String(saved.lock_date).slice(0, 10) : null }, summary: `Lock date changed from ${prevLockDate ?? "none"} to ${saved.lock_date ? String(saved.lock_date).slice(0, 10) : "none"}` });
      }
      return saved;
    });

    return NextResponse.json({
      success: true,
      settings: serializeSettings(updatedSettings),
    });
  } catch (err: unknown) {
    await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: "settings", entityLabel: "Business settings", reason: "Blocked settings save in locked period" }).catch(() => undefined);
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
