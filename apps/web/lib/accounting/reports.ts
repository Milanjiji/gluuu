import type { AccountType } from "@/lib/accounting/chart";
import { getAccountBySystemKey, SYSTEM_KEYS } from "@/lib/accounting/chart";
import {
  getAccountBalancePaise,
  VOUCHER_TYPES,
  type VoucherType,
} from "@/lib/accounting/ledger";
import { fromPaise, mulPaise, sumPaise, toPaise } from "@/lib/accounting/money";
import { fromMilliQty } from "@/lib/accounting/stock";
import {
  replayMovements,
  type ReplayMovementInput,
} from "@/lib/accounting/valuation";
import { query } from "@/lib/db";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_YEARS = 5;

export class ReportValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "ReportValidationError";
    this.status = status;
  }
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Validates that `value` is a real calendar date in YYYY-MM-DD format.
 */
export function parseValidDate(value: string, label = "date"): string {
  const trimmed = value.trim();
  if (!DATE_REGEX.test(trimmed)) {
    throw new ReportValidationError(`Invalid ${label}: expected YYYY-MM-DD`);
  }
  const [yStr, mStr, dStr] = trimmed.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() + 1 !== m ||
    dt.getUTCDate() !== d
  ) {
    throw new ReportValidationError(`Invalid ${label}: not a real calendar date`);
  }
  return trimmed;
}

/**
 * Validates `from <= to` and that the span does not exceed 5 years.
 */
export function validateDateRange(from: string, to: string): { from: string; to: string } {
  const validFrom = parseValidDate(from, "from date");
  const validTo = parseValidDate(to, "to date");
  if (validFrom > validTo) {
    throw new ReportValidationError("from date must be on or before to date");
  }
  const [fy, fm, fd] = validFrom.split("-").map(Number);
  const [ty, tm, td] = validTo.split("-").map(Number);
  const maxEnd = Date.UTC(fy + MAX_RANGE_YEARS, fm - 1, fd);
  const actualEnd = Date.UTC(ty, tm - 1, td);
  if (actualEnd > maxEnd) {
    throw new ReportValidationError(
      `Date range cannot exceed ${MAX_RANGE_YEARS} years`
    );
  }
  return { from: validFrom, to: validTo };
}

export function getCurrentFinancialYearRange(
  financialYearStartMonth: number,
  referenceDate = todayIsoDate()
): { from: string; to: string } {
  const startMonth = Math.min(12, Math.max(1, Math.trunc(financialYearStartMonth || 4)));
  const [year, month] = referenceDate.split("-").map(Number);
  const fyStartYear = month >= startMonth ? year : year - 1;
  const from = `${fyStartYear}-${String(startMonth).padStart(2, "0")}-01`;
  // End is last day of month before startMonth in fyStartYear + 1
  const endDt = new Date(Date.UTC(fyStartYear + 1, startMonth - 1, 0));
  const to = endDt.toISOString().slice(0, 10);
  return { from, to };
}

export interface TrialBalanceRow {
  accountId: string;
  code: string;
  name: string;
  type: AccountType;
  debitPaise: number;
  creditPaise: number;
  debit: string;
  credit: string;
  closingBalancePaise: number;
  closingBalance: string;
  closingSide: "Dr" | "Cr";
  openingDebitPaise?: number;
  openingCreditPaise?: number;
  openingBalancePaise?: number;
  openingBalance?: string;
  openingSide?: "Dr" | "Cr";
  periodDebitPaise?: number;
  periodCreditPaise?: number;
  periodDebit?: string;
  periodCredit?: string;
}

export interface TrialBalanceResult {
  asof: string;
  from: string | null;
  rows: TrialBalanceRow[];
  totals: {
    debitPaise: number;
    creditPaise: number;
    debit: string;
    credit: string;
    openingDebitPaise?: number;
    openingCreditPaise?: number;
    openingDebit?: string;
    openingCredit?: string;
    periodDebitPaise?: number;
    periodCreditPaise?: number;
    periodDebit?: string;
    periodCredit?: string;
  };
  differencePaise: number;
  difference: string;
  balanced: boolean;
}

