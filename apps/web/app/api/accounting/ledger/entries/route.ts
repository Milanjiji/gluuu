import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, parsePagination, requireAuthUser } from "@/lib/accounting/helpers";
import { LEDGER_SOURCE_TYPES } from "@/lib/accounting/ledger";
import { fromPaise } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { query } from "@/lib/db";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (expected YYYY-MM-DD)");

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const from = url.searchParams.get("from")?.trim() || "";
  const to = url.searchParams.get("to")?.trim() || "";
  const sourceType = url.searchParams.get("sourceType")?.trim() || "";

  if (from && !dateSchema.safeParse(from).success) {
    return badRequest("Invalid 'from' date (expected YYYY-MM-DD)");
  }
  if (to && !dateSchema.safeParse(to).success) {
    return badRequest("Invalid 'to' date (expected YYYY-MM-DD)");
  }
  if (sourceType && !(LEDGER_SOURCE_TYPES as readonly string[]).includes(sourceType)) {
    return badRequest("Invalid sourceType");
  }

  const { page, limit, offset } = parsePagination(url);

  const conditions = ["e.user_id = $1"];
  const params: unknown[] = [userId];

  if (from) {
    params.push(from);
    conditions.push(`e.entry_date >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    conditions.push(`e.entry_date <= $${params.length}::date`);
  }
  if (sourceType) {
    params.push(sourceType);
    conditions.push(`e.source_type = $${params.length}`);
  }

  const whereClause = conditions.join(" AND ");

  const [countRes, rowsRes] = await Promise.all([
    query<{ total: number }>(
      `SELECT COUNT(*)::int AS total
       FROM accounting_ledger_entries e
       WHERE ${whereClause}`,
      params
    ),
    query<{
      id: string;
      entry_number: string;
      entry_date: string;
      narration: string;
      source_type: string;
      voucher_type: string;
      is_reversal: boolean;
      source_id: string | null;
      reverses_entry_id: string | null;
      reversed_by_entry_id: string | null;
      created_at: string;
      total_debit_paise: string | number;
      total_credit_paise: string | number;
      line_count: number;
    }>(
      `SELECT
         e.id,
         e.entry_number::text AS entry_number,
         e.entry_date::text AS entry_date,
         e.narration,
         e.source_type,
         e.voucher_type,
         e.is_reversal,
         e.source_id,
         e.reverses_entry_id,
         e.reversed_by_entry_id,
         e.created_at,
         COALESCE(SUM(l.debit_paise), 0)::bigint AS total_debit_paise,
         COALESCE(SUM(l.credit_paise), 0)::bigint AS total_credit_paise,
         COUNT(l.id)::int AS line_count
       FROM accounting_ledger_entries e
       LEFT JOIN accounting_ledger_lines l ON l.entry_id = e.id
       WHERE ${whereClause}
       GROUP BY e.id
       ORDER BY e.entry_date DESC, e.entry_number DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total ?? 0);

  return NextResponse.json({
    success: true,
    entries: rowsRes.rows.map((r) => ({
      id: r.id,
      entry_number: r.entry_number,
      entry_date: r.entry_date.slice(0, 10),
      narration: r.narration,
      source_type: r.source_type,
      voucher_type: r.voucher_type,
      is_reversal: Boolean(r.is_reversal),
      source_id: r.source_id,
      reverses_entry_id: r.reverses_entry_id,
      reversed_by_entry_id: r.reversed_by_entry_id,
      created_at: r.created_at,
      total_debit: fromPaise(Number(r.total_debit_paise)),
      total_credit: fromPaise(Number(r.total_credit_paise)),
      line_count: r.line_count,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}
