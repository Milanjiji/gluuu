import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  formatPlainDate,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import {
  getBankAccountSettings,
  requireBankOrUpiAccount,
} from "@/lib/accounting/bank-import";
import { detectVoidedPairLineIds } from "@/lib/accounting/bank-match";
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
    const settings = await getBankAccountSettings(userId, accountId);

    const url = new URL(request.url);
    const status = url.searchParams.get("status")?.trim() || "unmatched";
    const includeVoided = url.searchParams.get("includeVoided") === "true";
    const from = url.searchParams.get("from")?.trim() || "";
    const to = url.searchParams.get("to")?.trim() || "";
    const q = url.searchParams.get("q")?.trim() || "";
    const page = Math.max(1, Number.parseInt(url.searchParams.get("page") || "1", 10) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number.parseInt(url.searchParams.get("pageSize") || "50", 10) || 50)
    );

    const conditions = ["l.user_id = $1", "l.account_id = $2"];
    const params: unknown[] = [userId, accountId];

    if (settings) {
      params.push(settings.startDate);
      conditions.push(`e.entry_date > $${params.length}::date`);
    }
    if (status === "unmatched") {
      conditions.push("mll.id IS NULL");
    } else if (status === "matched") {
      conditions.push("mll.id IS NOT NULL");
    }
    if (from) {
      params.push(from);
      conditions.push(`e.entry_date >= $${params.length}::date`);
    }
    if (to) {
      params.push(to);
      conditions.push(`e.entry_date <= $${params.length}::date`);
    }
    if (q) {
      params.push(`%${q}%`);
      const idx = params.length;
      conditions.push(
        `(e.narration ILIKE $${idx} OR e.entry_number::text ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx})`
      );
    }

    const res = await query<{
      id: string;
      entry_id: string;
      entry_number: string;
      entry_date: string;
      voucher_type: string;
      source_type: string;
      source_id: string | null;
      narration: string;
      contact_name: string | null;
      signed_paise: string;
      reverses_entry_id: string | null;
      reversed_by_entry_id: string | null;
      match_id: string | null;
      match_kind: string | null;
      reconciliation_id: string | null;
    }>(
      `SELECT l.id, l.entry_id,
              e.entry_number::text AS entry_number,
              e.entry_date::text AS entry_date,
              e.voucher_type, e.source_type, e.source_id, e.narration,
              c.name AS contact_name,
              (l.debit_paise - l.credit_paise)::bigint::text AS signed_paise,
              e.reverses_entry_id, e.reversed_by_entry_id,
              m.id AS match_id, m.kind AS match_kind, m.reconciliation_id
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
       LEFT JOIN accounting_contacts c ON c.id = l.contact_id
       LEFT JOIN accounting_bank_match_ledger_lines mll ON mll.ledger_line_id = l.id
       LEFT JOIN accounting_bank_matches m ON m.id = mll.match_id AND m.removed_at IS NULL
       WHERE ${conditions.join(" AND ")}
       ORDER BY e.entry_date DESC, e.entry_number DESC`,
      params
    );

    const voidedSet = detectVoidedPairLineIds(
      res.rows.map((r) => ({
        id: r.id,
        entryId: r.entry_id,
        reversesEntryId: r.reverses_entry_id,
        reversedByEntryId: r.reversed_by_entry_id,
        isMatched: Boolean(r.match_id),
      }))
    );

    const filtered = res.rows.filter((r) => includeVoided || !voidedSet.has(r.id));
    const total = filtered.length;
    const offset = (page - 1) * pageSize;
    const paged = filtered.slice(offset, offset + pageSize);

    return NextResponse.json({
      success: true,
      lines: paged.map((r) => {
        const amt = Number(r.signed_paise);
        return {
          id: r.id,
          entryId: r.entry_id,
          entryNumber: r.entry_number,
          entryDate: formatPlainDate(r.entry_date) ?? r.entry_date,
          voucherType: r.voucher_type,
          sourceType: r.source_type,
          sourceId: r.source_id,
          narration: r.narration,
          contactName: r.contact_name,
          signedPaise: amt,
          amount: fromPaise(amt),
          isVoidedPair: voidedSet.has(r.id),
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
