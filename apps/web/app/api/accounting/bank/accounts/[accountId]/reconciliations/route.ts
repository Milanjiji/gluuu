import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  formatPlainDate,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser,
  uuidSchema } from "@/lib/accounting/helpers";
import { requireBankOrUpiAccount } from "@/lib/accounting/bank-import";
import { completeReconciliation } from "@/lib/accounting/bank-reconcile";
import { handleBankRouteError } from "@/lib/accounting/bank-http";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import { buildAuditContext } from "@/lib/accounting/audit";

const completeSchema = z.object({
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "end_date must be YYYY-MM-DD"),
  closing_balance: z.union([z.string().trim().min(1), z.number().finite()]),
  notes: optionalTrimmedString,
});

export async function GET(
  request: Request,
  context: { params: Promise<{ accountId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { accountId } = await context.params;
  if (!uuidSchema.safeParse(accountId).success) {
    return badRequest("Invalid accountId");
  }

  try {
    await requireBankOrUpiAccount(userId, accountId);
    const url = new URL(request.url);
    const { page, limit, offset } = parsePagination(url);

    const [countRes, listRes] = await Promise.all([
      query<{ total: string | number }>(
        `SELECT COUNT(*)::int AS total
         FROM accounting_bank_reconciliations
         WHERE user_id = $1 AND account_id = $2`,
        [userId, accountId]
      ),
      query<{
        id: string;
        period_start: string | null;
        statement_end_date: string;
        opening_statement_balance_paise: string;
        closing_statement_balance_paise: string;
        books_balance_paise: string;
        cleared_balance_paise: string;
        status: string;
        notes: string | null;
        completed_at: string;
        undone_at: string | null;
      }>(
        `SELECT id, period_start::text AS period_start,
                statement_end_date::text AS statement_end_date,
                opening_statement_balance_paise::text,
                closing_statement_balance_paise::text,
                books_balance_paise::text,
                cleared_balance_paise::text,
                status, notes, completed_at, undone_at
         FROM accounting_bank_reconciliations
         WHERE user_id = $1 AND account_id = $2
         ORDER BY statement_end_date DESC, completed_at DESC
         LIMIT $3 OFFSET $4`,
        [userId, accountId, limit, offset]
      ),
    ]);

    const total = Number(countRes.rows[0]?.total || 0);
    return NextResponse.json({
      success: true,
      reconciliations: listRes.rows.map((r) => ({
        id: r.id,
        period_start: formatPlainDate(r.period_start),
        statement_end_date: formatPlainDate(r.statement_end_date) ?? r.statement_end_date,
        opening_statement_balance: fromPaise(Number(r.opening_statement_balance_paise)),
        closing_statement_balance: fromPaise(Number(r.closing_statement_balance_paise)),
        books_balance: fromPaise(Number(r.books_balance_paise)),
        cleared_balance: fromPaise(Number(r.cleared_balance_paise)),
        status: r.status,
        notes: r.notes,
        completed_at: r.completed_at,
        undone_at: r.undone_at,
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ accountId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { accountId } = await context.params;
  if (!uuidSchema.safeParse(accountId).success) {
    return badRequest("Invalid accountId");
  }

  const body = await request.json().catch(() => null);
  const parsed = completeSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid reconciliation request");
  }

  try {
    const closingBalancePaise = toPaise(parsed.data.closing_balance);
    const result = await completeReconciliation(userId, accountId, {
      endDate: parsed.data.end_date,
      closingBalancePaise,
      notes: parsed.data.notes ?? null,
      completedBy: actorId,
      audit: await buildAuditContext(request),
    });
    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
