import type { PoolClient } from "pg";
import { query, withTransaction } from "@/lib/db";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";
import {
  type BankCsvMapping,
  type BankImportError,
  type BankImportWarning,
  parseBankCsvForImport,
  parseCsvText,
  suggestCsvMapping,
} from "@/lib/accounting/bank-parse";
import { fromPaise } from "@/lib/accounting/money";

export class BankError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number = 400) {
    super(message);
    this.name = "BankError";
    this.statusCode = statusCode;
  }
}

export async function requireBankOrUpiAccount(
  userId: string,
  accountId: string,
  client?: PoolClient
): Promise<{ id: string; code: string; name: string; subtype: "bank" | "upi" }> {
  const exec = client
    ? (sql: string, p: unknown[]) => client.query(sql, p)
    : (sql: string, p: unknown[]) => query(sql, p);

  const res = await exec(
    `SELECT id, code, name, type, subtype
     FROM accounting_accounts
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [accountId, userId]
  );
  const acc = res.rows[0] as
    | { id: string; code: string; name: string; type: string; subtype: string | null }
    | undefined;
  if (!acc) {
    throw new BankError("Account not found", 404);
  }
  if (acc.type !== "asset" || (acc.subtype !== "bank" && acc.subtype !== "upi")) {
    throw new BankError(
      "Only asset accounts with subtype 'bank' or 'upi' can be reconciled",
      400
    );
  }
  return {
    id: acc.id,
    code: acc.code,
    name: acc.name,
    subtype: acc.subtype,
  };
}

export async function getBankAccountSettings(
  userId: string,
  accountId: string,
  client?: PoolClient
) {
  await requireBankOrUpiAccount(userId, accountId, client);
  const exec = client
    ? (sql: string, p: unknown[]) => client.query(sql, p)
    : (sql: string, p: unknown[]) => query(sql, p);

  const res = await exec(
    `SELECT id, user_id, account_id,
            start_date::text AS start_date,
            opening_statement_balance_paise::text AS opening_statement_balance_paise,
            books_balance_at_start_paise::text AS books_balance_at_start_paise,
            opening_difference_paise::text AS opening_difference_paise,
            created_at, updated_at
     FROM accounting_bank_account_settings
     WHERE user_id = $1 AND account_id = $2
     LIMIT 1`,
    [userId, accountId]
  );
  const row = res.rows[0] as
    | {
        id: string;
        account_id: string;
        start_date: string;
        opening_statement_balance_paise: string;
        books_balance_at_start_paise: string;
        opening_difference_paise: string;
      }
    | undefined;
  if (!row) return null;

  const openStmt = Number(row.opening_statement_balance_paise);
  const booksStart = Number(row.books_balance_at_start_paise);
  const diff = Number(row.opening_difference_paise);

  return {
    id: row.id,
    accountId: row.account_id,
    startDate: row.start_date.slice(0, 10),
    openingStatementBalancePaise: openStmt,
    openingStatementBalance: fromPaise(openStmt),
    booksBalanceAtStartPaise: booksStart,
    booksBalanceAtStart: fromPaise(booksStart),
    openingDifferencePaise: diff,
    openingDifference: fromPaise(diff),
  };
}

export async function upsertBankAccountSettings(
  userId: string,
  accountId: string,
  params: {
    startDate: string;
    openingStatementBalancePaise: number;
    isOwner: boolean;
    audit?: AuditContext | null;
  }
) {
  return withTransaction(async (client) => {
    await requireBankOrUpiAccount(userId, accountId, client);

    const existing = await client.query<{ id: string }>(
      `SELECT id FROM accounting_bank_account_settings
       WHERE user_id = $1 AND account_id = $2 LIMIT 1`,
      [userId, accountId]
    );

    const beforeFullRes = await client.query<Record<string, unknown>>(
      `SELECT * FROM accounting_bank_account_settings
       WHERE user_id = $1 AND account_id = $2 LIMIT 1`,
      [userId, accountId]
    );
    const beforeRow = beforeFullRes.rows[0] ?? null;
    if (existing.rows[0]) {
      const reconCheck = await client.query<{ id: string }>(
        `SELECT id FROM accounting_bank_reconciliations
         WHERE user_id = $1 AND account_id = $2 AND status = 'completed' LIMIT 1`,
        [userId, accountId]
      );
      if (reconCheck.rows[0]) {
        throw new BankError(
          "Start settings cannot be changed while completed reconciliations exist.",
          409
        );
      }

      const dataCheck = await client.query<{ has_data: boolean }>(
        `SELECT (
           EXISTS (SELECT 1 FROM accounting_bank_imports WHERE user_id = $1 AND account_id = $2 AND deleted_at IS NULL)
           OR EXISTS (SELECT 1 FROM accounting_bank_matches WHERE user_id = $1 AND account_id = $2 AND removed_at IS NULL)
         ) AS has_data`,
        [userId, accountId]
      );
      if (dataCheck.rows[0]?.has_data && !params.isOwner) {
        throw new BankError(
          "Only the owner can change start settings after imports or matches exist.",
          403
        );
      }
    }

    const booksRes = await client.query<{ bal_paise: string }>(
      `SELECT COALESCE(SUM(l.debit_paise - l.credit_paise), 0)::bigint::text AS bal_paise
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
       WHERE l.user_id = $1
         AND l.account_id = $2
         AND e.entry_date <= $3::date`,
      [userId, accountId, params.startDate]
    );
    const booksStartPaise = Number(booksRes.rows[0]?.bal_paise || 0);
    const diffPaise = params.openingStatementBalancePaise - booksStartPaise;

    const saved = await client.query<{
      id: string;
      account_id: string;
      start_date: string;
      opening_statement_balance_paise: string;
      books_balance_at_start_paise: string;
      opening_difference_paise: string;
    }>(
      `INSERT INTO accounting_bank_account_settings (
         user_id, account_id, start_date,
         opening_statement_balance_paise, books_balance_at_start_paise, opening_difference_paise
       )
       VALUES ($1, $2, $3::date, $4, $5, $6)
       ON CONFLICT (user_id, account_id) DO UPDATE SET
         start_date = EXCLUDED.start_date,
         opening_statement_balance_paise = EXCLUDED.opening_statement_balance_paise,
         books_balance_at_start_paise = EXCLUDED.books_balance_at_start_paise,
         opening_difference_paise = EXCLUDED.opening_difference_paise,
         updated_at = NOW()
       RETURNING id, account_id, start_date::text AS start_date,
                 opening_statement_balance_paise::text AS opening_statement_balance_paise,
                 books_balance_at_start_paise::text AS books_balance_at_start_paise,
                 opening_difference_paise::text AS opening_difference_paise`,
      [
        userId,
        accountId,
        params.startDate,
        params.openingStatementBalancePaise,
        booksStartPaise,
        diffPaise,
      ]
    );

    const r = saved.rows[0];
    await recordAudit(client, { userId, actor: params.audit ?? null, action: "bank.settings_changed", entityType: "bank_account_settings", entityId: r.id, before: beforeRow ? { ...beforeRow } : null, after: { ...r } });
    return {
      id: r.id,
      accountId: r.account_id,
      startDate: r.start_date.slice(0, 10),
      openingStatementBalancePaise: Number(r.opening_statement_balance_paise),
      openingStatementBalance: fromPaise(Number(r.opening_statement_balance_paise)),
      booksBalanceAtStartPaise: Number(r.books_balance_at_start_paise),
      booksBalanceAtStart: fromPaise(Number(r.books_balance_at_start_paise)),
      openingDifferencePaise: Number(r.opening_difference_paise),
      openingDifference: fromPaise(Number(r.opening_difference_paise)),
    };
  });
}

export async function previewBankCsvImport(
  userId: string,
  accountId: string,
  params: { csvText: string; mapping?: BankCsvMapping }
) {
  await requireBankOrUpiAccount(userId, accountId);

  const lastImportRes = await query<{ mapping: BankCsvMapping }>(
    `SELECT mapping FROM accounting_bank_imports
     WHERE user_id = $1 AND account_id = $2 AND deleted_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    [userId, accountId]
  );

  const matrix = parseCsvText(params.csvText);
  if (matrix.length < 2) {
    throw new BankError("CSV must include a header row and at least one data row", 400);
  }
  const headers = matrix[0].map((h) => h.trim());
  const effectiveMapping =
    params.mapping ||
    (lastImportRes.rows[0]?.mapping &&
    headers.includes(lastImportRes.rows[0].mapping.dateColumn)
      ? lastImportRes.rows[0].mapping
      : suggestCsvMapping(headers));

  const parsed = parseBankCsvForImport({
    csvText: params.csvText,
    mapping: effectiveMapping,
    accountId,
  });

  return {
    headers: parsed.headers,
    suggestedMapping: effectiveMapping,
    totalRows: parsed.totalRows,
    skippedZeroCount: parsed.skippedZeroCount,
    previewRows: parsed.parsedRows.slice(0, 20).map((r) => ({
      rowNumber: r.rowNumber,
      lineDate: r.lineDate,
      description: r.description,
      reference: r.reference,
      amountPaise: r.amountPaise,
      amount: fromPaise(r.amountPaise),
      balanceAfter: r.balanceAfterPaise !== null ? fromPaise(r.balanceAfterPaise) : null,
    })),
    errors: parsed.errors,
    warnings: parsed.warnings,
  };
}