export async function getTrialBalance(
  userId: string,
  options?: { asOf?: string; from?: string }
): Promise<TrialBalanceResult> {
  const asof = parseValidDate(options?.asOf || todayIsoDate(), "asOf date");
  let from: string | null = null;
  if (options?.from) {
    const range = validateDateRange(options.from, asof);
    from = range.from;
  }

  const res = await query<{
    account_id: string;
    code: string;
    name: string;
    type: AccountType;
    is_active: boolean;
    debit_total: string | number;
    credit_total: string | number;
    opening_debit_total: string | number;
    opening_credit_total: string | number;
    period_debit_total: string | number;
    period_credit_total: string | number;
  }>(
    `SELECT
       a.id AS account_id,
       a.code,
       a.name,
       a.type,
       a.is_active,
       COALESCE(SUM(l.debit_paise), 0)::bigint AS debit_total,
       COALESCE(SUM(l.credit_paise), 0)::bigint AS credit_total,
       COALESCE(SUM(CASE WHEN $3::date IS NOT NULL AND e.entry_date < $3::date THEN l.debit_paise ELSE 0 END), 0)::bigint AS opening_debit_total,
       COALESCE(SUM(CASE WHEN $3::date IS NOT NULL AND e.entry_date < $3::date THEN l.credit_paise ELSE 0 END), 0)::bigint AS opening_credit_total,
       COALESCE(SUM(CASE WHEN $3::date IS NULL OR e.entry_date >= $3::date THEN l.debit_paise ELSE 0 END), 0)::bigint AS period_debit_total,
       COALESCE(SUM(CASE WHEN $3::date IS NULL OR e.entry_date >= $3::date THEN l.credit_paise ELSE 0 END), 0)::bigint AS period_credit_total
     FROM accounting_accounts a
     INNER JOIN accounting_ledger_lines l
       ON l.account_id = a.id AND l.user_id = a.user_id
     INNER JOIN accounting_ledger_entries e
       ON e.id = l.entry_id AND e.entry_date <= $2::date
     WHERE a.user_id = $1
       AND a.deleted_at IS NULL
     GROUP BY a.id, a.code, a.name, a.type, a.is_active
     HAVING (SUM(l.debit_paise) > 0 OR SUM(l.credit_paise) > 0)
        AND (a.is_active = TRUE OR SUM(l.debit_paise) <> SUM(l.credit_paise))
     ORDER BY a.code ASC`,
    [userId, asof, from]
  );

  const rows: TrialBalanceRow[] = res.rows.map((r) => {
    const debitPaise = Number(r.debit_total);
    const creditPaise = Number(r.credit_total);
    const net = debitPaise - creditPaise;
    const closingBalancePaise = Math.abs(net);
    const closingSide: "Dr" | "Cr" = net >= 0 ? "Dr" : "Cr";

    const row: TrialBalanceRow = {
      accountId: r.account_id,
      code: r.code,
      name: r.name,
      type: r.type,
      debitPaise,
      creditPaise,
      debit: fromPaise(debitPaise),
      credit: fromPaise(creditPaise),
      closingBalancePaise,
      closingBalance: fromPaise(closingBalancePaise),
      closingSide,
    };

    if (from !== null) {
      const openingDebitPaise = Number(r.opening_debit_total);
      const openingCreditPaise = Number(r.opening_credit_total);
      const openNet = openingDebitPaise - openingCreditPaise;
      const openingBalancePaise = Math.abs(openNet);
      const openingSide: "Dr" | "Cr" = openNet >= 0 ? "Dr" : "Cr";
      const periodDebitPaise = Number(r.period_debit_total);
      const periodCreditPaise = Number(r.period_credit_total);

      row.openingDebitPaise = openingDebitPaise;
      row.openingCreditPaise = openingCreditPaise;
      row.openingBalancePaise = openingBalancePaise;
      row.openingBalance = fromPaise(openingBalancePaise);
      row.openingSide = openingSide;
      row.periodDebitPaise = periodDebitPaise;
      row.periodCreditPaise = periodCreditPaise;
      row.periodDebit = fromPaise(periodDebitPaise);
      row.periodCredit = fromPaise(periodCreditPaise);
    }

    return row;
  });

  const totalDebitPaise = sumPaise(rows.map((r) => r.debitPaise));
  const totalCreditPaise = sumPaise(rows.map((r) => r.creditPaise));
  const differencePaise = totalDebitPaise - totalCreditPaise;

  const totals: TrialBalanceResult["totals"] = {
    debitPaise: totalDebitPaise,
    creditPaise: totalCreditPaise,
    debit: fromPaise(totalDebitPaise),
    credit: fromPaise(totalCreditPaise),
  };

  if (from !== null) {
    const totalOpenDr = sumPaise(rows.map((r) => r.openingDebitPaise ?? 0));
    const totalOpenCr = sumPaise(rows.map((r) => r.openingCreditPaise ?? 0));
    const totalPerDr = sumPaise(rows.map((r) => r.periodDebitPaise ?? 0));
    const totalPerCr = sumPaise(rows.map((r) => r.periodCreditPaise ?? 0));
    totals.openingDebitPaise = totalOpenDr;
    totals.openingCreditPaise = totalOpenCr;
    totals.openingDebit = fromPaise(totalOpenDr);
    totals.openingCredit = fromPaise(totalOpenCr);
    totals.periodDebitPaise = totalPerDr;
    totals.periodCreditPaise = totalPerCr;
    totals.periodDebit = fromPaise(totalPerDr);
    totals.periodCredit = fromPaise(totalPerCr);
  }

  return {
    asof,
    from,
    rows,
    totals,
    differencePaise,
    difference: fromPaise(Math.abs(differencePaise)),
    balanced: differencePaise === 0,
  };
}

export interface PartyBalanceRow {
  contactId: string | null;
  contactName: string;
  contactType: string | null;
  isActive: boolean;
  debitPaise: number;
  creditPaise: number;
  balancePaise: number;
  balance: string;
}

export interface PartyBalancesResult {
  asof: string;
  side: "receivable" | "payable";
  accountId: string;
  totalPaise: number;
  total: string;
  parties: PartyBalanceRow[];
}

