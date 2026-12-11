import { query, withTransaction } from "@/lib/db";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";
import {
  BankError,
  getBankAccountSettings,
  requireBankOrUpiAccount,
} from "@/lib/accounting/bank-import";
import { detectVoidedPairLineIds } from "@/lib/accounting/bank-match";
import { addCalendarDays } from "@/lib/accounting/estimates";
import { fromPaise } from "@/lib/accounting/money";
import { parseValidDate, todayIsoDate } from "@/lib/accounting/reports";

export interface BrsLineItem {
  id: string;
  date: string;
  entryNumber?: string;
  description: string;
  contactName?: string | null;
  sourceType?: string;
  sourceId?: string | null;
  amountPaise: number;
  amount: string;
}

export async function getBrs(
  userId: string,
  accountId: string,
  options: { asOf?: string; page?: number; pageSize?: number } = {}
) {
  const acc = await requireBankOrUpiAccount(userId, accountId);
  const settings = await getBankAccountSettings(userId, accountId);
  if (!settings) {
    throw new BankError(
      "Bank reconciliation is not set up for this account.",
      400
    );
  }

  const asOf = parseValidDate(options.asOf?.trim() || todayIsoDate(), "asOf date");
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, options.pageSize ?? 50));

  const offset = (page - 1) * pageSize;

  const brsCte = `
    WITH match_max_date AS (
      SELECT sl.match_id, MAX(sl.line_date) AS max_stmt_date
      FROM accounting_bank_statement_lines sl
      WHERE sl.user_id = $1
        AND sl.account_id = $2
        AND sl.deleted_at IS NULL
        AND sl.match_id IS NOT NULL
      GROUP BY sl.match_id
    ),
    base_lines AS (
      SELECT l.id,
             l.entry_id,
             e.entry_number,
             e.entry_date,
             e.narration,
             e.source_type,
             e.source_id,
             l.contact_id,
             (l.debit_paise - l.credit_paise) AS signed_paise,
             m.id AS match_id
      FROM accounting_ledger_lines l
      INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
      LEFT JOIN accounting_bank_match_ledger_lines mll ON mll.ledger_line_id = l.id
      LEFT JOIN accounting_bank_matches m ON m.id = mll.match_id AND m.removed_at IS NULL
      LEFT JOIN match_max_date mmd ON mmd.match_id = m.id
      WHERE l.user_id = $1
        AND l.account_id = $2
        AND e.entry_date > $3::date
        AND e.entry_date <= $4::date
        AND NOT (
          m.id IS NOT NULL
          AND mmd.max_stmt_date IS NOT NULL
          AND mmd.max_stmt_date <= $4::date
        )
    )
  `;

  type BrsRow = {
    id: string;
    entry_number: string;
    entry_date: string;
    narration: string;
    source_type: string;
    source_id: string | null;
    contact_name: string | null;
    signed_paise: string;
  };

  const [
    booksRes,
    voidCandidatesRes,
    totalsRes,
    depositsPageRes,
    paymentsPageRes,
    stmtSumRes,
    clearedEarlyRes,
  ] = await Promise.all([
    query<{ bal_paise: string }>(
      `SELECT COALESCE(SUM(l.debit_paise - l.credit_paise), 0)::bigint::text AS bal_paise
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
       WHERE l.user_id = $1 AND l.account_id = $2 AND e.entry_date <= $3::date`,
      [userId, accountId, asOf]
    ),
    query<{
      id: string;
      entry_id: string;
      reverses_entry_id: string | null;
      reversed_by_entry_id: string | null;
      is_matched: boolean;
      signed_paise: string;
    }>(
      `SELECT l.id,
              l.entry_id,
              e.reverses_entry_id,
              e.reversed_by_entry_id,
              (m.id IS NOT NULL) AS is_matched,
              (l.debit_paise - l.credit_paise)::bigint::text AS signed_paise
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
       LEFT JOIN accounting_bank_match_ledger_lines mll ON mll.ledger_line_id = l.id
       LEFT JOIN accounting_bank_matches m ON m.id = mll.match_id AND m.removed_at IS NULL
       WHERE l.user_id = $1
         AND l.account_id = $2
         AND e.entry_date > $3::date
         AND e.entry_date <= $4::date
         AND (e.reverses_entry_id IS NOT NULL OR e.reversed_by_entry_id IS NOT NULL)`,
      [userId, accountId, settings.startDate, asOf]
    ),
    query<{
      deposits_total_paise: string;
      deposits_count: string;
      payments_total_paise: string;
      payments_count: string;
    }>(
      `${brsCte}
       SELECT COALESCE(SUM(CASE WHEN b.signed_paise > 0 THEN b.signed_paise ELSE 0 END), 0)::bigint::text AS deposits_total_paise,
              COUNT(*) FILTER (WHERE b.signed_paise > 0)::int::text AS deposits_count,
              COALESCE(SUM(CASE WHEN b.signed_paise < 0 THEN -b.signed_paise ELSE 0 END), 0)::bigint::text AS payments_total_paise,
              COUNT(*) FILTER (WHERE b.signed_paise < 0)::int::text AS payments_count
       FROM base_lines b`,
      [userId, accountId, settings.startDate, asOf]
    ),
    query<BrsRow>(
      `${brsCte}
       SELECT b.id,
              b.entry_number::text AS entry_number,
              b.entry_date::text AS entry_date,
              b.narration, b.source_type, b.source_id,
              c.name AS contact_name,
              b.signed_paise::bigint::text AS signed_paise
       FROM base_lines b
       LEFT JOIN accounting_contacts c ON c.id = b.contact_id
       WHERE b.signed_paise > 0
       ORDER BY b.entry_date ASC, b.entry_number ASC
       LIMIT $5 OFFSET $6`,
      [userId, accountId, settings.startDate, asOf, pageSize, offset]
    ),
    query<BrsRow>(
      `${brsCte}
       SELECT b.id,
              b.entry_number::text AS entry_number,
              b.entry_date::text AS entry_date,
              b.narration, b.source_type, b.source_id,
              c.name AS contact_name,
              b.signed_paise::bigint::text AS signed_paise
       FROM base_lines b
       LEFT JOIN accounting_contacts c ON c.id = b.contact_id
       WHERE b.signed_paise < 0
       ORDER BY b.entry_date ASC, b.entry_number ASC
       LIMIT $5 OFFSET $6`,
      [userId, accountId, settings.startDate, asOf, pageSize, offset]
    ),
    query<{ stmt_sum_paise: string }>(
      `SELECT COALESCE(SUM(amount_paise), 0)::bigint::text AS stmt_sum_paise
       FROM accounting_bank_statement_lines
       WHERE user_id = $1
         AND account_id = $2
         AND deleted_at IS NULL
         AND line_date > $3::date
         AND line_date <= $4::date`,
      [userId, accountId, settings.startDate, asOf]
    ),
    query<BrsRow>(
      `SELECT l.id,
              e.entry_number::text AS entry_number,
              e.entry_date::text AS entry_date,
              e.narration, e.source_type, e.source_id,
              c.name AS contact_name,
              (l.debit_paise - l.credit_paise)::bigint::text AS signed_paise
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
       INNER JOIN accounting_bank_match_ledger_lines mll ON mll.ledger_line_id = l.id
       INNER JOIN accounting_bank_matches m ON m.id = mll.match_id AND m.removed_at IS NULL
       LEFT JOIN accounting_contacts c ON c.id = l.contact_id
       WHERE l.user_id = $1
         AND l.account_id = $2
         AND e.entry_date > $3::date
         AND EXISTS (
           SELECT 1 FROM accounting_bank_statement_lines sl
           WHERE sl.match_id = m.id AND sl.deleted_at IS NULL AND sl.line_date <= $3::date
         )
       ORDER BY e.entry_date ASC, e.entry_number ASC`,
      [userId, accountId, asOf]
    ),
  ]);

  const voidedSet = detectVoidedPairLineIds(
    voidCandidatesRes.rows.map((r) => ({
      id: r.id,
      entryId: r.entry_id,
      reversesEntryId: r.reverses_entry_id,
      reversedByEntryId: r.reversed_by_entry_id,
      isMatched: r.is_matched,
    }))
  );

  let voidDepPaise = 0;
  let voidDepCount = 0;
  let voidPayPaise = 0;
  let voidPayCount = 0;
  for (const r of voidCandidatesRes.rows) {
    if (!voidedSet.has(r.id)) continue;
    const s = Number(r.signed_paise);
    if (s > 0) {
      voidDepPaise += s;
      voidDepCount += 1;
    } else if (s < 0) {
      voidPayPaise += Math.abs(s);
      voidPayCount += 1;
    }
  }

  const booksBalancePaise = Number(booksRes.rows[0]?.bal_paise || 0);
  const depositsTotalPaise =
    Number(totalsRes.rows[0]?.deposits_total_paise || 0) - voidDepPaise;
  const depositsCount = Math.max(
    0,
    Number(totalsRes.rows[0]?.deposits_count || 0) - voidDepCount
  );
  const paymentsNotClearedTotalPaise =
    Number(totalsRes.rows[0]?.payments_total_paise || 0) - voidPayPaise;
  const paymentsCount = Math.max(
    0,
    Number(totalsRes.rows[0]?.payments_count || 0) - voidPayCount
  );

  const depositsItems: BrsLineItem[] = depositsPageRes.rows
    .filter((r) => !voidedSet.has(r.id))
    .map((r) => {
      const signed = Number(r.signed_paise);
      return {
        id: r.id,
        date: r.entry_date.slice(0, 10),
        entryNumber: r.entry_number,
        description: r.narration,
        contactName: r.contact_name,
        sourceType: r.source_type,
        sourceId: r.source_id,
        amountPaise: signed,
        amount: fromPaise(signed),
      };
    });

  const paymentsNotClearedItems: BrsLineItem[] = paymentsPageRes.rows
    .filter((r) => !voidedSet.has(r.id))
    .map((r) => {
      const absAmt = Math.abs(Number(r.signed_paise));
      return {
        id: r.id,
        date: r.entry_date.slice(0, 10),
        entryNumber: r.entry_number,
        description: r.narration,
        contactName: r.contact_name,
        sourceType: r.source_type,
        sourceId: r.source_id,
        amountPaise: absAmt,
        amount: fromPaise(absAmt),
      };
    });

  const clearedEarlyItems: BrsLineItem[] = clearedEarlyRes.rows.map((r) => {
    const signed = Number(r.signed_paise);
    return {
      id: r.id,
      date: r.entry_date.slice(0, 10),
      entryNumber: r.entry_number,
      description: r.narration,
      contactName: r.contact_name,
      sourceType: r.source_type,
      sourceId: r.source_id,
      amountPaise: signed,
      amount: fromPaise(signed),
    };
  });

  const clearedEarlyTotalPaise = clearedEarlyItems.reduce(
    (s, x) => s + x.amountPaise,
    0
  );

  const adjustedBooksBalancePaise =
    booksBalancePaise -
    depositsTotalPaise +
    paymentsNotClearedTotalPaise +
    clearedEarlyTotalPaise;

  const adjustedPlusOpeningDiffPaise =
    adjustedBooksBalancePaise + settings.openingDifferencePaise;

  const stmtSumPaise = Number(stmtSumRes.rows[0]?.stmt_sum_paise || 0);
  const statementBalancePaise = settings.openingStatementBalancePaise + stmtSumPaise;
  const differencePaise = statementBalancePaise - adjustedPlusOpeningDiffPaise;

  return {
    account: acc,
    asOf,
    startDate: settings.startDate,
    booksBalancePaise,
    booksBalance: fromPaise(booksBalancePaise),
    depositsInTransit: {
      totalPaise: depositsTotalPaise,
      total: fromPaise(depositsTotalPaise),
      count: depositsCount,
      items: depositsItems,
    },
    paymentsNotCleared: {
      totalPaise: paymentsNotClearedTotalPaise,
      total: fromPaise(paymentsNotClearedTotalPaise),
      count: paymentsCount,
      items: paymentsNotClearedItems,
    },
    clearedEarly: {
      totalPaise: clearedEarlyTotalPaise,
      total: fromPaise(clearedEarlyTotalPaise),
      count: clearedEarlyItems.length,
      items: clearedEarlyItems.slice(offset, offset + pageSize),
    },
    adjustedBooksBalancePaise,
    adjustedBooksBalance: fromPaise(adjustedBooksBalancePaise),
    openingDifferencePaise: settings.openingDifferencePaise,
    openingDifference: fromPaise(settings.openingDifferencePaise),
    adjustedWithOpeningDiffPaise: adjustedPlusOpeningDiffPaise,
    adjustedWithOpeningDiff: fromPaise(adjustedPlusOpeningDiffPaise),
    statementBalancePaise,
    statementBalance: fromPaise(statementBalancePaise),
    differencePaise,
    difference: fromPaise(differencePaise),
    matches: differencePaise === 0,
  };
}