export async function confirmBankCsvImport(
  userId: string,
  accountId: string,
  params: {
    fileName: string;
    csvText: string;
    mapping: BankCsvMapping;
    createdBy: string;
    audit?: AuditContext | null;
  }
): Promise<{
  ok: true;
  importId: string;
  rowCount: number;
  importedCount: number;
  duplicateCount: number;
  skippedCount: number;
  warnings: BankImportWarning[];
} | {
  ok: false;
  errors: BankImportError[];
  warnings: BankImportWarning[];
}> {
  const parsed = parseBankCsvForImport({
    csvText: params.csvText,
    mapping: params.mapping,
    accountId,
  });

  if (parsed.errors.length > 0) {
    return {
      ok: false,
      errors: parsed.errors,
      warnings: parsed.warnings,
    };
  }

  return withTransaction(async (client) => {
    await requireBankOrUpiAccount(userId, accountId, client);

    const settings = await getBankAccountSettings(userId, accountId, client);
    if (!settings) {
      throw new BankError(
        "Set up bank reconciliation start date and opening balance first.",
        400
      );
    }

    const lastReconRes = await client.query<{ statement_end_date: string }>(
      `SELECT statement_end_date::text AS statement_end_date
       FROM accounting_bank_reconciliations
       WHERE user_id = $1 AND account_id = $2 AND status = 'completed'
       ORDER BY statement_end_date DESC
       LIMIT 1`,
      [userId, accountId]
    );
    const lastReconciledEndDate = lastReconRes.rows[0]?.statement_end_date?.slice(0, 10) || null;

    // Fetch existing (dedupe_hash, occurrence) keys for this account
    const uniqueHashes = Array.from(
      new Set(parsed.parsedRows.map((r) => r.dedupeHash))
    );
    const existingSet = new Set<string>();
    if (uniqueHashes.length > 0) {
      const exRes = await client.query<{ dedupe_hash: string; occurrence: number }>(
        `SELECT dedupe_hash, occurrence
         FROM accounting_bank_statement_lines
         WHERE user_id = $1 AND account_id = $2
           AND dedupe_hash = ANY($3::text[])
           AND deleted_at IS NULL`,
        [userId, accountId, uniqueHashes]
      );
      for (const row of exRes.rows) {
        existingSet.add(`${row.dedupe_hash}:${row.occurrence}`);
      }
    }

    let duplicateCount = 0;
    let skippedCount = parsed.skippedZeroCount;
    const toInsert: typeof parsed.parsedRows = [];
    let dateFrom: string | null = null;
    let dateTo: string | null = null;

    for (const row of parsed.parsedRows) {
      if (row.lineDate <= settings.startDate) {
        skippedCount += 1;
        continue;
      }
      const key = `${row.dedupeHash}:${row.occurrenceInFile}`;
      if (existingSet.has(key)) {
        duplicateCount += 1;
        continue;
      }
      if (lastReconciledEndDate && row.lineDate <= lastReconciledEndDate) {
        throw new BankError("This line falls in a reconciled period.", 409);
      }
      toInsert.push(row);
      if (!dateFrom || row.lineDate < dateFrom) dateFrom = row.lineDate;
      if (!dateTo || row.lineDate > dateTo) dateTo = row.lineDate;
    }

    const impRes = await client.query<{ id: string }>(
      `INSERT INTO accounting_bank_imports (
         user_id, account_id, file_name, row_count, imported_count,
         duplicate_count, skipped_count, date_from, date_to, mapping, created_by
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date, $9::date, $10::jsonb, $11)
       RETURNING id`,
      [
        userId,
        accountId,
        params.fileName || "statement.csv",
        parsed.totalRows,
        toInsert.length,
        duplicateCount,
        skippedCount,
        dateFrom,
        dateTo,
        JSON.stringify(params.mapping),
        params.createdBy,
      ]
    );
    const importId = impRes.rows[0].id;

    // Single UNNEST insert for all statement lines
    if (toInsert.length > 0) {
      await client.query(
        `INSERT INTO accounting_bank_statement_lines (
           user_id, account_id, import_id, line_no, line_date,
           description, reference, amount_paise, balance_after_paise,
           dedupe_hash, occurrence
         )
         SELECT $1::uuid, $2::uuid, $3::uuid, t.line_no, t.line_date,
                t.description, t.reference, t.amount_paise, t.balance_after_paise,
                t.dedupe_hash, t.occurrence
         FROM UNNEST(
           $4::int[],
           $5::date[],
           $6::text[],
           $7::text[],
           $8::bigint[],
           $9::bigint[],
           $10::text[],
           $11::int[]
         ) AS t(line_no, line_date, description, reference, amount_paise, balance_after_paise, dedupe_hash, occurrence)`,
        [
          userId,
          accountId,
          importId,
          toInsert.map((r) => r.lineNo),
          toInsert.map((r) => r.lineDate),
          toInsert.map((r) => r.description),
          toInsert.map((r) => r.reference),
          toInsert.map((r) => r.amountPaise),
          toInsert.map((r) => r.balanceAfterPaise),
          toInsert.map((r) => r.dedupeHash),
          toInsert.map((r) => r.occurrenceInFile),
        ]
      );
    }

    await recordAudit(client, { userId, actor: params.audit ?? null, action: "bank.import_confirmed", entityType: "bank_import", entityId: importId, summary: `${params.fileName || "statement.csv"} imported: ${toInsert.length} lines (${duplicateCount} duplicates skipped)`, after: { file_name: params.fileName || "statement.csv", row_count: parsed.totalRows, imported_count: toInsert.length, duplicate_count: duplicateCount, skipped_count: skippedCount, date_from: dateFrom, date_to: dateTo }, related: { account_id: accountId } });
    return {
      ok: true as const,
      importId,
      rowCount: parsed.totalRows,
      importedCount: toInsert.length,
      duplicateCount,
      skippedCount,
      warnings: parsed.warnings,
    };
  });
}