export async function getPartyBalances(
  userId: string,
  options: { side: "receivable" | "payable"; asOf?: string; limit?: number }
): Promise<PartyBalancesResult> {
  const asof = parseValidDate(options.asOf || todayIsoDate(), "asOf date");
  const systemKey =
    options.side === "receivable"
      ? SYSTEM_KEYS.ACCOUNTS_RECEIVABLE
      : SYSTEM_KEYS.ACCOUNTS_PAYABLE;
  const account = await getAccountBySystemKey(userId, systemKey);

  const res = await query<{
    contact_id: string | null;
    contact_name: string | null;
    contact_type: string | null;
    is_active: boolean | null;
    debit_total: string | number;
    credit_total: string | number;
  }>(
    `SELECT
       l.contact_id,
       c.name AS contact_name,
       c.type AS contact_type,
       c.is_active,
       COALESCE(SUM(l.debit_paise), 0)::bigint AS debit_total,
       COALESCE(SUM(l.credit_paise), 0)::bigint AS credit_total
     FROM accounting_ledger_lines l
     INNER JOIN accounting_ledger_entries e
       ON e.id = l.entry_id AND e.entry_date <= $3::date
     LEFT JOIN accounting_contacts c
       ON c.id = l.contact_id AND c.user_id = l.user_id
     WHERE l.user_id = $1
       AND l.account_id = $2
     GROUP BY l.contact_id, c.name, c.type, c.is_active
     HAVING (SUM(l.debit_paise) - SUM(l.credit_paise)) <> 0
     ORDER BY ABS(SUM(l.debit_paise) - SUM(l.credit_paise)) DESC`,
    [userId, account.id, asof]
  );

  const allParties: PartyBalanceRow[] = res.rows.map((r) => {
    const debitPaise = Number(r.debit_total);
    const creditPaise = Number(r.credit_total);
    const balancePaise =
      options.side === "receivable"
        ? debitPaise - creditPaise
        : creditPaise - debitPaise;
    return {
      contactId: r.contact_id,
      contactName: r.contact_id ? r.contact_name || "Unknown contact" : "Unassigned",
      contactType: r.contact_type,
      isActive: r.contact_id ? Boolean(r.is_active ?? true) : true,
      debitPaise,
      creditPaise,
      balancePaise,
      balance: fromPaise(balancePaise),
    };
  });

  const totalPaise = sumPaise(allParties.map((p) => p.balancePaise));
  const parties =
    options.limit && options.limit > 0
      ? allParties.slice(0, options.limit)
      : allParties;

  return {
    asof,
    side: options.side,
    accountId: account.id,
    totalPaise,
    total: fromPaise(totalPaise),
    parties,
  };
}

export interface CashBankAccountBalance {
  accountId: string;
  code: string;
  name: string;
  subtype: string | null;
  systemKey: string | null;
  balancePaise: number;
  balance: string;
}

export interface DashboardSummaryResult {
  period: { from: string; to: string };
  asof: string;
  receivedPaise: number;
  received: string;
  paidPaise: number;
  paid: string;
  salesTotalPaise: number;
  salesTotal: string;
  expenseTotalPaise: number;
  expenseTotal: string;
  totalReceivablePaise: number;
  totalReceivable: string;
  totalPayablePaise: number;
  totalPayable: string;
  receivableAccountId: string;
  payableAccountId: string;
  cashAndBankAccounts: CashBankAccountBalance[];
  cashAndBankTotalPaise: number;
  cashAndBankTotal: string;
  topReceivableParties: PartyBalanceRow[];
  billsDueSoon: {
    count: number;
    totalPaise: number;
    total: string;
  };
  overdueReceivables: {
    totalPaise: number;
    total: string;
  };
  overduePayables: {
    totalPaise: number;
    total: string;
  };
}

