import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  formatPlainDate,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { requireBankOrUpiAccount } from "@/lib/accounting/bank-import";
import { handleBankRouteError } from "@/lib/accounting/bank-http";
import { fromPaise } from "@/lib/accounting/money";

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
    const status = url.searchParams.get("status")?.trim() || "unmatched";
    const from = url.searchParams.get("from")?.trim() || "";
    const to = url.searchParams.get("to")?.trim() || "";
    const q = url.searchParams.get("q")?.trim() || "";
    const page = Math.max(1, Number.parseInt(url.searchParams.get("page") || "1", 10) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number.parseInt(url.searchParams.get("pageSize") || "50", 10) || 50)
    );
    const offset = (page - 1) * pageSize;

    const conditions = [
      "s.user_id = $1",
      "s.account_id = $2",
      "s.deleted_at IS NULL",
    ];
    const params: unknown[] = [userId, accountId];

    if (status === "unmatched") {
      conditions.push("s.match_id IS NULL");
    } else if (status === "matched") {
      conditions.push("s.match_id IS NOT NULL");
    }
    if (from) {
      params.push(from);
      conditions.push(`s.line_date >= $${params.length}::date`);
    }
    if (to) {
      params.push(to);
      conditions.push(`s.line_date <= $${params.length}::date`);
    }
    if (q) {
      params.push(`%${q}%`);
      const idx = params.length;
      conditions.push(
        `(s.description ILIKE $${idx} OR COALESCE(s.reference, '') ILIKE $${idx})`
      );
    }

    const where = conditions.join(" AND ");
    const [countRes, listRes] = await Promise.all([
      query<{ total: string | number }>(
        `SELECT COUNT(*)::int AS total
         FROM accounting_bank_statement_lines s
         WHERE ${where}`,
        params
      ),
      query<{
        id: string;
        import_id: string;
        line_no: number;
        line_date: string;
        description: string;
        reference: string | null;
        amount_paise: string;
        balance_after_paise: string | null;
        occurrence: number;
        match_id: string | null;
        match_kind: string | null;
        reconciliation_id: string | null;
      }>(
        `SELECT s.id, s.import_id, s.line_no,
                s.line_date::text AS line_date,
                s.description, s.reference,
                s.amount_paise::text AS amount_paise,
                s.balance_after_paise::text AS balance_after_paise,
                s.occurrence, s.match_id,
                m.kind AS match_kind,
                s.reconciliation_id
         FROM accounting_bank_statement_lines s
         LEFT JOIN accounting_bank_matches m ON m.id = s.match_id AND m.removed_at IS NULL
         WHERE ${where}
         ORDER BY s.line_date DESC, s.line_no ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, pageSize, offset]
      ),
    ]);

    const total = Number(countRes.rows[0]?.total || 0);
    return NextResponse.json({
      success: true,
      lines: listRes.rows.map((r) => {
        const amt = Number(r.amount_paise);
        const bal = r.balance_after_paise !== null ? Number(r.balance_after_paise) : null;
        return {
          id: r.id,
          importId: r.import_id,
          lineNo: r.line_no,
          lineDate: formatPlainDate(r.line_date) ?? r.line_date,
          description: r.description,
          reference: r.reference,
          amountPaise: amt,
          amount: fromPaise(amt),
          balanceAfterPaise: bal,
          balanceAfter: bal !== null ? fromPaise(bal) : null,
          occurrence: r.occurrence,
          matchId: r.match_id,
          matchKind: r.match_kind,
          reconciliationId: r.reconciliation_id,
          isReconciled: Boolean(r.reconciliation_id),
        };
      }),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