export async function getReconcilePreview(
  userId: string,
  accountId: string,
  params: { endDate: string; closingBalancePaise: number }
) {
  await requireBankOrUpiAccount(userId, accountId);
  const settings = await getBankAccountSettings(userId, accountId);
  if (!settings) {
    throw new BankError(
      "Bank reconciliation is not set up for this account.",
      400
    );
  }

  const endDate = parseValidDate(params.endDate, "statement end date");
  const today = todayIsoDate();
  const tomorrow = addCalendarDays(today, 1);

  const prevRes = await query<{
    statement_end_date: string;
    closing_statement_balance_paise: string;
  }>(
    `SELECT statement_end_date::text AS statement_end_date,
            closing_statement_balance_paise::text AS closing_statement_balance_paise
     FROM accounting_bank_reconciliations
     WHERE user_id = $1 AND account_id = $2 AND status = 'completed'
     ORDER BY statement_end_date DESC
     LIMIT 1`,
    [userId, accountId]
  );

  const prev = prevRes.rows[0];
  const prevCutoff = prev ? prev.statement_end_date.slice(0, 10) : settings.startDate;
  const periodStart = addCalendarDays(prevCutoff, 1);
  const openingStatementBalancePaise = prev
    ? Number(prev.closing_statement_balance_paise)
    : settings.openingStatementBalancePaise;

  const [periodStatsRes, straddlingRes, brs] = await Promise.all([
    query<{
      line_count: string;
      total_paise: string;
      unmatched_count: string;
    }>(
      `SELECT COUNT(*)::int::text AS line_count,
              COALESCE(SUM(amount_paise), 0)::bigint::text AS total_paise,
              COUNT(*) FILTER (WHERE match_id IS NULL)::int::text AS unmatched_count
       FROM accounting_bank_statement_lines
       WHERE user_id = $1
         AND account_id = $2
         AND deleted_at IS NULL
         AND line_date > $3::date
         AND line_date <= $4::date`,
      [userId, accountId, prevCutoff, endDate]
    ),
    query<{ match_id: string }>(
      `SELECT DISTINCT sl1.match_id
       FROM accounting_bank_statement_lines sl1
       INNER JOIN accounting_bank_statement_lines sl2 ON sl2.match_id = sl1.match_id
       WHERE sl1.user_id = $1
         AND sl1.account_id = $2
         AND sl1.deleted_at IS NULL
         AND sl2.deleted_at IS NULL
         AND sl1.match_id IS NOT NULL
         AND sl1.line_date <= $3::date
         AND sl2.line_date > $3::date`,
      [userId, accountId, endDate]
    ),
    getBrs(userId, accountId, { asOf: endDate }),
  ]);

  const periodCount = Number(periodStatsRes.rows[0]?.line_count || 0);
  const periodTotalPaise = Number(periodStatsRes.rows[0]?.total_paise || 0);
  const unmatchedCount = Number(periodStatsRes.rows[0]?.unmatched_count || 0);
  const expectedClosingPaise = openingStatementBalancePaise + periodTotalPaise;
  const integrityDiffPaise = params.closingBalancePaise - expectedClosingPaise;
  const booksDiffPaise = params.closingBalancePaise - brs.adjustedWithOpeningDiffPaise;

  const blockingReasons: string[] = [];
  if (endDate > tomorrow) {
    blockingReasons.push("Statement end date cannot be later than tomorrow.");
  }
  if (endDate <= prevCutoff) {
    blockingReasons.push(
      `Statement end date must be after ${prevCutoff}.`
    );
  }
  if (unmatchedCount > 0) {
    blockingReasons.push(
      `${unmatchedCount} bank statement line${unmatchedCount === 1 ? " is" : "s are"} still unmatched in this period.`
    );
  }
  if (integrityDiffPaise !== 0) {
    blockingReasons.push(
      `Statement lines do not add up to closing balance (difference: ₹${fromPaise(integrityDiffPaise)}).`
    );
  }
  if (straddlingRes.rows.length > 0) {
    blockingReasons.push(
      `${straddlingRes.rows.length} match group(s) straddle the end date.`
    );
  }
  if (booksDiffPaise !== 0) {
    blockingReasons.push(
      `Books reconciliation differs from entered closing balance by ₹${fromPaise(booksDiffPaise)}.`
    );
  }

  return {
    periodStart,
    endDate,
    openingStatementBalancePaise,
    openingStatementBalance: fromPaise(openingStatementBalancePaise),
    closingBalancePaise: params.closingBalancePaise,
    closingBalance: fromPaise(params.closingBalancePaise),
    periodLinesCount: periodCount,
    periodLinesTotalPaise: periodTotalPaise,
    periodLinesTotal: fromPaise(periodTotalPaise),
    unmatchedCount,
    integrityDifferencePaise: integrityDiffPaise,
    integrityDifference: fromPaise(integrityDiffPaise),
    straddlingMatchIds: straddlingRes.rows.map((r) => r.match_id),
    booksCheckDifferencePaise: booksDiffPaise,
    booksCheckDifference: fromPaise(booksDiffPaise),
    brs,
    canComplete: blockingReasons.length === 0,
    blockingReasons,
  };
}