export async function getDashboardSummary(
  userId: string,
  options?: { from?: string; to?: string }
): Promise<DashboardSummaryResult> {
  const settingsRes = await query<{ financial_year_start_month: number | null }>(
    `SELECT financial_year_start_month
     FROM accounting_settings
     WHERE user_id = $1`,
    [userId]
  );
  const fyStartMonth = Number(settingsRes.rows[0]?.financial_year_start_month ?? 4);
  const defaultRange = getCurrentFinancialYearRange(fyStartMonth);

  const range = validateDateRange(
    options?.from || defaultRange.from,
    options?.to || defaultRange.to
  );
  const asof = todayIsoDate();

  const dueSoonEndDt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const dueSoonEnd = `${dueSoonEndDt.getFullYear()}-${String(dueSoonEndDt.getMonth() + 1).padStart(2, "0")}-${String(dueSoonEndDt.getDate()).padStart(2, "0")}`;

  const [
    cashFlowRes,
    cashBankBalancesRes,
    incomeExpenseRes,
    receivableParties,
    payableParties,
    dueSoonBillsRes,
    overdueRecRes,
    overduePayRes,
  ] = await Promise.all([
    query<{
      received_paise: string | number;
      paid_paise: string | number;
    }>(
      `SELECT
         COALESCE(SUM(CASE WHEN e.voucher_type = 'receipt' THEN l.debit_paise - l.credit_paise ELSE 0 END), 0)::bigint AS received_paise,
         COALESCE(SUM(CASE WHEN e.voucher_type = 'payment' THEN l.credit_paise - l.debit_paise ELSE 0 END), 0)::bigint AS paid_paise
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e
         ON e.id = l.entry_id
       INNER JOIN accounting_accounts a
         ON a.id = l.account_id AND a.user_id = l.user_id
       WHERE l.user_id = $1
         AND a.deleted_at IS NULL
         AND (a.subtype IN ('cash', 'bank') OR a.system_key IN ('cash', 'bank', 'upi'))
         AND e.entry_date >= $2::date
         AND e.entry_date <= $3::date
         AND e.voucher_type IN ('receipt', 'payment')`,
      [userId, range.from, range.to]
    ),
    query<{
      account_id: string;
      code: string;
      name: string;
      subtype: string | null;
      system_key: string | null;
      balance_paise: string | number;
    }>(
      `SELECT
         a.id AS account_id,
         a.code,
         a.name,
         a.subtype,
         a.system_key,
         COALESCE(SUM(l.debit_paise - l.credit_paise), 0)::bigint AS balance_paise
       FROM accounting_accounts a
       LEFT JOIN accounting_ledger_lines l
         ON l.account_id = a.id AND l.user_id = a.user_id
       LEFT JOIN accounting_ledger_entries e
         ON e.id = l.entry_id AND e.entry_date <= $2::date
       WHERE a.user_id = $1
         AND a.deleted_at IS NULL
         AND a.is_active = TRUE
         AND (a.subtype IN ('cash', 'bank') OR a.system_key IN ('cash', 'bank', 'upi'))
       GROUP BY a.id, a.code, a.name, a.subtype, a.system_key
       ORDER BY a.code ASC`,
      [userId, asof]
    ),
    query<{
      sales_paise: string | number;
      expense_paise: string | number;
    }>(
      `SELECT
         COALESCE(SUM(CASE WHEN a.type = 'income' THEN l.credit_paise - l.debit_paise ELSE 0 END), 0)::bigint AS sales_paise,
         COALESCE(SUM(CASE WHEN a.type = 'expense' THEN l.debit_paise - l.credit_paise ELSE 0 END), 0)::bigint AS expense_paise
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e
         ON e.id = l.entry_id
       INNER JOIN accounting_accounts a
         ON a.id = l.account_id AND a.user_id = l.user_id
       WHERE l.user_id = $1
         AND a.deleted_at IS NULL
         AND a.type IN ('income', 'expense')
         AND e.entry_date >= $2::date
         AND e.entry_date <= $3::date`,
      [userId, range.from, range.to]
    ),
    getPartyBalances(userId, { side: "receivable", asOf: asof, limit: 10 }),
    getPartyBalances(userId, { side: "payable", asOf: asof }),
    query<{ due_amount: string | number }>(
      `SELECT (total - amount_paid - credits_applied)::numeric(12,2)::text AS due_amount
       FROM accounting_bills
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND status IN ('open', 'partially_paid')
         AND due_date IS NOT NULL
         AND due_date >= $2::date
         AND due_date <= $3::date`,
      [userId, asof, dueSoonEnd]
    ),
    query<{ overdue_paise: string }>(
      `SELECT COALESCE(SUM(GREATEST(0, ROUND((total - amount_paid - credits_applied) * 100)::bigint)), 0)::bigint::text AS overdue_paise
       FROM accounting_invoices
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND status IN ('sent', 'partially_paid')
         AND COALESCE(due_date, issue_date) < $2::date`,
      [userId, asof]
    ),
    query<{ overdue_paise: string }>(
      `SELECT COALESCE(SUM(GREATEST(0, ROUND((total - amount_paid - credits_applied) * 100)::bigint)), 0)::bigint::text AS overdue_paise
       FROM accounting_bills
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND status IN ('open', 'partially_paid')
         AND COALESCE(due_date, bill_date) < $2::date`,
      [userId, asof]
    ),
  ]);

  const dueSoonPaise = sumPaise(
    dueSoonBillsRes.rows.map((r) => Math.max(0, toPaise(r.due_amount)))
  );
  const overdueRecPaise = Number(overdueRecRes.rows[0]?.overdue_paise ?? 0);
  const overduePayPaise = Number(overduePayRes.rows[0]?.overdue_paise ?? 0);

  const receivedPaise = Number(cashFlowRes.rows[0]?.received_paise ?? 0);
  const paidPaise = Number(cashFlowRes.rows[0]?.paid_paise ?? 0);
  const salesTotalPaise = Number(incomeExpenseRes.rows[0]?.sales_paise ?? 0);
  const expenseTotalPaise = Number(incomeExpenseRes.rows[0]?.expense_paise ?? 0);

  const cashAndBankAccounts: CashBankAccountBalance[] = cashBankBalancesRes.rows.map((r) => {
    const balancePaise = Number(r.balance_paise);
    return {
      accountId: r.account_id,
      code: r.code,
      name: r.name,
      subtype: r.subtype,
      systemKey: r.system_key,
      balancePaise,
      balance: fromPaise(balancePaise),
    };
  });
  const cashAndBankTotalPaise = sumPaise(
    cashAndBankAccounts.map((a) => a.balancePaise)
  );

  return {
    period: range,
    asof,
    receivedPaise,
    received: fromPaise(receivedPaise),
    paidPaise,
    paid: fromPaise(paidPaise),
    salesTotalPaise,
    salesTotal: fromPaise(salesTotalPaise),
    expenseTotalPaise,
    expenseTotal: fromPaise(expenseTotalPaise),
    totalReceivablePaise: receivableParties.totalPaise,
    totalReceivable: receivableParties.total,
    totalPayablePaise: payableParties.totalPaise,
    totalPayable: payableParties.total,
    receivableAccountId: receivableParties.accountId,
    payableAccountId: payableParties.accountId,
    cashAndBankAccounts,
    cashAndBankTotalPaise,
    cashAndBankTotal: fromPaise(cashAndBankTotalPaise),
    topReceivableParties: receivableParties.parties,
    billsDueSoon: {
      count: dueSoonBillsRes.rows.length,
      totalPaise: dueSoonPaise,
      total: fromPaise(dueSoonPaise),
    },
    overdueReceivables: {
      totalPaise: overdueRecPaise,
      total: fromPaise(overdueRecPaise),
    },
    overduePayables: {
      totalPaise: overduePayPaise,
      total: fromPaise(overduePayPaise),
    },
  };
}

