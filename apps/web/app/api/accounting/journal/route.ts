import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import {
  badRequest,
  parsePagination,
  requireAuthUser,
  round2,
  toNum,
} from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const journalLineSchema = z.object({
  account_name: z.string().trim().min(1, "Account name is required").max(120),
  is_debit: z.boolean(),
  amount: z.number().finite().positive("Line amount must be greater than 0"),
});

const createJournalSchema = z.object({
  entry_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "entry_date must be YYYY-MM-DD")
    .optional(),
  narration: z.string().trim().min(1, "Narration is required").max(500),
  lines: z
    .array(journalLineSchema)
    .min(2, "Journal entry must have at least 2 lines"),
});

function validateBalancedLines(
  lines: Array<{ account_name: string; is_debit: boolean; amount: number }>
): { ok: true } | { ok: false; error: string } {
  let debits = 0;
  let credits = 0;
  for (const l of lines) {
    const amt = round2(l.amount);
    if (l.is_debit) debits = round2(debits + amt);
    else credits = round2(credits + amt);
  }
  if (debits !== credits) {
    return {
      ok: false,
      error: `Journal entry is not balanced: debits ₹${debits.toFixed(
        2
      )} ≠ credits ₹${credits.toFixed(2)}`,
    };
  }
  return { ok: true };
}

export async function GET(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);
  const from = url.searchParams.get("from")?.trim() || "";
  const to = url.searchParams.get("to")?.trim() || "";
  const search = url.searchParams.get("search")?.trim() || "";

  const conditions = ["e.user_id = $1", "e.deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (from) {
    params.push(from);
    conditions.push(`e.entry_date >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    conditions.push(`e.entry_date <= $${params.length}::date`);
  }
  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(e.narration ILIKE $${idx} OR EXISTS (
        SELECT 1 FROM accounting_journal_lines l
        WHERE l.entry_id = e.id AND l.account_name ILIKE $${idx}
      ))`
    );
  }

  const where = conditions.join(" AND ");

  const [countRes, entriesRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total FROM accounting_journal_entries e WHERE ${where}`,
      params
    ),
    query<{
      id: string;
      user_id: string;
      entry_date: string;
      narration: string;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT e.* FROM accounting_journal_entries e
       WHERE ${where}
       ORDER BY e.entry_date DESC, e.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const entryIds = entriesRes.rows.map((e) => e.id);
  const linesByEntry = new Map<
    string,
    Array<{ id: string; entry_id: string; account_name: string; is_debit: boolean; amount: number }>
  >();

  if (entryIds.length > 0) {
    const linesRes = await query<{
      id: string;
      entry_id: string;
      account_name: string;
      is_debit: boolean;
      amount: string | number;
    }>(
      `SELECT id, entry_id, account_name, is_debit, amount
       FROM accounting_journal_lines
       WHERE entry_id = ANY($1::uuid[])
       ORDER BY is_debit DESC, id ASC`,
      [entryIds]
    );
    for (const l of linesRes.rows) {
      const list = linesByEntry.get(l.entry_id) || [];
      list.push({
        ...l,
        amount: toNum(l.amount),
      });
      linesByEntry.set(l.entry_id, list);
    }
  }

  const total = Number(countRes.rows[0]?.total || 0);

  return NextResponse.json({
    success: true,
    entries: entriesRes.rows.map((e) => ({
      ...e,
      lines: linesByEntry.get(e.id) || [],
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createJournalSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid journal entry");
  }

  const d = parsed.data;
  const balanceCheck = validateBalancedLines(d.lines);
  if (!balanceCheck.ok) {
    return badRequest(balanceCheck.error);
  }

  const created = await withTransaction(async (client) => {
    const entryRes = await client.query<{
      id: string;
      user_id: string;
      entry_date: string;
      narration: string;
      created_at: string;
      updated_at: string;
    }>(
      `INSERT INTO accounting_journal_entries (user_id, entry_date, narration)
       VALUES ($1, COALESCE($2::date, CURRENT_DATE), $3)
       RETURNING *`,
      [userId, d.entry_date ?? null, d.narration]
    );

    const entry = entryRes.rows[0];
    const insertedLines: Array<{
      id: string;
      entry_id: string;
      account_name: string;
      is_debit: boolean;
      amount: number;
    }> = [];

    for (const l of d.lines) {
      const lineRes = await client.query<{
        id: string;
        entry_id: string;
        account_name: string;
        is_debit: boolean;
        amount: string | number;
      }>(
        `INSERT INTO accounting_journal_lines (entry_id, account_name, is_debit, amount)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [entry.id, l.account_name, l.is_debit, round2(l.amount)]
      );
      insertedLines.push({
        ...lineRes.rows[0],
        amount: toNum(lineRes.rows[0].amount),
      });
    }

    return {
      ...entry,
      lines: insertedLines,
    };
  });

  return NextResponse.json({ success: true, entry: created }, { status: 201 });
}