export async function completeReconciliation(
  userId: string,
  accountId: string,
  params: {
    endDate: string;
    closingBalancePaise: number;
    notes?: string | null;
    completedBy: string;
    audit?: AuditContext | null;
  }
) {
  return withTransaction(async (client) => {
    await requireBankOrUpiAccount(userId, accountId, client);
    const preview = await getReconcilePreview(userId, accountId, {
      endDate: params.endDate,
      closingBalancePaise: params.closingBalancePaise,
    });

    if (!preview.canComplete) {
      throw new BankError(preview.blockingReasons[0] || "Cannot complete reconciliation", 400);
    }

    const clearedRes = await client.query<{ cleared_paise: string }>(
      `SELECT COALESCE(SUM(l.debit_paise - l.credit_paise), 0)::bigint::text AS cleared_paise
       FROM accounting_ledger_lines l
       INNER JOIN accounting_bank_match_ledger_lines mll ON mll.ledger_line_id = l.id
       INNER JOIN accounting_bank_matches m ON m.id = mll.match_id
       WHERE l.user_id = $1
         AND l.account_id = $2
         AND m.removed_at IS NULL
         AND EXISTS (
           SELECT 1 FROM accounting_bank_statement_lines sl
           WHERE sl.match_id = m.id AND sl.deleted_at IS NULL AND sl.line_date <= $3::date
         )`,
      [userId, accountId, preview.endDate]
    );
    const clearedBalancePaise = Number(clearedRes.rows[0]?.cleared_paise || 0);

    const recRes = await client.query<{ id: string; [key: string]: unknown }>(
      `INSERT INTO accounting_bank_reconciliations (
         user_id, account_id, period_start, statement_end_date,
         opening_statement_balance_paise, closing_statement_balance_paise,
         books_balance_paise, cleared_balance_paise, status, notes, completed_by
       )
       VALUES ($1, $2, $3::date, $4::date, $5, $6, $7, $8, 'completed', $9, $10)
       RETURNING *`,
      [
        userId,
        accountId,
        preview.periodStart,
        preview.endDate,
        preview.openingStatementBalancePaise,
        params.closingBalancePaise,
        preview.brs.booksBalancePaise,
        clearedBalancePaise,
        params.notes ?? null,
        params.completedBy,
      ]
    );
    const reconciliation = recRes.rows[0];
    await recordAudit(client, { userId, actor: params.audit ?? null, action: "bank.reconciliation_completed", entityType: "bank_reconciliation", entityId: String(reconciliation.id), summary: `Reconciliation completed through ${preview.endDate}`, after: { ...reconciliation }, related: { account_id: accountId } });

    await client.query(
      `UPDATE accounting_bank_statement_lines
       SET reconciliation_id = $1
       WHERE user_id = $2
         AND account_id = $3
         AND deleted_at IS NULL
         AND reconciliation_id IS NULL
         AND line_date <= $4::date`,
      [reconciliation.id, userId, accountId, preview.endDate]
    );

    await client.query(
      `UPDATE accounting_bank_matches m
       SET reconciliation_id = $1
       WHERE m.user_id = $2
         AND m.account_id = $3
         AND m.removed_at IS NULL
         AND m.reconciliation_id IS NULL
         AND EXISTS (
           SELECT 1 FROM accounting_bank_statement_lines sl
           WHERE sl.match_id = m.id AND sl.reconciliation_id = $1
         )`,
      [reconciliation.id, userId, accountId]
    );

    return {
      reconciliation: {
        ...reconciliation,
        period_start: preview.periodStart,
        statement_end_date: preview.endDate,
        opening_statement_balance: fromPaise(preview.openingStatementBalancePaise),
        closing_statement_balance: fromPaise(params.closingBalancePaise),
        books_balance: fromPaise(preview.brs.booksBalancePaise),
        cleared_balance: fromPaise(clearedBalancePaise),
      },
    };
  });
}