export type VoucherStatus = "Active" | "Reversed" | "Reversal";

export interface VoucherRegisterRow {
  id: string;
  entryNumber: string;
  entryDate: string;
  voucherType: VoucherType;
  narration: string;
  totalAmountPaise: number;
  totalAmount: string;
  status: VoucherStatus;
  sourceType: string;
  sourceId: string | null;
  isReversal: boolean;
  reversesEntryId: string | null;
  reversedByEntryId: string | null;
}

export interface VoucherRegisterResult {
  from: string;
  to: string;
  voucherType: VoucherType | null;
  q: string | null;
  entries: VoucherRegisterRow[];
  totalCount: number;
  totalAmountPaise: number;
  totalAmount: string;
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export async function getVoucherRegister(
  userId: string,
  options: {
    from: string;
    to: string;
    voucherType?: VoucherType;
    q?: string;
    page: number;
    pageSize: number;
  }
): Promise<VoucherRegisterResult> {
  const range = validateDateRange(options.from, options.to);
  if (
    options.voucherType &&
    !(VOUCHER_TYPES as readonly string[]).includes(options.voucherType)
  ) {
    throw new ReportValidationError("Invalid voucherType");
  }
  const page = Math.max(1, Math.trunc(options.page || 1));
  const pageSize = Math.min(200, Math.max(1, Math.trunc(options.pageSize || 50)));
  const offset = (page - 1) * pageSize;
  const search = options.q?.trim() || "";

  const conditions = [
    "e.user_id = $1",
    "e.entry_date >= $2::date",
    "e.entry_date <= $3::date",
  ];
  const params: unknown[] = [userId, range.from, range.to];

  if (options.voucherType) {
    params.push(options.voucherType);
    conditions.push(`e.voucher_type = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(e.narration ILIKE $${idx} OR CAST(e.entry_number AS TEXT) ILIKE $${idx})`
    );
  }

  const where = conditions.join(" AND ");

  const [summaryRes, listRes] = await Promise.all([
    query<{
      total_count: string | number;
      total_amount_paise: string | number;
    }>(
      `SELECT
         COUNT(DISTINCT e.id)::int AS total_count,
         COALESCE(SUM(l.debit_paise), 0)::bigint AS total_amount_paise
       FROM accounting_ledger_entries e
       INNER JOIN accounting_ledger_lines l ON l.entry_id = e.id
       WHERE ${where}`,
      params
    ),
    query<{
      id: string;
      entry_number: string;
      entry_date: string;
      voucher_type: VoucherType;
      narration: string;
      source_type: string;
      source_id: string | null;
      is_reversal: boolean;
      reverses_entry_id: string | null;
      reversed_by_entry_id: string | null;
      total_amount_paise: string | number;
    }>(
      `SELECT
         e.id,
         e.entry_number::text AS entry_number,
         e.entry_date::text AS entry_date,
         e.voucher_type,
         e.narration,
         e.source_type,
         e.source_id,
         e.is_reversal,
         e.reverses_entry_id,
         e.reversed_by_entry_id,
         COALESCE(SUM(l.debit_paise), 0)::bigint AS total_amount_paise
       FROM accounting_ledger_entries e
       INNER JOIN accounting_ledger_lines l ON l.entry_id = e.id
       WHERE ${where}
       GROUP BY e.id, e.entry_number, e.entry_date, e.voucher_type, e.narration,
                e.source_type, e.source_id, e.is_reversal, e.reverses_entry_id, e.reversed_by_entry_id
       ORDER BY e.entry_date DESC, e.entry_number DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, offset]
    ),
  ]);

  const totalCount = Number(summaryRes.rows[0]?.total_count ?? 0);
  const totalAmountPaise = Number(summaryRes.rows[0]?.total_amount_paise ?? 0);

  const entries: VoucherRegisterRow[] = listRes.rows.map((r) => {
    const amountPaise = Number(r.total_amount_paise);
    const status: VoucherStatus = r.is_reversal
      ? "Reversal"
      : r.reversed_by_entry_id
        ? "Reversed"
        : "Active";
    return {
      id: r.id,
      entryNumber: r.entry_number,
      entryDate: r.entry_date,
      voucherType: r.voucher_type,
      narration: r.narration,
      totalAmountPaise: amountPaise,
      totalAmount: fromPaise(amountPaise),
      status,
      sourceType: r.source_type,
      sourceId: r.source_id,
      isReversal: r.is_reversal,
      reversesEntryId: r.reverses_entry_id,
      reversedByEntryId: r.reversed_by_entry_id,
    };
  });

  return {
    from: range.from,
    to: range.to,
    voucherType: options.voucherType ?? null,
    q: search || null,
    entries,
    totalCount,
    totalAmountPaise,
    totalAmount: fromPaise(totalAmountPaise),
    pagination: {
      page,
      pageSize,
      total: totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    },
  };
}

export interface DayBookLine {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  debitPaise: number;
  creditPaise: number;
  debit: string;
  credit: string;
  contactId: string | null;
  contactName: string | null;
  lineNarration: string | null;
}

export interface DayBookEntry {
  id: string;
  entryNumber: string;
  entryDate: string;
  voucherType: VoucherType;
  narration: string;
  sourceType: string;
  sourceId: string | null;
  isReversal: boolean;
  reversedByEntryId: string | null;
  status: VoucherStatus;
  totalAmountPaise: number;
  totalAmount: string;
  lines: DayBookLine[];
}

export interface DayBookDay {
  date: string;
  dailyTotalPaise: number;
  dailyTotal: string;
  entries: DayBookEntry[];
}

export interface DayBookResult {
  from: string;
  to: string;
  days: DayBookDay[];
  pagination: {
    page: number;
    pageSize: number;
    totalDates: number;
    totalPages: number;
  };
}

export async function getDayBook(
  userId: string,
  options: { from: string; to: string; page: number; pageSize: number }
): Promise<DayBookResult> {
  const range = validateDateRange(options.from, options.to);
  const page = Math.max(1, Math.trunc(options.page || 1));
  const pageSize = Math.min(60, Math.max(1, Math.trunc(options.pageSize || 15)));
  const offset = (page - 1) * pageSize;

  const [countRes, datesRes] = await Promise.all([
    query<{ total_dates: string | number }>(
      `SELECT COUNT(DISTINCT entry_date)::int AS total_dates
       FROM accounting_ledger_entries
       WHERE user_id = $1 AND entry_date >= $2::date AND entry_date <= $3::date`,
      [userId, range.from, range.to]
    ),
    query<{ entry_date: string }>(
      `SELECT DISTINCT entry_date::text AS entry_date
       FROM accounting_ledger_entries
       WHERE user_id = $1 AND entry_date >= $2::date AND entry_date <= $3::date
       ORDER BY entry_date ASC
       LIMIT $4 OFFSET $5`,
      [userId, range.from, range.to, pageSize, offset]
    ),
  ]);

  const totalDates = Number(countRes.rows[0]?.total_dates ?? 0);
  const targetDates = datesRes.rows.map((r) => r.entry_date);

  if (targetDates.length === 0) {
    return {
      from: range.from,
      to: range.to,
      days: [],
      pagination: {
        page,
        pageSize,
        totalDates,
        totalPages: Math.max(1, Math.ceil(totalDates / pageSize)),
      },
    };
  }

  const linesRes = await query<{
    entry_id: string;
    entry_number: string;
    entry_date: string;
    voucher_type: VoucherType;
    narration: string;
    source_type: string;
    source_id: string | null;
    is_reversal: boolean;
    reversed_by_entry_id: string | null;
    line_id: string;
    account_id: string;
    account_code: string;
    account_name: string;
    debit_paise: string | number;
    credit_paise: string | number;
    contact_id: string | null;
    contact_name: string | null;
    line_narration: string | null;
  }>(
    `SELECT
       e.id AS entry_id,
       e.entry_number::text AS entry_number,
       e.entry_date::text AS entry_date,
       e.voucher_type,
       e.narration,
       e.source_type,
       e.source_id,
       e.is_reversal,
       e.reversed_by_entry_id,
       l.id AS line_id,
       l.account_id,
       a.code AS account_code,
       a.name AS account_name,
       l.debit_paise,
       l.credit_paise,
       l.contact_id,
       c.name AS contact_name,
       l.line_narration
     FROM accounting_ledger_entries e
     INNER JOIN accounting_ledger_lines l ON l.entry_id = e.id
     INNER JOIN accounting_accounts a ON a.id = l.account_id
     LEFT JOIN accounting_contacts c ON c.id = l.contact_id AND c.user_id = e.user_id
     WHERE e.user_id = $1
       AND e.entry_date = ANY($2::date[])
     ORDER BY e.entry_date ASC, e.entry_number ASC, l.debit_paise DESC, a.code ASC`,
    [userId, targetDates]
  );

  const daysMap = new Map<string, Map<string, DayBookEntry>>();
  for (const d of targetDates) {
    daysMap.set(d, new Map());
  }

  for (const r of linesRes.rows) {
    let entriesMap = daysMap.get(r.entry_date);
    if (!entriesMap) {
      entriesMap = new Map();
      daysMap.set(r.entry_date, entriesMap);
    }

    let entry = entriesMap.get(r.entry_id);
    if (!entry) {
      const status: VoucherStatus = r.is_reversal
        ? "Reversal"
        : r.reversed_by_entry_id
          ? "Reversed"
          : "Active";
      entry = {
        id: r.entry_id,
        entryNumber: r.entry_number,
        entryDate: r.entry_date,
        voucherType: r.voucher_type,
        narration: r.narration,
        sourceType: r.source_type,
        sourceId: r.source_id,
        isReversal: r.is_reversal,
        reversedByEntryId: r.reversed_by_entry_id,
        status,
        totalAmountPaise: 0,
        totalAmount: "0.00",
        lines: [],
      };
      entriesMap.set(r.entry_id, entry);
    }

    const debitPaise = Number(r.debit_paise);
    const creditPaise = Number(r.credit_paise);
    entry.totalAmountPaise += debitPaise;
    entry.totalAmount = fromPaise(entry.totalAmountPaise);
    entry.lines.push({
      id: r.line_id,
      accountId: r.account_id,
      accountCode: r.account_code,
      accountName: r.account_name,
      debitPaise,
      creditPaise,
      debit: fromPaise(debitPaise),
      credit: fromPaise(creditPaise),
      contactId: r.contact_id,
      contactName: r.contact_name,
      lineNarration: r.line_narration,
    });
  }

  const days: DayBookDay[] = targetDates.map((date) => {
    const entries = Array.from(daysMap.get(date)?.values() ?? []);
    const dailyTotalPaise = sumPaise(entries.map((e) => e.totalAmountPaise));
    return {
      date,
      dailyTotalPaise,
      dailyTotal: fromPaise(dailyTotalPaise),
      entries,
    };
  });

  return {
    from: range.from,
    to: range.to,
    days,
    pagination: {
      page,
      pageSize,
      totalDates,
      totalPages: Math.max(1, Math.ceil(totalDates / pageSize)),
    },
  };
}

export interface InventoryValuationRow {
  itemId: string;
  name: string;
  unit: string;
  isActive: boolean;
  qtyMilli: number;
  quantity: string;
  averageCostPaise: number | null;
  averageCost: string | null;
  valuePaise: number;
  value: string;
  hasEstimated: boolean;
}

export interface InventoryValuationResult {
  asof: string;
  rows: InventoryValuationRow[];
  totalValuePaise: number;
  totalValue: string;
  ledgerInventoryPaise: number;
  ledgerInventory: string;
  differencePaise: number;
  difference: string;
  matches: boolean;
}

export async function getInventoryValuation(
  userId: string,
  options?: { asOf?: string }
): Promise<InventoryValuationResult> {
  const asof = parseValidDate(options?.asOf || todayIsoDate(), "asOf");

  const [itemsRes, movsRes, invAccount] = await Promise.all([
    query<{
      id: string;
      name: string;
      unit: string;
      is_active: boolean;
      last_purchase_price: string | null;
      opening_unit_cost: string | null;
    }>(
      `SELECT id, name, unit, is_active,
              last_purchase_price::text AS last_purchase_price,
              opening_unit_cost::text AS opening_unit_cost
       FROM accounting_items
       WHERE user_id = $1 AND track_stock = TRUE AND deleted_at IS NULL
       ORDER BY name ASC`,
      [userId]
    ),
    query<ReplayMovementInput & { item_id: string }>(
      `SELECT item_id, id, source_type, source_id,
              movement_date::text AS movement_date,
              created_at::text AS created_at,
              qty_change::numeric(12,3)::text AS qty_change,
              value_paise::text AS value_paise
       FROM accounting_stock_movements
       WHERE user_id = $1
         AND reversed_at IS NULL
         AND movement_date <= $2::date
       ORDER BY movement_date ASC, created_at ASC, id ASC`,
      [userId, asof]
    ),
    getAccountBySystemKey(userId, SYSTEM_KEYS.INVENTORY),
  ]);

  const movsByItem = new Map<string, ReplayMovementInput[]>();
  for (const m of movsRes.rows) {
    const arr = movsByItem.get(m.item_id) ?? [];
    arr.push(m);
    movsByItem.set(m.item_id, arr);
  }

  const rows: InventoryValuationRow[] = itemsRes.rows.map((item) => {
    const fallbackUnitCostPaise =
      item.last_purchase_price !== null && item.last_purchase_price !== undefined
        ? toPaise(item.last_purchase_price)
        : item.opening_unit_cost !== null && item.opening_unit_cost !== undefined
          ? toPaise(item.opening_unit_cost)
          : 0;
    const replay = replayMovements(
      movsByItem.get(item.id) ?? [],
      fallbackUnitCostPaise
    );
    return {
      itemId: item.id,
      name: item.name,
      unit: item.unit,
      isActive: Boolean(item.is_active),
      qtyMilli: replay.qty_on_hand_milli,
      quantity: fromMilliQty(replay.qty_on_hand_milli),
      averageCostPaise: replay.average_cost_paise,
      averageCost:
        replay.average_cost_paise !== null
          ? fromPaise(replay.average_cost_paise)
          : null,
      valuePaise: replay.value_on_hand_paise,
      value: fromPaise(replay.value_on_hand_paise),
      hasEstimated: replay.has_estimated,
    };
  });

  const totalValuePaise = sumPaise(rows.map((r) => r.valuePaise));
  const invBalance = await getAccountBalancePaise(userId, invAccount.id, {
    asOf: asof,
  });
  const ledgerInventoryPaise = invBalance.netPaise;
  const differencePaise = totalValuePaise - ledgerInventoryPaise;

  return {
    asof,
    rows,
    totalValuePaise,
    totalValue: fromPaise(totalValuePaise),
    ledgerInventoryPaise,
    ledgerInventory: fromPaise(ledgerInventoryPaise),
    differencePaise,
    difference: fromPaise(differencePaise),
    matches: differencePaise === 0,
  };
}

export type DeadStockBucket = "0-29" | "30-59" | "60-89" | "90+";

export interface DeadStockRow {
  itemId: string;
  name: string;
  sku: string | null;
  binLocation: string | null;
  unit: string;
  stockQty: number;
  salePrice: string;
  avgCostPaise: number;
  avgCost: string;
  lockedValuePaise: number;
  lockedValue: string;
  lastSoldDate: string | null;
  firstReceivedDate: string;
  daysUnsold: number;
  bucket: DeadStockBucket;
}

export interface DeadStockResult {
  asof: string;
  minDays: number;
  rows: DeadStockRow[];
  totalItems: number;
  totalLockedValuePaise: number;
  totalLockedValue: string;
  critical90Count: number;
  critical90ValuePaise: number;
  critical90Value: string;
}

export async function getDeadStockReport(
  userId: string,
  options?: { asOf?: string; minDays?: number }
): Promise<DeadStockResult> {
  const asof = parseValidDate(options?.asOf || todayIsoDate(), "asOf date");
  const minDays = Math.max(0, Math.min(3650, Math.floor(options?.minDays ?? 30)));

  const res = await query<{
    item_id: string;
    name: string;
    sku: string | null;
    bin_location: string | null;
    unit: string;
    stock_qty: string | number;
    sale_price: string | number;
    average_cost: string | number | null;
    opening_unit_cost: string | number | null;
    purchase_price: string | number | null;
    last_sold_date: string | null;
    first_received_date: string;
    days_unsold: number;
  }>(
    `WITH movement_dates AS (
       SELECT
         item_id,
         MAX(CASE WHEN source_type = 'invoice' AND qty_change < 0 THEN movement_date END)::text AS last_sold_date,
         MIN(CASE WHEN qty_change > 0 THEN movement_date END)::text AS first_received_date
       FROM accounting_stock_movements
       WHERE user_id = $1
         AND reversed_at IS NULL
         AND movement_date <= $2::date
       GROUP BY item_id
     )
     SELECT
       i.id AS item_id,
       i.name,
       i.sku,
       i.bin_location,
       i.unit,
       i.stock_qty,
       i.sale_price,
       i.average_cost,
       i.opening_unit_cost,
       i.purchase_price,
       md.last_sold_date,
       COALESCE(md.first_received_date, i.created_at::date::text) AS first_received_date,
       GREATEST(
         0,
         ($2::date - COALESCE(md.last_sold_date::date, md.first_received_date::date, i.created_at::date))
       )::int AS days_unsold
     FROM accounting_items i
     LEFT JOIN movement_dates md ON md.item_id = i.id
     WHERE i.user_id = $1
       AND i.deleted_at IS NULL
       AND i.is_active = TRUE
       AND i.track_stock = TRUE
       AND COALESCE(i.is_variant_parent, FALSE) = FALSE
       AND i.stock_qty > 0
       AND GREATEST(
         0,
         ($2::date - COALESCE(md.last_sold_date::date, md.first_received_date::date, i.created_at::date))
       ) >= $3
     ORDER BY days_unsold DESC, i.name ASC`,
    [userId, asof, minDays]
  );

  const rows: DeadStockRow[] = res.rows.map((r) => {
    const days = Number(r.days_unsold ?? 0);
    const bucket: DeadStockBucket =
      days >= 90 ? "90+" : days >= 60 ? "60-89" : days >= 30 ? "30-59" : "0-29";
    const avgCostPaise = toPaise(
      r.average_cost ?? r.opening_unit_cost ?? r.purchase_price ?? 0
    );
    const qtyNum = Number(r.stock_qty ?? 0);
    const lockedValuePaise = mulPaise(avgCostPaise, qtyNum, 3);
    const salePricePaise = toPaise(r.sale_price ?? 0);

    return {
      itemId: r.item_id,
      name: r.name,
      sku: r.sku ?? null,
      binLocation: r.bin_location ?? null,
      unit: r.unit || "pcs",
      stockQty: qtyNum,
      salePrice: fromPaise(salePricePaise),
      avgCostPaise,
      avgCost: fromPaise(avgCostPaise),
      lockedValuePaise,
      lockedValue: fromPaise(lockedValuePaise),
      lastSoldDate: r.last_sold_date ?? null,
      firstReceivedDate: r.first_received_date,
      daysUnsold: days,
      bucket,
    };
  });

  const totalLockedValuePaise = sumPaise(rows.map((r) => r.lockedValuePaise));
  const criticalRows = rows.filter((r) => r.daysUnsold >= 90);
  const critical90ValuePaise = sumPaise(criticalRows.map((r) => r.lockedValuePaise));

  return {
    asof,
    minDays,
    rows,
    totalItems: rows.length,
    totalLockedValuePaise,
    totalLockedValue: fromPaise(totalLockedValuePaise),
    critical90Count: criticalRows.length,
    critical90ValuePaise,
    critical90Value: fromPaise(critical90ValuePaise),
  };
}
