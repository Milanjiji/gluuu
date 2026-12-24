import type { PoolClient, QueryResult, QueryResultRow } from "pg";
import {
  getAccountBySystemKey,
  type AccountType,
  type SystemAccountKey,
} from "@/lib/accounting/chart";
import { fromPaise, sumPaise } from "@/lib/accounting/money";
import { query } from "@/lib/db";

export const LEDGER_SOURCE_TYPES = [
  "manual",
  "invoice",
  "payment",
  "expense",
  "transfer",
  "opening_balance",
  "reversal",
  "bill",
  "credit_note",
  "vendor_credit",
  "adjustment",
  "cogs",
  "stock_adjustment",
  "opening_stock",
  "stock_return",
  "grn",
  "pos_staff_change",
] as const;

export type LedgerSourceType = (typeof LEDGER_SOURCE_TYPES)[number];

export const VOUCHER_TYPES = [
  "sales",
  "receipt",
  "payment",
  "purchase",
  "contra",
  "journal",
  "credit_note",
  "debit_note",
] as const;

export type VoucherType = (typeof VOUCHER_TYPES)[number];

export function deriveVoucherType(
  sourceType: LedgerSourceType,
  direction?: "received" | "paid"
): VoucherType {
  switch (sourceType) {
    case "invoice":
      return "sales";
    case "payment":
      return direction === "paid" ? "payment" : "receipt";
    case "transfer":
      return "contra";
    case "bill":
      return "purchase";
    case "credit_note":
      return "credit_note";
    case "vendor_credit":
      return "debit_note";
    case "manual":
    default:
      return "journal";
  }
}

export class LedgerImbalanceError extends Error {
  public readonly debitPaise: number;
  public readonly creditPaise: number;
  public readonly differencePaise: number;

  constructor(debitPaise: number, creditPaise: number) {
    const diff = debitPaise - creditPaise;
    super(
      `Ledger entry is unbalanced: debits ₹${fromPaise(debitPaise)} ≠ credits ₹${fromPaise(creditPaise)} (difference ₹${fromPaise(Math.abs(diff))})`
    );
    this.name = "LedgerImbalanceError";
    this.debitPaise = debitPaise;
    this.creditPaise = creditPaise;
    this.differencePaise = diff;
  }
}

export class PeriodLockedError extends Error {
  public readonly lockDate: string;
  public readonly entryDate: string;

  constructor(lockDate: string, entryDate: string) {
    super(`This date is locked. Books are closed up to ${lockDate}.`);
    this.name = "PeriodLockedError";
    this.lockDate = lockDate;
    this.entryDate = entryDate;
  }
}

export class LedgerValidationError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "LedgerValidationError";
    this.statusCode = statusCode;
  }
}

export interface PostLineInput {
  accountId?: string;
  systemKey?: SystemAccountKey;
  debitPaise?: number;
  creditPaise?: number;
  contactId?: string | null;
  narration?: string | null;
}

export interface PostEntryInput {
  userId: string;
  entryDate: string;
  narration: string;
  sourceType: LedgerSourceType;
  voucherType?: VoucherType;
  isReversal?: boolean;
  sourceId?: string | null;
  reversesEntryId?: string | null;
  createdBy?: string | null;
  lines: PostLineInput[];
}

interface ResolvedLine {
  accountId: string;
  debitPaise: number;
  creditPaise: number;
  contactId: string | null;
  narration: string | null;
}

