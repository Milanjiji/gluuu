import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  formatPlainDate,
  notFound,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { requireBankOrUpiAccount } from "@/lib/accounting/bank-import";
import { getBrs } from "@/lib/accounting/bank-reconcile";
import { handleBankRouteError } from "@/lib/accounting/bank-http";
import { fromPaise } from "@/lib/accounting/money";

export async function GET(request: Request,
  context: { params: Promise<{ accountId: string; id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { accountId, id } = await context.params;
  if (!uuidSchema.safeParse(accountId).success || !uuidSchema.safeParse(id).success) {
    return badRequest("Invalid accountId or reconciliation id");
  }

  try {
    await requireBankOrUpiAccount(userId, accountId);

    const res = await query<{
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
       WHERE id = $1 AND user_id = $2 AND account_id = $3
       LIMIT 1`,
      [id, userId, accountId]
    );
    const r = res.rows[0];
    if (!r) return notFound("Reconciliation not found");

    const endDate = formatPlainDate(r.statement_end_date) ?? r.statement_end_date;
    const brs = await getBrs(userId, accountId, { asOf: endDate });

    return NextResponse.json({
      success: true,
      reconciliation: {
        id: r.id,
        period_start: formatPlainDate(r.period_start),
        statement_end_date: endDate,
        opening_statement_balance: fromPaise(Number(r.opening_statement_balance_paise)),
        closing_statement_balance: fromPaise(Number(r.closing_statement_balance_paise)),
        books_balance: fromPaise(Number(r.books_balance_paise)),
        cleared_balance: fromPaise(Number(r.cleared_balance_paise)),
        status: r.status,
        notes: r.notes,
        completed_at: r.completed_at,
        undone_at: r.undone_at,
      },
      brs,
    });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