export async function undoReconciliation(
  userId: string,
  accountId: string,
  reconciliationId: string,
  params: { undoneBy: string; audit?: AuditContext | null }
) {
  return withTransaction(async (client) => {
    await requireBankOrUpiAccount(userId, accountId, client);

    const latestRes = await client.query<{ id: string }>(
      `SELECT id FROM accounting_bank_reconciliations
       WHERE user_id = $1 AND account_id = $2 AND status = 'completed'
       ORDER BY statement_end_date DESC, completed_at DESC
       LIMIT 1`,
      [userId, accountId]
    );

    const targetRes = await client.query<Record<string, unknown> & { id: string; status: string }>(
      `SELECT * FROM accounting_bank_reconciliations
       WHERE id = $1 AND user_id = $2 AND account_id = $3
       FOR UPDATE`,
      [reconciliationId, userId, accountId]
    );
    const target = targetRes.rows[0];
    if (!target) {
      throw new BankError("Reconciliation not found", 404);
    }
    if (target.status !== "completed") {
      throw new BankError("Reconciliation is already undone", 400);
    }
    if (latestRes.rows[0]?.id !== reconciliationId) {
      throw new BankError(
        "Only the most recent completed reconciliation can be undone.",
        409
      );
    }

    await client.query(
      `UPDATE accounting_bank_statement_lines
       SET reconciliation_id = NULL
       WHERE reconciliation_id = $1`,
      [reconciliationId]
    );
    await client.query(
      `UPDATE accounting_bank_matches
       SET reconciliation_id = NULL
       WHERE reconciliation_id = $1`,
      [reconciliationId]
    );
    await client.query(
      `UPDATE accounting_bank_reconciliations
       SET status = 'undone', undone_by = $2, undone_at = NOW()
       WHERE id = $1`,
      [reconciliationId, params.undoneBy]
    );
    await recordAudit(client, { userId, actor: params.audit ?? null, action: "bank.reconciliation_undone", entityType: "bank_reconciliation", entityId: reconciliationId, before: { ...target }, after: { status: "undone" }, summary: "Reconciliation undone", related: { account_id: accountId } });

    return { ok: true as const };
  });
}