export async function undoBankImport(
  userId: string,
  accountId: string,
  importId: string,
  audit?: AuditContext | null
) {
  return withTransaction(async (client) => {
    await requireBankOrUpiAccount(userId, accountId, client);

    const impRes = await client.query<Record<string, unknown> & { id: string }>(
      `SELECT * FROM accounting_bank_imports
       WHERE id = $1 AND user_id = $2 AND account_id = $3 AND deleted_at IS NULL
       FOR UPDATE`,
      [importId, userId, accountId]
    );
    if (!impRes.rows[0]) {
      throw new BankError("Import not found", 404);
    }

    const usedRes = await client.query<{ id: string }>(
      `SELECT id FROM accounting_bank_statement_lines
       WHERE import_id = $1 AND deleted_at IS NULL
         AND (match_id IS NOT NULL OR reconciliation_id IS NOT NULL)
       LIMIT 1`,
      [importId]
    );
    if (usedRes.rows[0]) {
      throw new BankError(
        "Cannot undo import because one or more lines are already matched or reconciled.",
        409
      );
    }

    await client.query(
      `UPDATE accounting_bank_statement_lines
       SET deleted_at = NOW()
       WHERE import_id = $1 AND deleted_at IS NULL`,
      [importId]
    );
    await client.query(
      `UPDATE accounting_bank_imports
       SET deleted_at = NOW()
       WHERE id = $1`,
      [importId]
    );
    await recordAudit(client, { userId, actor: audit ?? null, action: "bank.import_undone", entityType: "bank_import", entityId: importId, before: { ...impRes.rows[0] }, summary: "Bank import undone" });

    return { ok: true as const };
  });
}
