import { NextResponse } from "next/server";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  notFound,
  optionalTrimmedString,
  PAYMENT_METHODS,
  requireAuthUser,
  serializeExpense,
  uuidSchema,
} from "@/lib/accounting/helpers";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import {
  buildExpensePosting,
  checkSourceHasReconciledLines,
  isAfterTomorrow,
  RECONCILED_EDIT_WARNING,
  repostSource,
  validateCashBankUpiAccount,
} from "@/lib/accounting/postings";

const updateExpenseSchema = z
  .object({
    vendor_id: z.string().uuid().nullable().optional(),
    expense_account_id: z.string().uuid().optional(),
    amount: z
      .union([z.number().finite().positive(), z.string().trim().min(1)])
      .optional(),
    gst_amount: z
      .union([z.number().finite().min(0), z.string().trim().min(1)])
      .optional(),
    is_inter_state: z.boolean().optional(),
    expense_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "expense_date must be YYYY-MM-DD")
      .optional(),
    payment_method: z.enum(PAYMENT_METHODS).optional(),
    bank_account_id: z.string().uuid().nullable().optional(),
    notes: optionalTrimmedString,
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field is required to update",
  });

export async function GET(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid expense id");

  const res = await query(
    `SELECT e.*, c.name AS vendor_name, a.name AS expense_account_name, a.code AS expense_account_code
     FROM accounting_expenses e
     LEFT JOIN accounting_contacts c ON c.id = e.vendor_id
     LEFT JOIN accounting_accounts a ON a.id = e.expense_account_id
     WHERE e.id = $1 AND e.user_id = $2 AND e.deleted_at IS NULL
     LIMIT 1`,
    [id, userId]
  );
  if (!res.rows[0]) return notFound("Expense");

  return NextResponse.json({
    success: true,
    expense: serializeExpense(res.rows[0]),
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid expense id");

  const body = await request.json().catch(() => null);
  const parsed = updateExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid expense update");
  }

  const d = parsed.data;
  if (d.expense_date !== undefined && isAfterTomorrow(d.expense_date)) {
    return badRequest("Expense date cannot be in the future (after tomorrow)");
  }

  try {
    const txResult = await withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        vendor_id: string | null;
        expense_account_id: string;
        amount: string | number;
        gst_amount: string | number;
        is_inter_state: boolean;
        expense_date: string;
        payment_method: string;
        bank_account_id: string | null;
        notes: string | null;
      }>(
        `SELECT id, vendor_id, expense_account_id, amount, gst_amount,
                is_inter_state, expense_date::text AS expense_date, payment_method, bank_account_id, notes
         FROM accounting_expenses
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      const existing = existingRes.rows[0];
      if (!existing) return { error: "Expense not found", status: 404 as const };

      const amountPaise =
        d.amount !== undefined ? toPaise(d.amount) : toPaise(existing.amount);
      const gstPaise =
        d.gst_amount !== undefined
          ? toPaise(d.gst_amount)
          : toPaise(existing.gst_amount);

      if (amountPaise <= 0) {
        return { error: "Amount before GST must be greater than 0", status: 400 as const };
      }
      if (gstPaise < 0) {
        return { error: "GST amount cannot be negative", status: 400 as const };
      }

      const effectiveAccountId =
        d.expense_account_id ?? existing.expense_account_id;
      const effectiveVendorId =
        d.vendor_id !== undefined ? d.vendor_id : existing.vendor_id;
      const effectiveInterState =
        d.is_inter_state !== undefined
          ? d.is_inter_state
          : Boolean(existing.is_inter_state);
      const effectiveDate =
        d.expense_date ?? existing.expense_date.slice(0, 10);
      const effectiveMethod = d.payment_method ?? existing.payment_method;
      const effectiveNotes =
        d.notes !== undefined ? d.notes : existing.notes;

      const igstPaise = effectiveInterState ? gstPaise : 0;
      const cgstPaise = effectiveInterState ? 0 : Math.floor(gstPaise / 2);
      const sgstPaise = effectiveInterState ? 0 : gstPaise - cgstPaise;

      const accRes = await client.query<{
        id: string;
        name: string;
        type: string;
        is_active: boolean;
      }>(
        `SELECT id, name, type, is_active
         FROM accounting_accounts
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [effectiveAccountId, userId]
      );
      const expenseAcc = accRes.rows[0];
      if (!expenseAcc) {
        return { error: "Expense account not found", status: 404 as const };
      }
      if (expenseAcc.type !== "expense") {
        return { error: "Chosen account must be of type expense", status: 400 as const };
      }
      if (!expenseAcc.is_active) {
        return { error: "Cannot post to an inactive expense account", status: 400 as const };
      }

      let vendorName: string | null = null;
      if (effectiveVendorId) {
        const vendorRes = await client.query<{ id: string; name: string }>(
          `SELECT id, name FROM accounting_contacts
           WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
           LIMIT 1`,
          [effectiveVendorId, userId]
        );
        if (!vendorRes.rows[0]) {
          return { error: "Vendor not found", status: 404 as const };
        }
        vendorName = vendorRes.rows[0].name;
      }

      const effectiveBankAccountId =
        d.bank_account_id !== undefined ? d.bank_account_id : existing.bank_account_id;
      if (effectiveBankAccountId) {
        const bankCheck = await validateCashBankUpiAccount(client, {
          userId,
          accountId: effectiveBankAccountId,
        });
        if ("error" in bankCheck) return bankCheck;
      }

      const hadReconciled = await checkSourceHasReconciledLines(client, {
        userId,
        sourceType: "expense",
        sourceId: id,
      });

      const updatedRes = await client.query(
        `UPDATE accounting_expenses
         SET vendor_id = $3,
             expense_account_id = $4,
             amount = $5,
             gst_amount = $6,
             is_inter_state = $7,
             cgst_amount = $8,
             sgst_amount = $9,
             igst_amount = $10,
             expense_date = $11::date,
             payment_method = $12,
             bank_account_id = $13,
             notes = $14,
             updated_at = NOW()
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         RETURNING *`,
        [
          id,
          userId,
          effectiveVendorId,
          effectiveAccountId,
          fromPaise(amountPaise),
          fromPaise(gstPaise),
          effectiveInterState,
          fromPaise(cgstPaise),
          fromPaise(sgstPaise),
          fromPaise(igstPaise),
          effectiveDate,
          effectiveMethod,
          effectiveBankAccountId ?? null,
          effectiveNotes,
        ]
      );

      const posting = buildExpensePosting({
        expenseDate: effectiveDate,
        expenseAccountId: expenseAcc.id,
        expenseAccountName: expenseAcc.name,
        amountPaise,
        cgstPaise,
        sgstPaise,
        igstPaise,
        paymentMethod: effectiveMethod,
        bankAccountId: effectiveBankAccountId ?? null,
        vendorId: effectiveVendorId,
        vendorName,
        createdBy: actorId,
      });

      await repostSource(client, {
        userId,
        sourceType: "expense",
        sourceId: id,
        newPosting: posting,
        reversalDate: effectiveDate,
      });

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "expense.update", entityType: "expense", entityId: id, before: { ...existing }, after: { ...updatedRes.rows[0] }, summary: "Expense updated" });
      return {
        expense: serializeExpense({
          ...updatedRes.rows[0],
          vendor_name: vendorName,
          expense_account_name: expenseAcc.name,
        }),
        warnings: hadReconciled ? [RECONCILED_EDIT_WARNING] : [],
      };
    });

    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json({
      success: true,
      expense: txResult.expense,
      warnings: txResult.warnings,
    });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
      await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'expense', entityLabel: id, reason: 'Blocked save in locked period (expense)' });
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

export async function DELETE(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid expense id");

  try {
    const deleted = await withTransaction(async (client) => {
      const res = await client.query<{ id: string; expense_date: string }>(
        `UPDATE accounting_expenses
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         RETURNING id, expense_date::text AS expense_date`,
        [id, userId]
      );
      const row = res.rows[0];
      if (!row) return false;

      const hadReconciled = await checkSourceHasReconciledLines(client, {
        userId,
        sourceType: "expense",
        sourceId: id,
      });

      await repostSource(client, {
        userId,
        sourceType: "expense",
        sourceId: id,
        newPosting: null,
        reversalDate: row.expense_date.slice(0, 10),
      });
      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "expense.delete", entityType: "expense", entityId: id, before: { id, expense_date: row.expense_date }, summary: `Expense ${id} deleted` });
      return { found: true as const, hadReconciled };
    });

    if (!deleted) return notFound("Expense");

    return NextResponse.json({
      success: true,
      warnings: deleted.hadReconciled ? [RECONCILED_EDIT_WARNING] : [],
    });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
      await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'expense', entityLabel: id, reason: 'Blocked save in locked period (expense)' });
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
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
