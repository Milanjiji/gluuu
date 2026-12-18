import { NextResponse } from "next/server";
import { z } from "zod";
import {
  badRequest,
  notFound,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { fromPaise } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { query } from "@/lib/db";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (expected YYYY-MM-DD)");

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
    return badRequest("Invalid account id");
  }

  const accRes = await query<{
    id: string;
    code: string;
    name: string;
    type: string;
    subtype: string | null;
    is_system: boolean;
    is_active: boolean;
  }>(
    `SELECT id, code, name, type, subtype, is_system, is_active
     FROM accounting_accounts
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [accountId, userId]
  );
  const account = accRes.rows[0];
  if (!account) return notFound("Account");

  const url = new URL(request.url);
  const from = url.searchParams.get("from")?.trim() || "";
  const to = url.searchParams.get("to")?.trim() || "";
  const contactId = url.searchParams.get("contactId")?.trim() || "";

  if (from && !dateSchema.safeParse(from).success) {
    return badRequest("Invalid 'from' date (expected YYYY-MM-DD)");
  }
  if (to && !dateSchema.safeParse(to).success) {
    return badRequest("Invalid 'to' date (expected YYYY-MM-DD)");
  }
  if (from && to && from > to) {
    return badRequest("'from' date cannot be after 'to' date");
  }
  if (contactId && !uuidSchema.safeParse(contactId).success) {
    return badRequest("Invalid contactId");
  }

  const rawPage = Number(url.searchParams.get("page") || "1");
  const rawPageSize = Number(url.searchParams.get("pageSize") || "50");
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const pageSize =
    Number.isFinite(rawPageSize) && rawPageSize >= 1
      ? Math.min(100, Math.floor(rawPageSize))
      : 50;
  const offset = (page - 1) * pageSize;

  // Opening balance prior to `from` (0 if no `from` filter)
  let openingPaise = 0;
  if (from) {
    const openConds = [
      "l.user_id = $1",
      "l.account_id = $2",
      "e.entry_date < $3::date",
    ];
    const openParams: unknown[] = [userId, accountId, from];
    if (contactId) {
      openParams.push(contactId);
      openConds.push(`l.contact_id = $${openParams.length}`);
    }
    const openRes = await query<{ net_paise: string | number }>(
      `SELECT COALESCE(SUM(l.debit_paise - l.credit_paise), 0)::bigint AS net_paise
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
       WHERE ${openConds.join(" AND ")}`,
      openParams
    );
    openingPaise = Number(openRes.rows[0]?.net_paise ?? 0);
  }

  const periodConds = ["l.user_id = $1", "l.account_id = $2"];
  const periodParams: unknown[] = [userId, accountId];
  if (from) {
    periodParams.push(from);
    periodConds.push(`e.entry_date >= $${periodParams.length}::date`);
  }
  if (to) {
    periodParams.push(to);
    periodConds.push(`e.entry_date <= $${periodParams.length}::date`);
  }
  if (contactId) {
    periodParams.push(contactId);
    periodConds.push(`l.contact_id = $${periodParams.length}`);
  }
  const whereClause = periodConds.join(" AND ");

  const [totalsRes, priorRes, linesRes] = await Promise.all([
    query<{
      total_count: number;
      debit_total: string | number;
      credit_total: string | number;
    }>(
      `SELECT
         COUNT(*)::int AS total_count,
         COALESCE(SUM(l.debit_paise), 0)::bigint AS debit_total,
         COALESCE(SUM(l.credit_paise), 0)::bigint AS credit_total
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
       WHERE ${whereClause}`,
      periodParams
    ),
    offset > 0
      ? query<{ prior_net: string | number }>(
          `SELECT COALESCE(SUM(sub.net), 0)::bigint AS prior_net
           FROM (
             SELECT (l.debit_paise - l.credit_paise) AS net
             FROM accounting_ledger_lines l
             INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
             WHERE ${whereClause}
             ORDER BY e.entry_date ASC, e.entry_number ASC, l.id ASC
             LIMIT $${periodParams.length + 1}
           ) sub`,
          [...periodParams, offset]
        )
      : Promise.resolve({ rows: [{ prior_net: 0 }] }),
    query<{
      line_id: string;
      entry_id: string;
      entry_date: string;
      entry_number: string;
      narration: string;
      line_narration: string | null;
      source_type: string;
      voucher_type: string;
      is_reversal: boolean;
      source_id: string | null;
      reverses_entry_id: string | null;
      reversed_by_entry_id: string | null;
      debit_paise: string | number;
      credit_paise: string | number;
      contact_id: string | null;
      is_reconciled: boolean;
    }>(
      `SELECT
         l.id AS line_id,
         e.id AS entry_id,
         e.entry_date::text AS entry_date,
         e.entry_number::text AS entry_number,
         e.narration,
         l.line_narration,
         e.source_type,
         e.voucher_type,
         e.is_reversal,
         e.source_id,
         e.reverses_entry_id,
         e.reversed_by_entry_id,
         l.debit_paise,
         l.credit_paise,
         l.contact_id,
         EXISTS (
           SELECT 1
           FROM accounting_bank_match_ledger_lines mll
           INNER JOIN accounting_bank_matches m ON m.id = mll.match_id
           WHERE mll.ledger_line_id = l.id
             AND m.removed_at IS NULL
             AND m.reconciliation_id IS NOT NULL
         ) AS is_reconciled
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
       WHERE ${whereClause}
       ORDER BY e.entry_date ASC, e.entry_number ASC, l.id ASC
       LIMIT $${periodParams.length + 1} OFFSET $${periodParams.length + 2}`,
      [...periodParams, pageSize, offset]
    ),
  ]);

  const totalCount = Number(totalsRes.rows[0]?.total_count ?? 0);
  const periodDebitPaise = Number(totalsRes.rows[0]?.debit_total ?? 0);
  const periodCreditPaise = Number(totalsRes.rows[0]?.credit_total ?? 0);
  const closingPaise = openingPaise + periodDebitPaise - periodCreditPaise;

  let runningPaise = openingPaise + Number(priorRes.rows[0]?.prior_net ?? 0);

  const lines = linesRes.rows.map((r) => {
    const debitPaise = Number(r.debit_paise);
    const creditPaise = Number(r.credit_paise);
    runningPaise = runningPaise + debitPaise - creditPaise;
    return {
      id: r.line_id,
      entry_id: r.entry_id,
      entry_date: r.entry_date.slice(0, 10),
      entry_number: r.entry_number,
      narration: r.line_narration ? `${r.narration} — ${r.line_narration}` : r.narration,
      source_type: r.source_type,
      voucher_type: r.voucher_type,
      is_reversal: Boolean(r.is_reversal),
      source_id: r.source_id,
      reverses_entry_id: r.reverses_entry_id,
      reversed_by_entry_id: r.reversed_by_entry_id,
      contact_id: r.contact_id,
      is_reconciled: Boolean(r.is_reconciled),
      debit: fromPaise(debitPaise),
      credit: fromPaise(creditPaise),
      running_balance: fromPaise(runningPaise),
    };
  });

  return NextResponse.json({
    success: true,
    account,
    opening_balance_paise: String(openingPaise),
    opening_balance: fromPaise(openingPaise),
    period_totals: {
      debit: fromPaise(periodDebitPaise),
      credit: fromPaise(periodCreditPaise),
    },
    closing_balance: fromPaise(closingPaise),
    lines,
    pagination: {
      page,
      pageSize,
      total: totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    },
  });
}
