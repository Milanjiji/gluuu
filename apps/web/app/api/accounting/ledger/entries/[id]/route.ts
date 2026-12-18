import { NextResponse } from "next/server";
import {
  badRequest,
  notFound,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { fromPaise } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { query } from "@/lib/db";

export async function GET(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return badRequest("Invalid entry id");
  }

  const entryRes = await query<{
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
    created_by: string | null;
    created_at: string;
  }>(
    `SELECT id, entry_number::text AS entry_number, entry_date::text AS entry_date,
            narration, source_type, voucher_type, is_reversal, source_id, reverses_entry_id,
            reversed_by_entry_id, created_by, created_at
     FROM accounting_ledger_entries
     WHERE id = $1 AND user_id = $2
     LIMIT 1`,
    [id, userId]
  );

  const entry = entryRes.rows[0];
  if (!entry) return notFound("Ledger entry");

  const linesRes = await query<{
    id: string;
    account_id: string;
    account_code: string;
    account_name: string;
    account_type: string;
    debit_paise: string | number;
    credit_paise: string | number;
    line_narration: string | null;
    contact_id: string | null;
  }>(
    `SELECT
       l.id,
       l.account_id,
       a.code AS account_code,
       a.name AS account_name,
       a.type AS account_type,
       l.debit_paise,
       l.credit_paise,
       l.line_narration,
       l.contact_id
     FROM accounting_ledger_lines l
     INNER JOIN accounting_accounts a ON a.id = l.account_id
     WHERE l.entry_id = $1 AND l.user_id = $2
     ORDER BY l.debit_paise DESC, a.code ASC`,
    [id, userId]
  );

  return NextResponse.json({
    success: true,
    entry: {
      ...entry,
      entry_date: entry.entry_date.slice(0, 10),
      lines: linesRes.rows.map((l) => ({
        id: l.id,
        account_id: l.account_id,
        account_code: l.account_code,
        account_name: l.account_name,
        account_type: l.account_type,
        debit: fromPaise(Number(l.debit_paise)),
        credit: fromPaise(Number(l.credit_paise)),
        line_narration: l.line_narration,
        contact_id: l.contact_id,
      })),
    },
  });
}