export async function listBankAccountsSummary(userId: string) {
  const [
    accsRes,
    settingsRes,
    reconsRes,
    stmtCountsRes,
    bookBalanceRes,
    rawUnmatchedRes,
    voidCandidatesRes,
  ] = await Promise.all([
    query<{
      id: string;
      code: string;
      name: string;
      subtype: "bank" | "upi";
    }>(
      `SELECT id, code, name, subtype
       FROM accounting_accounts
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND is_active = TRUE
         AND type = 'asset'
         AND subtype IN ('bank', 'upi')
       ORDER BY code ASC`,
      [userId]
    ),
    query<{
      account_id: string;
      start_date: string;
      opening_statement_balance_paise: string;
      opening_difference_paise: string;
    }>(
      `SELECT account_id,
              start_date::text AS start_date,
              opening_statement_balance_paise::text AS opening_statement_balance_paise,
              opening_difference_paise::text AS opening_difference_paise
       FROM accounting_bank_account_settings
       WHERE user_id = $1`,
      [userId]
    ),
    query<{
      account_id: string;
      statement_end_date: string;
      closing_statement_balance_paise: string;
    }>(
      `SELECT DISTINCT ON (account_id)
              account_id,
              statement_end_date::text AS statement_end_date,
              closing_statement_balance_paise::text AS closing_statement_balance_paise
       FROM accounting_bank_reconciliations
       WHERE user_id = $1 AND status = 'completed'
       ORDER BY account_id, statement_end_date DESC, completed_at DESC`,
      [userId]
    ),
    query<{ account_id: string; unmatched_count: string }>(
      `SELECT account_id, COUNT(*)::int::text AS unmatched_count
       FROM accounting_bank_statement_lines
       WHERE user_id = $1 AND deleted_at IS NULL AND match_id IS NULL
       GROUP BY account_id`,
      [userId]
    ),
    query<{ account_id: string; book_balance_paise: string }>(
      `SELECT l.account_id,
              COALESCE(SUM(l.debit_paise - l.credit_paise), 0)::bigint::text AS book_balance_paise
       FROM accounting_ledger_lines l
       INNER JOIN accounting_accounts a ON a.id = l.account_id
       WHERE l.user_id = $1
         AND a.user_id = $1
         AND a.deleted_at IS NULL
         AND a.type = 'asset'
         AND a.subtype IN ('bank', 'upi')
       GROUP BY l.account_id`,
      [userId]
    ),
    query<{ account_id: string; raw_unmatched_count: string }>(
      `SELECT l.account_id, COUNT(*)::int::text AS raw_unmatched_count
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
       INNER JOIN accounting_bank_account_settings s ON s.account_id = l.account_id AND s.user_id = l.user_id
       WHERE l.user_id = $1
         AND e.entry_date > s.start_date
         AND NOT EXISTS (
           SELECT 1 FROM accounting_bank_match_ledger_lines mll WHERE mll.ledger_line_id = l.id
         )
       GROUP BY l.account_id`,
      [userId]
    ),
    query<{
      account_id: string;
      id: string;
      entry_id: string;
      reverses_entry_id: string | null;
      reversed_by_entry_id: string | null;
      is_matched: boolean;
    }>(
      `SELECT l.account_id,
              l.id,
              l.entry_id,
              e.reverses_entry_id,
              e.reversed_by_entry_id,
              EXISTS (
                SELECT 1 FROM accounting_bank_match_ledger_lines mll WHERE mll.ledger_line_id = l.id
              ) AS is_matched
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
       INNER JOIN accounting_bank_account_settings s ON s.account_id = l.account_id AND s.user_id = l.user_id
       WHERE l.user_id = $1
         AND e.entry_date > s.start_date
         AND (e.reverses_entry_id IS NOT NULL OR e.reversed_by_entry_id IS NOT NULL)`,
      [userId]
    ),
  ]);

  const settingsMap = new Map(settingsRes.rows.map((s) => [s.account_id, s]));
  const reconMap = new Map(reconsRes.rows.map((r) => [r.account_id, r]));
  const stmtMap = new Map(
    stmtCountsRes.rows.map((r) => [r.account_id, Number(r.unmatched_count)])
  );
  const bookBalMap = new Map(
    bookBalanceRes.rows.map((r) => [r.account_id, Number(r.book_balance_paise)])
  );
  const rawUnmatchedMap = new Map(
    rawUnmatchedRes.rows.map((r) => [r.account_id, Number(r.raw_unmatched_count)])
  );

  const voidCandidatesByAcc = new Map<string, typeof voidCandidatesRes.rows>();
  for (const row of voidCandidatesRes.rows) {
    const arr = voidCandidatesByAcc.get(row.account_id) || [];
    arr.push(row);
    voidCandidatesByAcc.set(row.account_id, arr);
  }

  return accsRes.rows.map((acc) => {
    const set = settingsMap.get(acc.id);
    const rec = reconMap.get(acc.id);
    const bookBalancePaise = bookBalMap.get(acc.id) ?? 0;

    let unmatchedLedgerCount = 0;
    if (set) {
      const rawCount = rawUnmatchedMap.get(acc.id) ?? 0;
      const voidCandidates = voidCandidatesByAcc.get(acc.id) || [];
      const voided = detectVoidedPairLineIds(
        voidCandidates.map((l) => ({
          id: l.id,
          entryId: l.entry_id,
          reversesEntryId: l.reverses_entry_id,
          reversedByEntryId: l.reversed_by_entry_id,
          isMatched: l.is_matched,
        }))
      );
      unmatchedLedgerCount = Math.max(0, rawCount - voided.size);
    }

    return {
      accountId: acc.id,
      code: acc.code,
      name: acc.name,
      subtype: acc.subtype,
      configured: Boolean(set),
      startDate: set ? set.start_date.slice(0, 10) : null,
      openingStatementBalance: set
        ? fromPaise(Number(set.opening_statement_balance_paise))
        : null,
      openingDifference: set
        ? fromPaise(Number(set.opening_difference_paise))
        : null,
      bookBalancePaise,
      bookBalance: fromPaise(bookBalancePaise),
      lastReconciledDate: rec ? rec.statement_end_date.slice(0, 10) : null,
      lastReconciledBalance: rec
        ? fromPaise(Number(rec.closing_statement_balance_paise))
        : null,
      unmatchedStatementCount: stmtMap.get(acc.id) ?? 0,
      unmatchedLedgerCount,
    };
  });
}