function runQuery<T extends QueryResultRow>(
  client: PoolClient | undefined,
  text: string,
  params: unknown[]
): Promise<QueryResult<T>> {
  if (client) return client.query<T>(text, params);
  return query<T>(text, params);
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export async function isPeriodLocked(
  userId: string,
  date: string,
  client?: PoolClient
): Promise<{ locked: boolean; lockDate: string | null }> {
  if (!DATE_REGEX.test(date)) {
    throw new LedgerValidationError("Invalid date format (expected YYYY-MM-DD)");
  }
  const res = await runQuery<{ lock_date: string | null }>(
    client,
    `SELECT lock_date::text AS lock_date
     FROM accounting_settings
     WHERE user_id = $1 AND deleted_at IS NULL
     LIMIT 1`,
    [userId]
  );
  const rawLock = res.rows[0]?.lock_date?.slice(0, 10) || null;
  if (!rawLock) return { locked: false, lockDate: null };
  return { locked: date <= rawLock, lockDate: rawLock };
}

/**
 * Post an immutable, balanced double-entry journal entry inside an open transaction.
 * Never opens its own transaction; caller must pass `client` from `withTransaction`.
 */
export async function postEntry(
  client: PoolClient,
  input: PostEntryInput
): Promise<string> {
  if (!DATE_REGEX.test(input.entryDate)) {
    throw new LedgerValidationError("entryDate must be YYYY-MM-DD");
  }
  const narration = input.narration.trim();
  if (!narration) {
    throw new LedgerValidationError("Narration is required");
  }
  if (!Array.isArray(input.lines) || input.lines.length < 2) {
    throw new LedgerValidationError("Ledger entry must have at least 2 lines");
  }

  // Ensure settings row exists and lock it FOR UPDATE to serialize lock_date & entry_number
  await client.query(
    `INSERT INTO accounting_settings (user_id)
     VALUES ($1)
     ON CONFLICT (user_id) DO NOTHING`,
    [input.userId]
  );

  const settingsRes = await client.query<{ lock_date: string | null }>(
    `SELECT lock_date::text AS lock_date
     FROM accounting_settings
     WHERE user_id = $1
     FOR UPDATE`,
    [input.userId]
  );
  const lockDate = settingsRes.rows[0]?.lock_date?.slice(0, 10) || null;
  if (lockDate && input.entryDate <= lockDate) {
    throw new PeriodLockedError(lockDate, input.entryDate);
  }

  const resolvedLines: ResolvedLine[] = [];
  const debits: number[] = [];
  const credits: number[] = [];

  for (let idx = 0; idx < input.lines.length; idx++) {
    const line = input.lines[idx];
    const debit = line.debitPaise ?? 0;
    const credit = line.creditPaise ?? 0;

    if (!Number.isInteger(debit) || !Number.isSafeInteger(debit) || debit < 0) {
      throw new LedgerValidationError(`Line ${idx + 1}: debitPaise must be a non-negative integer`);
    }
    if (!Number.isInteger(credit) || !Number.isSafeInteger(credit) || credit < 0) {
      throw new LedgerValidationError(`Line ${idx + 1}: creditPaise must be a non-negative integer`);
    }
    if ((debit > 0 && credit > 0) || (debit === 0 && credit === 0)) {
      throw new LedgerValidationError(
        `Line ${idx + 1}: exactly one of debitPaise or creditPaise must be greater than 0`
      );
    }

    let accountId = line.accountId;
    if (!accountId && line.systemKey) {
      const sysAcc = await getAccountBySystemKey(input.userId, line.systemKey, client);
      accountId = sysAcc.id;
    }
    if (!accountId) {
      throw new LedgerValidationError(`Line ${idx + 1}: accountId or systemKey is required`);
    }

    debits.push(debit);
    credits.push(credit);
    resolvedLines.push({
      accountId,
      debitPaise: debit,
      creditPaise: credit,
      contactId: line.contactId ?? null,
      narration: line.narration?.trim() || null,
    });
  }

  const totalDebit = sumPaise(debits);
  const totalCredit = sumPaise(credits);
  if (totalDebit !== totalCredit) {
    throw new LedgerImbalanceError(totalDebit, totalCredit);
  }

  // Verify every account belongs to user and is active
  const uniqueAccountIds = Array.from(new Set(resolvedLines.map((l) => l.accountId)));
  const accRes = await client.query<{ id: string; is_active: boolean }>(
    `SELECT id, is_active
     FROM accounting_accounts
     WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
    [uniqueAccountIds, input.userId]
  );
  const accMap = new Map(accRes.rows.map((r) => [r.id, r]));
  for (const accId of uniqueAccountIds) {
    const found = accMap.get(accId);
    if (!found) {
      throw new LedgerValidationError("Account not found", 404);
    }
    if (!found.is_active) {
      throw new LedgerValidationError("Cannot post to an inactive account", 400);
    }
  }

  // Assign next per-user running entry_number under the settings FOR UPDATE lock
  const maxRes = await client.query<{ max_num: string | number }>(
    `SELECT COALESCE(MAX(entry_number), 0)::bigint AS max_num
     FROM accounting_ledger_entries
     WHERE user_id = $1`,
    [input.userId]
  );
  const nextNumber = (BigInt(maxRes.rows[0]?.max_num ?? 0) + BigInt(1)).toString();

  const voucherType = input.voucherType ?? deriveVoucherType(input.sourceType);

  const entryRes = await client.query<{ id: string }>(
    `INSERT INTO accounting_ledger_entries (
       user_id, entry_number, entry_date, narration, source_type, voucher_type,
       is_reversal, source_id, reverses_entry_id, created_by
     )
     VALUES ($1, $2::bigint, $3::date, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id`,
    [
      input.userId,
      nextNumber,
      input.entryDate,
      narration,
      input.sourceType,
      voucherType,
      Boolean(input.isReversal),
      input.sourceId ?? null,
      input.reversesEntryId ?? null,
      input.createdBy ?? null,
    ]
  );
  const entryId = entryRes.rows[0].id;

  // Multi-row insert for all lines
  const accountIds = resolvedLines.map((l) => l.accountId);
  const debitList = resolvedLines.map((l) => String(l.debitPaise));
  const creditList = resolvedLines.map((l) => String(l.creditPaise));
  const narrations = resolvedLines.map((l) => l.narration);
  const contactIds = resolvedLines.map((l) => l.contactId);

  await client.query(
    `INSERT INTO accounting_ledger_lines (
       entry_id, user_id, account_id, debit_paise, credit_paise, line_narration, contact_id
     )
     SELECT $1::uuid, $2::uuid, t.account_id, t.debit_paise, t.credit_paise, t.line_narration, t.contact_id
     FROM UNNEST($3::uuid[], $4::bigint[], $5::bigint[], $6::text[], $7::uuid[])
       AS t(account_id, debit_paise, credit_paise, line_narration, contact_id)`,
    [entryId, input.userId, accountIds, debitList, creditList, narrations, contactIds]
  );

  return entryId;
}

export async function reverseEntry(
  client: PoolClient,
  params: {
    userId: string;
    entryId: string;
    entryDate?: string;
    narration?: string;
    createdBy?: string | null;
  }
): Promise<string> {
  const origRes = await client.query<{
    id: string;
    entry_number: string;
    entry_date: string;
    narration: string;
    source_type: LedgerSourceType;
    voucher_type: VoucherType;
    source_id: string | null;
    reversed_by_entry_id: string | null;
  }>(
    `SELECT id, entry_number::text, entry_date::text AS entry_date, narration,
            source_type, voucher_type, source_id, reversed_by_entry_id
     FROM accounting_ledger_entries
     WHERE id = $1 AND user_id = $2
     FOR UPDATE`,
    [params.entryId, params.userId]
  );
  const orig = origRes.rows[0];
  if (!orig) {
    throw new LedgerValidationError("Ledger entry not found", 404);
  }
  if (orig.reversed_by_entry_id) {
    throw new LedgerValidationError("Ledger entry has already been reversed", 409);
  }

  const linesRes = await client.query<{
    account_id: string;
    debit_paise: string | number;
    credit_paise: string | number;
    line_narration: string | null;
    contact_id: string | null;
  }>(
    `SELECT account_id, debit_paise, credit_paise, line_narration, contact_id
     FROM accounting_ledger_lines
     WHERE entry_id = $1 AND user_id = $2`,
    [orig.id, params.userId]
  );

  const reversalDate =
    params.entryDate || new Date().toISOString().slice(0, 10);
  const reversalNarration =
    params.narration?.trim() || `Reversal of #${orig.entry_number}: ${orig.narration}`;

  const flippedLines: PostLineInput[] = linesRes.rows.map((l) => ({
    accountId: l.account_id,
    debitPaise: Number(l.credit_paise),
    creditPaise: Number(l.debit_paise),
    contactId: l.contact_id,
    narration: l.line_narration,
  }));

  const reversalId = await postEntry(client, {
    userId: params.userId,
    entryDate: reversalDate,
    narration: reversalNarration,
    sourceType: "reversal",
    voucherType: orig.voucher_type,
    isReversal: true,
    sourceId: orig.source_id,
    reversesEntryId: orig.id,
    createdBy: params.createdBy ?? null,
    lines: flippedLines,
  });

  await client.query(
    `UPDATE accounting_ledger_entries
     SET reversed_by_entry_id = $1
     WHERE id = $2 AND user_id = $3`,
    [reversalId, orig.id, params.userId]
  );

  return reversalId;
}

export async function repostSource(
  client: PoolClient,
  params: {
    userId: string;
    sourceType: LedgerSourceType;
    sourceId: string;
    newPosting: Omit<PostEntryInput, "userId" | "sourceType" | "sourceId"> | null;
    reversalDate?: string;
  }
): Promise<string | null> {
  const liveRes = await client.query<{ id: string }>(
    `SELECT id
     FROM accounting_ledger_entries
     WHERE user_id = $1
       AND source_type = $2
       AND source_id = $3
       AND reversed_by_entry_id IS NULL
     ORDER BY entry_number ASC`,
    [params.userId, params.sourceType, params.sourceId]
  );

  for (const row of liveRes.rows) {
    await reverseEntry(client, {
      userId: params.userId,
      entryId: row.id,
      entryDate: params.reversalDate ?? params.newPosting?.entryDate,
      createdBy: params.newPosting?.createdBy ?? null,
    });
  }

  if (!params.newPosting) {
    return null;
  }

  return postEntry(client, {
    ...params.newPosting,
    userId: params.userId,
    sourceType: params.sourceType,
    sourceId: params.sourceId,
  });
}

export async function getAccountBalancePaise(
  userId: string,
  accountId: string,
  options?: { asOf?: string; client?: PoolClient }
): Promise<{ debitPaise: number; creditPaise: number; netPaise: number }> {
  const conditions = ["l.user_id = $1", "l.account_id = $2"];
  const params: unknown[] = [userId, accountId];

  if (options?.asOf) {
    if (!DATE_REGEX.test(options.asOf)) {
      throw new LedgerValidationError("Invalid asOf date (expected YYYY-MM-DD)");
    }
    params.push(options.asOf);
    conditions.push(`e.entry_date <= $${params.length}::date`);
  }

  const res = await runQuery<{
    debit_total: string | number;
    credit_total: string | number;
  }>(
    options?.client,
    `SELECT
       COALESCE(SUM(l.debit_paise), 0)::bigint AS debit_total,
       COALESCE(SUM(l.credit_paise), 0)::bigint AS credit_total
     FROM accounting_ledger_lines l
     INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
     WHERE ${conditions.join(" AND ")}`,
    params
  );

  const debitPaise = Number(res.rows[0]?.debit_total ?? 0);
  const creditPaise = Number(res.rows[0]?.credit_total ?? 0);
  return {
    debitPaise,
    creditPaise,
    netPaise: debitPaise - creditPaise,
  };
}

export interface LedgerTrialBalanceRow {
  accountId: string;
  code: string;
  name: string;
  type: AccountType;
  debitPaise: number;
  creditPaise: number;
  balancePaise: number;
}

export async function getTrialBalanceFromLedger(
  userId: string,
  options?: { asOf?: string }
): Promise<{
  asof: string;
  rows: LedgerTrialBalanceRow[];
  totals: { debitPaise: number; creditPaise: number };
  differencePaise: number;
  balanced: boolean;
}> {
  const asof = options?.asOf || new Date().toISOString().slice(0, 10);
  if (!DATE_REGEX.test(asof)) {
    throw new LedgerValidationError("Invalid asOf date (expected YYYY-MM-DD)");
  }

  const filteredRes = await query<{
    account_id: string;
    code: string;
    name: string;
    type: AccountType;
    debit_total: string | number;
    credit_total: string | number;
  }>(
    `SELECT
       a.id AS account_id,
       a.code,
       a.name,
       a.type,
       COALESCE(SUM(l.debit_paise), 0)::bigint AS debit_total,
       COALESCE(SUM(l.credit_paise), 0)::bigint AS credit_total
     FROM accounting_accounts a
     INNER JOIN accounting_ledger_lines l
       ON l.account_id = a.id AND l.user_id = a.user_id
     INNER JOIN accounting_ledger_entries e
       ON e.id = l.entry_id AND e.entry_date <= $2::date
     WHERE a.user_id = $1
       AND a.deleted_at IS NULL
     GROUP BY a.id, a.code, a.name, a.type
     ORDER BY a.code ASC`,
    [userId, asof]
  );

  const rows: LedgerTrialBalanceRow[] = filteredRes.rows.map((r) => {
    const debitPaise = Number(r.debit_total);
    const creditPaise = Number(r.credit_total);
    return {
      accountId: r.account_id,
      code: r.code,
      name: r.name,
      type: r.type,
      debitPaise,
      creditPaise,
      balancePaise: debitPaise - creditPaise,
    };
  });

  const totalDebit = sumPaise(rows.map((r) => r.debitPaise));
  const totalCredit = sumPaise(rows.map((r) => r.creditPaise));
  const differencePaise = totalDebit - totalCredit;

  return {
    asof,
    rows,
    totals: { debitPaise: totalDebit, creditPaise: totalCredit },
    differencePaise,
    balanced: totalDebit === totalCredit,
  };
}
