import { SYSTEM_KEYS, type AccountType } from "@/lib/accounting/chart";
import { fromPaise, sumPaise } from "@/lib/accounting/money";
import {
  parseValidDate,
  ReportValidationError,
  todayIsoDate,
  validateDateRange,
} from "@/lib/accounting/reports";
import { roundHalfUpBigInt } from "@/lib/accounting/valuation";
import { query } from "@/lib/db";

export type PnlSectionKey =
  | "operating_income"
  | "cogs"
  | "operating_expenses"
  | "non_operating_income"
  | "non_operating_expenses";

export type CashFlowCategoryKey =
  | "customers"
  | "vendors"
  | "other_income"
  | "expenses"
  | "taxes"
  | "equity"
  | "inventory"
  | "opening"
  | "other";

export const CASH_FLOW_CATEGORIES: readonly {
  key: CashFlowCategoryKey;
  label: string;
}[] = [
  { key: "customers", label: "Received from customers" },
  { key: "vendors", label: "Paid to vendors" },
  { key: "other_income", label: "Other income received" },
  { key: "expenses", label: "Expenses paid" },
  { key: "taxes", label: "Taxes paid or refunded" },
  { key: "equity", label: "Owner contributions and withdrawals" },
  { key: "inventory", label: "Stock purchases and adjustments" },
  { key: "opening", label: "Opening balances" },
  { key: "other", label: "Other" },
] as const;

export function parseValidAsOfDate(value: string, label = "asOf date"): string {
  const valid = parseValidDate(value, label);
  const today = todayIsoDate();
  const [ty, tm, td] = today.split("-").map(Number);
  const maxIso = `${ty + 10}-${String(tm).padStart(2, "0")}-${String(td).padStart(2, "0")}`;
  if (valid > maxIso) {
    throw new ReportValidationError(
      `${label} cannot be more than 10 years in the future`
    );
  }
  return valid;
}

export function getFinancialYearStart(
  dateIso: string,
  fyStartMonth = 4
): string {
  const [y, m] = dateIso.split("-").map(Number);
  const safeMonth = fyStartMonth >= 1 && fyStartMonth <= 12 ? fyStartMonth : 4;
  const fyYear = m >= safeMonth ? y : y - 1;
  return `${fyYear}-${String(safeMonth).padStart(2, "0")}-01`;
}

export function getPreviousDateIso(dateIso: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return dt.toISOString().slice(0, 10);
}

/**
 * Computes integer basis-point margin formatted to 2 decimal places (e.g. "45.67"),
 * or "-" when income is zero or negative.
 */
export function computeMarginPercent(
  profitPaise: number,
  revenuePaise: number
): string {
  if (revenuePaise <= 0) return "-";
  const bps = roundHalfUpBigInt(
    BigInt(profitPaise) * BigInt(10000),
    BigInt(revenuePaise)
  );
  return fromPaise(Number(bps));
}

export function computeChangePercent(
  currentPaise: number,
  comparePaise: number
): string {
  if (comparePaise === 0) return "-";
  const delta = currentPaise - comparePaise;
  const bps = roundHalfUpBigInt(
    BigInt(delta) * BigInt(10000),
    BigInt(Math.abs(comparePaise))
  );
  return fromPaise(Number(bps));
}

export function classifyPnlAccount(
  type: AccountType,
  subtype: string | null
): PnlSectionKey | null {
  if (type === "income") {
    if (subtype === "sales" || subtype === "sales_returns") {
      return "operating_income";
    }
    return "non_operating_income";
  }
  if (type === "expense") {
    if (subtype === "cogs") return "cogs";
    if (subtype === "round_off") return "non_operating_expenses";
    return "operating_expenses";
  }
  return null;
}

export function classifyCashFlowCounter(
  type: AccountType,
  subtype: string | null,
  sourceType?: string | null
): CashFlowCategoryKey {
  if (sourceType === "opening_balance" || sourceType === "opening_stock") {
    return "opening";
  }
  if (subtype === "receivable") return "customers";
  if (subtype === "payable") return "vendors";
  if (type === "income") return "other_income";
  if (type === "expense") return "expenses";
  if (subtype === "tax") return "taxes";
  if (
    type === "equity" ||
    subtype === "capital" ||
    subtype === "drawings" ||
    subtype === "opening" ||
    subtype === "retained"
  ) {
    return "equity";
  }
  if (subtype === "inventory") return "inventory";
  return "other";
}

/**
 * Splits `totalAmountPaise` (non-negative) across `weights` using the largest remainder
 * method so the integer parts sum to `totalAmountPaise` exactly.
 */
export function splitByLargestRemainder(
  totalAmountPaise: number,
  weights: readonly number[]
): number[] {
  if (weights.length === 0) return [];
  if (weights.length === 1) return [totalAmountPaise];

  const totalBig = BigInt(totalAmountPaise);
  const absWeights = weights.map((w) => BigInt(Math.max(0, Math.trunc(w))));
  const totalWeight = absWeights.reduce((acc, w) => acc + w, BigInt(0));

  if (totalWeight === BigInt(0)) {
    const out = weights.map(() => 0);
    out[0] = totalAmountPaise;
    return out;
  }

  const floors = absWeights.map((w) => Number((totalBig * w) / totalWeight));
  const remainders = absWeights.map((w, idx) => ({
    idx,
    rem: (totalBig * w) % totalWeight,
  }));

  const currentSum = floors.reduce((a, b) => a + b, 0);
  let remaining = totalAmountPaise - currentSum;

  remainders.sort((a, b) => {
    if (a.rem !== b.rem) return a.rem > b.rem ? -1 : 1;
    return a.idx - b.idx;
  });

  const result = [...floors];
  for (let i = 0; i < remainders.length && remaining > 0; i++) {
    result[remainders[i].idx] += 1;
    remaining -= 1;
  }
  return result;
}

export interface PnlRow {
  accountId: string;
  code: string;
  name: string;
  type: AccountType;
  subtype: string | null;
  amountPaise: number;
  amount: string;
  compareAmountPaise?: number;
  compareAmount?: string;
  changePaise?: number;
  change?: string;
  changePercent?: string;
}

export interface PnlSection {
  key: PnlSectionKey;
  label: string;
  rows: PnlRow[];
  totalPaise: number;
  total: string;
  compareTotalPaise?: number;
  compareTotal?: string;
  changePaise?: number;
  change?: string;
  changePercent?: string;
}

export interface PnlSummaryMetric {
  amountPaise: number;
  amount: string;
  compareAmountPaise?: number;
  compareAmount?: string;
  changePaise?: number;
  change?: string;
  changePercent?: string;
}

export interface ProfitAndLossResult {
  from: string;
  to: string;
  compareFrom: string | null;
  compareTo: string | null;
  operatingIncome: PnlSection;
  cogs: PnlSection;
  grossProfit: PnlSummaryMetric;
  grossMargin: string;
  compareGrossMargin: string | null;
  operatingExpenses: PnlSection;
  operatingProfit: PnlSummaryMetric;
  nonOperatingIncome: PnlSection;
  nonOperatingExpenses: PnlSection;
  netProfit: PnlSummaryMetric;
  netMargin: string;
  compareNetMargin: string | null;
}

async function resolveDefaultFyRange(
  userId: string
): Promise<{ from: string; to: string }> {
  const res = await query<{ financial_year_start_month: number | null }>(
    `SELECT financial_year_start_month
     FROM accounting_settings
     WHERE user_id = $1
     LIMIT 1`,
    [userId]
  );
  const fyStartMonth = Number(res.rows[0]?.financial_year_start_month || 4);
  const today = todayIsoDate();
  return {
    from: getFinancialYearStart(today, fyStartMonth),
    to: today,
  };
}

export async function getProfitAndLoss(
  userId: string,
  options?: {
    from?: string;
    to?: string;
    compareFrom?: string;
    compareTo?: string;
  }
): Promise<ProfitAndLossResult> {
  let from = options?.from?.trim();
  let to = options?.to?.trim();
  if (!from || !to) {
    const def = await resolveDefaultFyRange(userId);
    from = from || def.from;
    to = to || def.to;
  }
  const range = validateDateRange(from, to);

  let compareRange: { from: string; to: string } | null = null;
  if (options?.compareFrom && options?.compareTo) {
    compareRange = validateDateRange(options.compareFrom, options.compareTo);
  } else if (options?.compareFrom || options?.compareTo) {
    throw new ReportValidationError(
      "Both compareFrom and compareTo are required for comparison"
    );
  }

  const params: unknown[] = [userId, range.from, range.to];
  const compareSelect = compareRange
    ? `,
       COALESCE(SUM(CASE WHEN e.entry_date >= $4::date AND e.entry_date <= $5::date THEN l.debit_paise ELSE 0 END), 0)::bigint::text AS cmp_debit,
       COALESCE(SUM(CASE WHEN e.entry_date >= $4::date AND e.entry_date <= $5::date THEN l.credit_paise ELSE 0 END), 0)::bigint::text AS cmp_credit`
    : "";
  if (compareRange) {
    params.push(compareRange.from, compareRange.to);
  }

  const res = await query<{
    account_id: string;
    code: string;
    name: string;
    type: AccountType;
    subtype: string | null;
    system_key: string | null;
    is_system: boolean;
    cur_debit: string;
    cur_credit: string;
    cmp_debit?: string;
    cmp_credit?: string;
  }>(
    `SELECT
       a.id AS account_id,
       a.code,
       a.name,
       a.type,
       a.subtype,
       a.system_key,
       a.is_system,
       COALESCE(SUM(CASE WHEN e.entry_date >= $2::date AND e.entry_date <= $3::date THEN l.debit_paise ELSE 0 END), 0)::bigint::text AS cur_debit,
       COALESCE(SUM(CASE WHEN e.entry_date >= $2::date AND e.entry_date <= $3::date THEN l.credit_paise ELSE 0 END), 0)::bigint::text AS cur_credit
       ${compareSelect}
     FROM accounting_accounts a
     LEFT JOIN accounting_ledger_lines l
       ON l.account_id = a.id AND l.user_id = a.user_id
     LEFT JOIN accounting_ledger_entries e
       ON e.id = l.entry_id
     WHERE a.user_id = $1
       AND a.deleted_at IS NULL
       AND a.type IN ('income', 'expense')
     GROUP BY a.id, a.code, a.name, a.type, a.subtype, a.system_key, a.is_system
     ORDER BY a.code ASC`,
    params
  );

  const hasCompare = Boolean(compareRange);
  const buckets: Record<PnlSectionKey, PnlRow[]> = {
    operating_income: [],
    cogs: [],
    operating_expenses: [],
    non_operating_income: [],
    non_operating_expenses: [],
  };

  for (const r of res.rows) {
    const sectionKey = classifyPnlAccount(r.type, r.subtype);
    if (!sectionKey) continue;

    const curDebit = Number(r.cur_debit);
    const curCredit = Number(r.cur_credit);
    const amountPaise =
      r.type === "income" ? curCredit - curDebit : curDebit - curCredit;

    let compareAmountPaise = 0;
    if (hasCompare) {
      const cmpDebit = Number(r.cmp_debit ?? 0);
      const cmpCredit = Number(r.cmp_credit ?? 0);
      compareAmountPaise =
        r.type === "income" ? cmpCredit - cmpDebit : cmpDebit - cmpCredit;
    }

    const show =
      amountPaise !== 0 ||
      (hasCompare && r.is_system && compareAmountPaise !== 0) ||
      (hasCompare && compareAmountPaise !== 0);
    if (!show) continue;

    const row: PnlRow = {
      accountId: r.account_id,
      code: r.code,
      name:
        r.subtype === "sales_returns" ||
        r.system_key === SYSTEM_KEYS.PURCHASE_RETURNS
          ? `Less: ${r.name}`
          : r.name,
      type: r.type,
      subtype: r.subtype,
      amountPaise,
      amount: fromPaise(amountPaise),
    };
    if (hasCompare) {
      const changePaise = amountPaise - compareAmountPaise;
      row.compareAmountPaise = compareAmountPaise;
      row.compareAmount = fromPaise(compareAmountPaise);
      row.changePaise = changePaise;
      row.change = fromPaise(changePaise);
      row.changePercent = computeChangePercent(amountPaise, compareAmountPaise);
    }
    buckets[sectionKey].push(row);
  }

  const buildSection = (key: PnlSectionKey, label: string): PnlSection => {
    const rows = buckets[key];
    const totalPaise = sumPaise(rows.map((r) => r.amountPaise));
    const sec: PnlSection = {
      key,
      label,
      rows,
      totalPaise,
      total: fromPaise(totalPaise),
    };
    if (hasCompare) {
      const compareTotalPaise = sumPaise(
        rows.map((r) => r.compareAmountPaise ?? 0)
      );
      const changePaise = totalPaise - compareTotalPaise;
      sec.compareTotalPaise = compareTotalPaise;
      sec.compareTotal = fromPaise(compareTotalPaise);
      sec.changePaise = changePaise;
      sec.change = fromPaise(changePaise);
      sec.changePercent = computeChangePercent(totalPaise, compareTotalPaise);
    }
    return sec;
  };

  const buildMetric = (
    amountPaise: number,
    compareAmountPaise?: number
  ): PnlSummaryMetric => {
    const m: PnlSummaryMetric = {
      amountPaise,
      amount: fromPaise(amountPaise),
    };
    if (hasCompare && compareAmountPaise !== undefined) {
      const changePaise = amountPaise - compareAmountPaise;
      m.compareAmountPaise = compareAmountPaise;
      m.compareAmount = fromPaise(compareAmountPaise);
      m.changePaise = changePaise;
      m.change = fromPaise(changePaise);
      m.changePercent = computeChangePercent(amountPaise, compareAmountPaise);
    }
    return m;
  };

  const operatingIncome = buildSection("operating_income", "Operating Income");
  const cogs = buildSection("cogs", "Cost of Goods Sold");
  const operatingExpenses = buildSection(
    "operating_expenses",
    "Operating Expenses"
  );
  const nonOperatingIncome = buildSection(
    "non_operating_income",
    "Non-operating Income"
  );
  const nonOperatingExpenses = buildSection(
    "non_operating_expenses",
    "Non-operating Expenses"
  );

  const grossProfitPaise = operatingIncome.totalPaise - cogs.totalPaise;
  const cmpGrossProfitPaise = hasCompare
    ? (operatingIncome.compareTotalPaise ?? 0) - (cogs.compareTotalPaise ?? 0)
    : undefined;

  const operatingProfitPaise = grossProfitPaise - operatingExpenses.totalPaise;
  const cmpOperatingProfitPaise =
    hasCompare && cmpGrossProfitPaise !== undefined
      ? cmpGrossProfitPaise - (operatingExpenses.compareTotalPaise ?? 0)
      : undefined;

  const netProfitPaise =
    operatingProfitPaise +
    nonOperatingIncome.totalPaise -
    nonOperatingExpenses.totalPaise;
  const cmpNetProfitPaise =
    hasCompare && cmpOperatingProfitPaise !== undefined
      ? cmpOperatingProfitPaise +
        (nonOperatingIncome.compareTotalPaise ?? 0) -
        (nonOperatingExpenses.compareTotalPaise ?? 0)
      : undefined;

  return {
    from: range.from,
    to: range.to,
    compareFrom: compareRange?.from ?? null,
    compareTo: compareRange?.to ?? null,
    operatingIncome,
    cogs,
    grossProfit: buildMetric(grossProfitPaise, cmpGrossProfitPaise),
    grossMargin: computeMarginPercent(
      grossProfitPaise,
      operatingIncome.totalPaise
    ),
    compareGrossMargin: hasCompare
      ? computeMarginPercent(
          cmpGrossProfitPaise ?? 0,
          operatingIncome.compareTotalPaise ?? 0
        )
      : null,
    operatingExpenses,
    operatingProfit: buildMetric(operatingProfitPaise, cmpOperatingProfitPaise),
    nonOperatingIncome,
    nonOperatingExpenses,
    netProfit: buildMetric(netProfitPaise, cmpNetProfitPaise),
    netMargin: computeMarginPercent(netProfitPaise, operatingIncome.totalPaise),
    compareNetMargin: hasCompare
      ? computeMarginPercent(
          cmpNetProfitPaise ?? 0,
          operatingIncome.compareTotalPaise ?? 0
        )
      : null,
  };
}

export interface BalanceSheetRow {
  accountId: string;
  code: string;
  name: string;
  type: AccountType;
  subtype: string | null;
  balancePaise: number;
  balance: string;
  isContra: boolean;
  contraNote: string | null;
  compareBalancePaise?: number;
  compareBalance?: string;
}

export interface ComputedEquityLine {
  key: "prior_years_profit" | "current_year_profit";
  label: string;
  balancePaise: number;
  balance: string;
  compareBalancePaise?: number;
  compareBalance?: string;
}

export interface BalanceSheetResult {
  asof: string;
  compareAsof: string | null;
  fyStart: string;
  assets: {
    rows: BalanceSheetRow[];
    totalPaise: number;
    total: string;
    compareTotalPaise?: number;
    compareTotal?: string;
  };
  liabilities: {
    rows: BalanceSheetRow[];
    totalPaise: number;
    total: string;
    compareTotalPaise?: number;
    compareTotal?: string;
  };
  equity: {
    rows: BalanceSheetRow[];
    computedLines: ComputedEquityLine[];
    totalPaise: number;
    total: string;
    compareTotalPaise?: number;
    compareTotal?: string;
  };
  totalLiabilitiesAndEquityPaise: number;
  totalLiabilitiesAndEquity: string;
  compareTotalLiabilitiesAndEquityPaise?: number;
  compareTotalLiabilitiesAndEquity?: string;
  differencePaise: number;
  difference: string;
  balanced: boolean;
}

export async function getBalanceSheet(
  userId: string,
  options?: { asOf?: string; compareAsOf?: string }
): Promise<BalanceSheetResult> {
  const asof = parseValidAsOfDate(options?.asOf || todayIsoDate(), "asOf date");
  const compareAsof = options?.compareAsOf
    ? parseValidAsOfDate(options.compareAsOf, "compareAsOf date")
    : null;

  const settingsRes = await query<{ financial_year_start_month: number | null }>(
    `SELECT financial_year_start_month
     FROM accounting_settings
     WHERE user_id = $1
     LIMIT 1`,
    [userId]
  );
  const fyStartMonth = Number(
    settingsRes.rows[0]?.financial_year_start_month || 4
  );
  const fyStart = getFinancialYearStart(asof, fyStartMonth);
  const compareFyStart = compareAsof
    ? getFinancialYearStart(compareAsof, fyStartMonth)
    : null;

  const bsParams: unknown[] = [userId, asof];
  const bsCmpSelect = compareAsof
    ? `,
       COALESCE(SUM(CASE WHEN e.entry_date <= $3::date THEN l.debit_paise ELSE 0 END), 0)::bigint::text AS cmp_debit,
       COALESCE(SUM(CASE WHEN e.entry_date <= $3::date THEN l.credit_paise ELSE 0 END), 0)::bigint::text AS cmp_credit`
    : "";
  if (compareAsof) bsParams.push(compareAsof);

  const profitParams: unknown[] = [userId, asof, fyStart];
  const profitCmpSelect =
    compareAsof && compareFyStart
      ? `,
         COALESCE(SUM(CASE WHEN e.entry_date < $5::date THEN l.credit_paise - l.debit_paise ELSE 0 END), 0)::bigint::text AS cmp_prior_profit,
         COALESCE(SUM(CASE WHEN e.entry_date >= $5::date AND e.entry_date <= $4::date THEN l.credit_paise - l.debit_paise ELSE 0 END), 0)::bigint::text AS cmp_current_profit`
      : "";
  if (compareAsof && compareFyStart) {
    profitParams.push(compareAsof, compareFyStart);
  }

  const [bsRes, profitRes] = await Promise.all([
    query<{
      account_id: string;
      code: string;
      name: string;
      type: AccountType;
      subtype: string | null;
      cur_debit: string;
      cur_credit: string;
      cmp_debit?: string;
      cmp_credit?: string;
    }>(
      `SELECT
         a.id AS account_id,
         a.code,
         a.name,
         a.type,
         a.subtype,
         COALESCE(SUM(CASE WHEN e.entry_date <= $2::date THEN l.debit_paise ELSE 0 END), 0)::bigint::text AS cur_debit,
         COALESCE(SUM(CASE WHEN e.entry_date <= $2::date THEN l.credit_paise ELSE 0 END), 0)::bigint::text AS cur_credit
         ${bsCmpSelect}
       FROM accounting_accounts a
       LEFT JOIN accounting_ledger_lines l
         ON l.account_id = a.id AND l.user_id = a.user_id
       LEFT JOIN accounting_ledger_entries e
         ON e.id = l.entry_id
       WHERE a.user_id = $1
         AND a.deleted_at IS NULL
         AND a.type IN ('asset', 'liability', 'equity')
       GROUP BY a.id, a.code, a.name, a.type, a.subtype
       ORDER BY a.code ASC`,
      bsParams
    ),
    query<{
      prior_profit: string;
      current_profit: string;
      cmp_prior_profit?: string;
      cmp_current_profit?: string;
    }>(
      `SELECT
         COALESCE(SUM(CASE WHEN e.entry_date < $3::date THEN l.credit_paise - l.debit_paise ELSE 0 END), 0)::bigint::text AS prior_profit,
         COALESCE(SUM(CASE WHEN e.entry_date >= $3::date AND e.entry_date <= $2::date THEN l.credit_paise - l.debit_paise ELSE 0 END), 0)::bigint::text AS current_profit
         ${profitCmpSelect}
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
       INNER JOIN accounting_accounts a ON a.id = l.account_id
       WHERE l.user_id = $1
         AND a.deleted_at IS NULL
         AND a.type IN ('income', 'expense')`,
      profitParams
    ),
  ]);

  const assetRows: BalanceSheetRow[] = [];
  const liabilityRows: BalanceSheetRow[] = [];
  const equityRows: BalanceSheetRow[] = [];

  for (const r of bsRes.rows) {
    const curDebit = Number(r.cur_debit);
    const curCredit = Number(r.cur_credit);
    const balancePaise =
      r.type === "asset" ? curDebit - curCredit : curCredit - curDebit;

    let compareBalancePaise: number | undefined;
    if (compareAsof) {
      const cmpDebit = Number(r.cmp_debit ?? 0);
      const cmpCredit = Number(r.cmp_credit ?? 0);
      compareBalancePaise =
        r.type === "asset" ? cmpDebit - cmpCredit : cmpCredit - cmpDebit;
    }

    if (
      balancePaise === 0 &&
      (!compareAsof || (compareBalancePaise ?? 0) === 0)
    ) {
      continue;
    }

    const isContra =
      (r.type === "asset" && balancePaise < 0) ||
      (r.type === "liability" && balancePaise < 0);
    const contraNote = isContra
      ? r.type === "asset"
        ? "Credit balance"
        : "Debit balance"
      : null;

    const row: BalanceSheetRow = {
      accountId: r.account_id,
      code: r.code,
      name: r.name,
      type: r.type,
      subtype: r.subtype,
      balancePaise,
      balance: fromPaise(balancePaise),
      isContra,
      contraNote,
    };
    if (compareAsof && compareBalancePaise !== undefined) {
      row.compareBalancePaise = compareBalancePaise;
      row.compareBalance = fromPaise(compareBalancePaise);
    }

    if (r.type === "asset") assetRows.push(row);
    else if (r.type === "liability") liabilityRows.push(row);
    else equityRows.push(row);
  }

  const pRow = profitRes.rows[0];
  const priorProfitPaise = Number(pRow?.prior_profit ?? 0);
  const currentProfitPaise = Number(pRow?.current_profit ?? 0);

  const computedLines: ComputedEquityLine[] = [
    {
      key: "prior_years_profit",
      label: "Profit of previous years",
      balancePaise: priorProfitPaise,
      balance: fromPaise(priorProfitPaise),
      ...(compareAsof
        ? {
            compareBalancePaise: Number(pRow?.cmp_prior_profit ?? 0),
            compareBalance: fromPaise(Number(pRow?.cmp_prior_profit ?? 0)),
          }
        : {}),
    },
    {
      key: "current_year_profit",
      label: "Profit of the current year",
      balancePaise: currentProfitPaise,
      balance: fromPaise(currentProfitPaise),
      ...(compareAsof
        ? {
            compareBalancePaise: Number(pRow?.cmp_current_profit ?? 0),
            compareBalance: fromPaise(Number(pRow?.cmp_current_profit ?? 0)),
          }
        : {}),
    },
  ];

  const totalAssetsPaise = sumPaise(assetRows.map((r) => r.balancePaise));
  const totalLiabilitiesPaise = sumPaise(
    liabilityRows.map((r) => r.balancePaise)
  );
  const totalEquityPaise =
    sumPaise(equityRows.map((r) => r.balancePaise)) +
    priorProfitPaise +
    currentProfitPaise;
  const totalLiabilitiesAndEquityPaise =
    totalLiabilitiesPaise + totalEquityPaise;
  const differencePaise = totalAssetsPaise - totalLiabilitiesAndEquityPaise;

  const cmpAssetsPaise = compareAsof
    ? sumPaise(assetRows.map((r) => r.compareBalancePaise ?? 0))
    : undefined;
  const cmpLiabilitiesPaise = compareAsof
    ? sumPaise(liabilityRows.map((r) => r.compareBalancePaise ?? 0))
    : undefined;
  const cmpEquityPaise = compareAsof
    ? sumPaise(equityRows.map((r) => r.compareBalancePaise ?? 0)) +
      Number(pRow?.cmp_prior_profit ?? 0) +
      Number(pRow?.cmp_current_profit ?? 0)
    : undefined;
  const cmpTotalLAndE =
    cmpLiabilitiesPaise !== undefined && cmpEquityPaise !== undefined
      ? cmpLiabilitiesPaise + cmpEquityPaise
      : undefined;

  return {
    asof,
    compareAsof,
    fyStart,
    assets: {
      rows: assetRows,
      totalPaise: totalAssetsPaise,
      total: fromPaise(totalAssetsPaise),
      ...(cmpAssetsPaise !== undefined
        ? {
            compareTotalPaise: cmpAssetsPaise,
            compareTotal: fromPaise(cmpAssetsPaise),
          }
        : {}),
    },
    liabilities: {
      rows: liabilityRows,
      totalPaise: totalLiabilitiesPaise,
      total: fromPaise(totalLiabilitiesPaise),
      ...(cmpLiabilitiesPaise !== undefined
        ? {
            compareTotalPaise: cmpLiabilitiesPaise,
            compareTotal: fromPaise(cmpLiabilitiesPaise),
          }
        : {}),
    },
    equity: {
      rows: equityRows,
      computedLines,
      totalPaise: totalEquityPaise,
      total: fromPaise(totalEquityPaise),
      ...(cmpEquityPaise !== undefined
        ? {
            compareTotalPaise: cmpEquityPaise,
            compareTotal: fromPaise(cmpEquityPaise),
          }
        : {}),
    },
    totalLiabilitiesAndEquityPaise,
    totalLiabilitiesAndEquity: fromPaise(totalLiabilitiesAndEquityPaise),
    ...(cmpTotalLAndE !== undefined
      ? {
          compareTotalLiabilitiesAndEquityPaise: cmpTotalLAndE,
          compareTotalLiabilitiesAndEquity: fromPaise(cmpTotalLAndE),
        }
      : {}),
    differencePaise,
    difference: fromPaise(differencePaise),
    balanced: differencePaise === 0,
  };
}

export interface CashFlowAccountBalance {
  accountId: string;
  code: string;
  name: string;
  subtype: string | null;
  openingPaise: number;
  opening: string;
  closingPaise: number;
  closing: string;
}

export interface CashFlowEntryItem {
  entryId: string;
  entryNumber: string;
  entryDate: string;
  narration: string;
  voucherType: string;
  accountName: string;
  amountPaise: number;
  amount: string;
}

export interface CashFlowCategoryRow {
  key: CashFlowCategoryKey;
  label: string;
  inflowPaise: number;
  inflow: string;
  outflowPaise: number;
  outflow: string;
  netPaise: number;
  net: string;
  entryCount: number;
}

export interface CashFlowResult {
  from: string;
  to: string;
  openingCashPaise: number;
  openingCash: string;
  categories: CashFlowCategoryRow[];
  netChangePaise: number;
  netChange: string;
  closingCashPaise: number;
  closingCash: string;
  ledgerClosingCashPaise: number;
  ledgerClosingCash: string;
  differencePaise: number;
  difference: string;
  matchesLedger: boolean;
  transfers: {
    count: number;
    volumePaise: number;
    volume: string;
  };
  accounts: CashFlowAccountBalance[];
}

export interface CashFlowRawEntry {
  entryId: string;
  entryNumber: string;
  entryDate: string;
  narration: string;
  voucherType: string;
  sourceType: string;
  reversesEntryId: string | null;
  reversedByEntryId: string | null;
  cashLines: Array<{ debit: number; credit: number }>;
  counterLines: Array<{
    accountName: string;
    type: AccountType;
    subtype: string | null;
    debit: number;
    credit: number;
  }>;
}

/**
 * Pure classification helper for cash flow entries.
 * Excludes reversed+reversal pairs when BOTH fall inside the period.
 */
export function processCashFlowEntries(
  entries: Iterable<CashFlowRawEntry>,
  origSourceTypeMap: ReadonlyMap<string, string> = new Map(),
  collectCategory?: CashFlowCategoryKey
): {
  totals: Map<CashFlowCategoryKey, { inflowPaise: number; outflowPaise: number; entryCount: number }>;
  collectedEntries: CashFlowEntryItem[];
  transferCount: number;
  transferVolumePaise: number;
} {
  const entryMap = new Map<string, CashFlowRawEntry>();
  for (const e of entries) {
    entryMap.set(e.entryId, e);
  }

  const totals = new Map<
    CashFlowCategoryKey,
    { inflowPaise: number; outflowPaise: number; entryCount: number }
  >();
  for (const c of CASH_FLOW_CATEGORIES) {
    totals.set(c.key, { inflowPaise: 0, outflowPaise: 0, entryCount: 0 });
  }

  const collectedEntries: CashFlowEntryItem[] = [];
  let transferCount = 0;
  let transferVolumePaise = 0;

  for (const entry of entryMap.values()) {
    // Exclude reversed + reversal pairs when BOTH are inside the period
    if (entry.reversedByEntryId && entryMap.has(entry.reversedByEntryId)) {
      continue;
    }
    if (entry.reversesEntryId && entryMap.has(entry.reversesEntryId)) {
      continue;
    }

    const netCashPaise = entry.cashLines.reduce(
      (acc, l) => acc + l.debit - l.credit,
      0
    );

    if (entry.counterLines.length === 0) {
      transferCount += 1;
      transferVolumePaise += entry.cashLines.reduce(
        (acc, l) => acc + l.debit,
        0
      );
      continue;
    }

    if (netCashPaise === 0) {
      continue;
    }

    const effectiveSourceType =
      entry.reversesEntryId && origSourceTypeMap.has(entry.reversesEntryId)
        ? origSourceTypeMap.get(entry.reversesEntryId)!
        : entry.sourceType;

    const absCash = Math.abs(netCashPaise);
    const isInflow = netCashPaise > 0;
    const weights = entry.counterLines.map((l) => l.debit + l.credit);
    const parts = splitByLargestRemainder(absCash, weights);

    for (let i = 0; i < entry.counterLines.length; i++) {
      const part = parts[i];
      if (part <= 0) continue;
      const counter = entry.counterLines[i];
      const key = classifyCashFlowCounter(
        counter.type,
        counter.subtype,
        effectiveSourceType
      );
      const bucket = totals.get(key)!;
      if (isInflow) {
        bucket.inflowPaise += part;
      } else {
        bucket.outflowPaise += part;
      }
      bucket.entryCount += 1;

      if (collectCategory && key === collectCategory) {
        const signed = isInflow ? part : -part;
        collectedEntries.push({
          entryId: entry.entryId,
          entryNumber: entry.entryNumber,
          entryDate: entry.entryDate,
          narration: entry.narration,
          voucherType: entry.voucherType,
          accountName: counter.accountName,
          amountPaise: signed,
          amount: fromPaise(signed),
        });
      }
    }
  }

  return {
    totals,
    collectedEntries,
    transferCount,
    transferVolumePaise,
  };
}

async function fetchCashFlowRawEntries(
  userId: string,
  from: string,
  to: string,
  cashAccountIds: string[]
): Promise<{
  entriesMap: Map<string, CashFlowRawEntry>;
  origSourceTypeMap: Map<string, string>;
}> {
  const entriesMap = new Map<string, CashFlowRawEntry>();
  const origSourceTypeMap = new Map<string, string>();
  if (cashAccountIds.length === 0) {
    return { entriesMap, origSourceTypeMap };
  }

  const cashIdSet = new Set(cashAccountIds);
  const linesRes = await query<{
    entry_id: string;
    entry_number: string;
    entry_date: string;
    narration: string;
    voucher_type: string;
    source_type: string;
    reverses_entry_id: string | null;
    reversed_by_entry_id: string | null;
    account_id: string;
    account_name: string;
    account_type: AccountType;
    account_subtype: string | null;
    debit_paise: string;
    credit_paise: string;
  }>(
    `SELECT
       e.id AS entry_id,
       e.entry_number::text AS entry_number,
       e.entry_date::text AS entry_date,
       e.narration,
       e.voucher_type,
       e.source_type,
       e.reverses_entry_id,
       e.reversed_by_entry_id,
       l.account_id,
       a.name AS account_name,
       a.type AS account_type,
       a.subtype AS account_subtype,
       l.debit_paise::text AS debit_paise,
       l.credit_paise::text AS credit_paise
     FROM accounting_ledger_entries e
     INNER JOIN accounting_ledger_lines l ON l.entry_id = e.id
     INNER JOIN accounting_accounts a ON a.id = l.account_id
     WHERE e.user_id = $1
       AND l.user_id = $1
       AND e.entry_date >= $2::date
       AND e.entry_date <= $3::date
       AND EXISTS (
         SELECT 1
         FROM accounting_ledger_lines cl
         WHERE cl.entry_id = e.id
           AND cl.user_id = $1
           AND cl.account_id = ANY($4::uuid[])
       )
     ORDER BY e.entry_date ASC, e.entry_number ASC, l.id ASC`,
    [userId, from, to, cashAccountIds]
  );

  for (const r of linesRes.rows) {
    let entry = entriesMap.get(r.entry_id);
    if (!entry) {
      entry = {
        entryId: r.entry_id,
        entryNumber: r.entry_number,
        entryDate: r.entry_date,
        narration: r.narration,
        voucherType: r.voucher_type,
        sourceType: r.source_type,
        reversesEntryId: r.reverses_entry_id,
        reversedByEntryId: r.reversed_by_entry_id,
        cashLines: [],
        counterLines: [],
      };
      entriesMap.set(r.entry_id, entry);
    }
    const debit = Number(r.debit_paise);
    const credit = Number(r.credit_paise);
    if (cashIdSet.has(r.account_id)) {
      entry.cashLines.push({ debit, credit });
    } else {
      entry.counterLines.push({
        accountName: r.account_name,
        type: r.account_type,
        subtype: r.account_subtype,
        debit,
        credit,
      });
    }
  }

  // Look up original source_type for cross-period reversals
  const missingOrigIds: string[] = [];
  for (const e of entriesMap.values()) {
    if (e.reversesEntryId && !entriesMap.has(e.reversesEntryId)) {
      missingOrigIds.push(e.reversesEntryId);
    }
  }
  if (missingOrigIds.length > 0) {
    const origRes = await query<{ id: string; source_type: string }>(
      `SELECT id, source_type
       FROM accounting_ledger_entries
       WHERE user_id = $1 AND id = ANY($2::uuid[])`,
      [userId, missingOrigIds]
    );
    for (const o of origRes.rows) {
      origSourceTypeMap.set(o.id, o.source_type);
    }
  }

  return { entriesMap, origSourceTypeMap };
}

export async function getCashFlow(
  userId: string,
  options?: { from?: string; to?: string }
): Promise<CashFlowResult> {
  let from = options?.from?.trim();
  let to = options?.to?.trim();
  if (!from || !to) {
    const def = await resolveDefaultFyRange(userId);
    from = from || def.from;
    to = to || def.to;
  }
  const range = validateDateRange(from, to);

  // 1. Load cash-like accounts + opening & closing balances via SQL aggregation
  const cashAccRes = await query<{
    account_id: string;
    code: string;
    name: string;
    subtype: string | null;
    opening_paise: string;
    closing_paise: string;
  }>(
    `SELECT
       a.id AS account_id,
       a.code,
       a.name,
       a.subtype,
       COALESCE(SUM(CASE WHEN e.entry_date < $2::date THEN l.debit_paise - l.credit_paise ELSE 0 END), 0)::bigint::text AS opening_paise,
       COALESCE(SUM(CASE WHEN e.entry_date <= $3::date THEN l.debit_paise - l.credit_paise ELSE 0 END), 0)::bigint::text AS closing_paise
     FROM accounting_accounts a
     LEFT JOIN accounting_ledger_lines l
       ON l.account_id = a.id AND l.user_id = a.user_id
     LEFT JOIN accounting_ledger_entries e
       ON e.id = l.entry_id
     WHERE a.user_id = $1
       AND a.deleted_at IS NULL
       AND a.type = 'asset'
       AND a.subtype IN ('cash', 'bank', 'upi')
     GROUP BY a.id, a.code, a.name, a.subtype
     ORDER BY a.code ASC`,
    [userId, range.from, range.to]
  );

  const accounts: CashFlowAccountBalance[] = cashAccRes.rows.map((r) => {
    const openingPaise = Number(r.opening_paise);
    const closingPaise = Number(r.closing_paise);
    return {
      accountId: r.account_id,
      code: r.code,
      name: r.name,
      subtype: r.subtype,
      openingPaise,
      opening: fromPaise(openingPaise),
      closingPaise,
      closing: fromPaise(closingPaise),
    };
  });

  const cashAccountIds = accounts.map((a) => a.accountId);
  const openingCashPaise = sumPaise(accounts.map((a) => a.openingPaise));
  const ledgerClosingCashPaise = sumPaise(accounts.map((a) => a.closingPaise));

  const totals = new Map<
    CashFlowCategoryKey,
    { inflowPaise: number; outflowPaise: number; entryCount: number }
  >();
  for (const c of CASH_FLOW_CATEGORIES) {
    totals.set(c.key, { inflowPaise: 0, outflowPaise: 0, entryCount: 0 });
  }
  let transferCount = 0;
  let transferVolumePaise = 0;

  if (cashAccountIds.length > 0) {
    // Aggregate single-counter-line entries, transfers, and reversed-pair exclusion in SQL.
    // Multi-counter-line entries (>1 counter line) are returned for exact largest-remainder splitting.
    const [sqlAggRes, multiRes] = await Promise.all([
      query<{
        cat_key: CashFlowCategoryKey | "transfer";
        inflow_paise: string;
        outflow_paise: string;
        entry_count: string;
        transfer_vol: string;
      }>(
        `WITH period_cash_entries AS (
           SELECT e.id,
                  COALESCE(orig.source_type, e.source_type) AS eff_source_type,
                  SUM(CASE WHEN l.account_id = ANY($4::uuid[]) THEN l.debit_paise - l.credit_paise ELSE 0 END) AS net_cash,
                  SUM(CASE WHEN l.account_id = ANY($4::uuid[]) THEN l.debit_paise ELSE 0 END) AS cash_debit,
                  COUNT(*) FILTER (WHERE NOT (l.account_id = ANY($4::uuid[]))) AS counter_count,
                  MAX(CASE WHEN NOT (l.account_id = ANY($4::uuid[])) THEN a.type END) AS single_type,
                  MAX(CASE WHEN NOT (l.account_id = ANY($4::uuid[])) THEN a.subtype END) AS single_subtype
           FROM accounting_ledger_entries e
           LEFT JOIN accounting_ledger_entries rev_by
             ON rev_by.id = e.reversed_by_entry_id
            AND rev_by.user_id = $1
            AND rev_by.entry_date >= $2::date
            AND rev_by.entry_date <= $3::date
           LEFT JOIN accounting_ledger_entries rev_of
             ON rev_of.id = e.reverses_entry_id
            AND rev_of.user_id = $1
            AND rev_of.entry_date >= $2::date
            AND rev_of.entry_date <= $3::date
           LEFT JOIN accounting_ledger_entries orig
             ON orig.id = e.reverses_entry_id
            AND orig.user_id = $1
           INNER JOIN accounting_ledger_lines l ON l.entry_id = e.id AND l.user_id = $1
           INNER JOIN accounting_accounts a ON a.id = l.account_id
           WHERE e.user_id = $1
             AND e.entry_date >= $2::date
             AND e.entry_date <= $3::date
             AND rev_by.id IS NULL
             AND rev_of.id IS NULL
             AND EXISTS (
               SELECT 1 FROM accounting_ledger_lines cl
               WHERE cl.entry_id = e.id AND cl.user_id = $1 AND cl.account_id = ANY($4::uuid[])
             )
           GROUP BY e.id, COALESCE(orig.source_type, e.source_type)
         )
         SELECT
           CASE
             WHEN counter_count = 0 THEN 'transfer'
             WHEN eff_source_type IN ('opening_balance', 'opening_stock') THEN 'opening'
             WHEN single_subtype = 'receivable' THEN 'customers'
             WHEN single_subtype = 'payable' THEN 'vendors'
             WHEN single_type = 'income' THEN 'other_income'
             WHEN single_type = 'expense' THEN 'expenses'
             WHEN single_subtype = 'tax' THEN 'taxes'
             WHEN single_type = 'equity' OR single_subtype IN ('capital', 'drawings', 'opening', 'retained') THEN 'equity'
             WHEN single_subtype = 'inventory' THEN 'inventory'
             ELSE 'other'
           END AS cat_key,
           COALESCE(SUM(CASE WHEN counter_count = 1 AND net_cash > 0 THEN net_cash ELSE 0 END), 0)::bigint::text AS inflow_paise,
           COALESCE(SUM(CASE WHEN counter_count = 1 AND net_cash < 0 THEN -net_cash ELSE 0 END), 0)::bigint::text AS outflow_paise,
           COUNT(*) FILTER (WHERE counter_count = 0 OR (counter_count = 1 AND net_cash <> 0))::text AS entry_count,
           COALESCE(SUM(CASE WHEN counter_count = 0 THEN cash_debit ELSE 0 END), 0)::bigint::text AS transfer_vol
         FROM period_cash_entries
         WHERE counter_count <= 1
         GROUP BY 1`,
        [userId, range.from, range.to, cashAccountIds]
      ),
      query<{
        entry_id: string;
        entry_number: string;
        entry_date: string;
        narration: string;
        voucher_type: string;
        eff_source_type: string;
        account_id: string;
        account_name: string;
        account_type: AccountType;
        account_subtype: string | null;
        debit_paise: string;
        credit_paise: string;
      }>(
        `WITH multi_entries AS (
           SELECT e.id, COALESCE(orig.source_type, e.source_type) AS eff_source_type
           FROM accounting_ledger_entries e
           LEFT JOIN accounting_ledger_entries rev_by
             ON rev_by.id = e.reversed_by_entry_id
            AND rev_by.user_id = $1
            AND rev_by.entry_date >= $2::date
            AND rev_by.entry_date <= $3::date
           LEFT JOIN accounting_ledger_entries rev_of
             ON rev_of.id = e.reverses_entry_id
            AND rev_of.user_id = $1
            AND rev_of.entry_date >= $2::date
            AND rev_of.entry_date <= $3::date
           LEFT JOIN accounting_ledger_entries orig
             ON orig.id = e.reverses_entry_id
            AND orig.user_id = $1
           INNER JOIN accounting_ledger_lines l ON l.entry_id = e.id AND l.user_id = $1
           WHERE e.user_id = $1
             AND e.entry_date >= $2::date
             AND e.entry_date <= $3::date
             AND rev_by.id IS NULL
             AND rev_of.id IS NULL
             AND EXISTS (
               SELECT 1 FROM accounting_ledger_lines cl
               WHERE cl.entry_id = e.id AND cl.user_id = $1 AND cl.account_id = ANY($4::uuid[])
             )
           GROUP BY e.id, COALESCE(orig.source_type, e.source_type)
           HAVING COUNT(*) FILTER (WHERE NOT (l.account_id = ANY($4::uuid[]))) > 1
         )
         SELECT e.id AS entry_id, e.entry_number::text AS entry_number,
                e.entry_date::text AS entry_date, e.narration, e.voucher_type,
                me.eff_source_type,
                l.account_id, a.name AS account_name, a.type AS account_type,
                a.subtype AS account_subtype, l.debit_paise::text AS debit_paise,
                l.credit_paise::text AS credit_paise
         FROM multi_entries me
         INNER JOIN accounting_ledger_entries e ON e.id = me.id
         INNER JOIN accounting_ledger_lines l ON l.entry_id = e.id AND l.user_id = $1
         INNER JOIN accounting_accounts a ON a.id = l.account_id
         ORDER BY e.entry_date ASC, e.entry_number ASC, l.id ASC`,
        [userId, range.from, range.to, cashAccountIds]
      ),
    ]);

    for (const r of sqlAggRes.rows) {
      if (r.cat_key === "transfer") {
        transferCount += Number(r.entry_count);
        transferVolumePaise += Number(r.transfer_vol);
      } else {
        const b = totals.get(r.cat_key);
        if (b) {
          b.inflowPaise += Number(r.inflow_paise);
          b.outflowPaise += Number(r.outflow_paise);
          b.entryCount += Number(r.entry_count);
        }
      }
    }

    if (multiRes.rows.length > 0) {
      const cashIdSet = new Set(cashAccountIds);
      const multiMap = new Map<string, CashFlowRawEntry>();
      for (const r of multiRes.rows) {
        let entry = multiMap.get(r.entry_id);
        if (!entry) {
          entry = {
            entryId: r.entry_id,
            entryNumber: r.entry_number,
            entryDate: r.entry_date,
            narration: r.narration,
            voucherType: r.voucher_type,
            sourceType: r.eff_source_type,
            reversesEntryId: null,
            reversedByEntryId: null,
            cashLines: [],
            counterLines: [],
          };
          multiMap.set(r.entry_id, entry);
        }
        const debit = Number(r.debit_paise);
        const credit = Number(r.credit_paise);
        if (cashIdSet.has(r.account_id)) {
          entry.cashLines.push({ debit, credit });
        } else {
          entry.counterLines.push({
            accountName: r.account_name,
            type: r.account_type,
            subtype: r.account_subtype,
            debit,
            credit,
          });
        }
      }
      const multiProcessed = processCashFlowEntries(multiMap.values());
      for (const [k, v] of multiProcessed.totals.entries()) {
        const b = totals.get(k)!;
        b.inflowPaise += v.inflowPaise;
        b.outflowPaise += v.outflowPaise;
        b.entryCount += v.entryCount;
      }
    }
  }

  const categories: CashFlowCategoryRow[] = CASH_FLOW_CATEGORIES.map((c) => {
    const st = totals.get(c.key)!;
    const netPaise = st.inflowPaise - st.outflowPaise;
    return {
      key: c.key,
      label: c.label,
      inflowPaise: st.inflowPaise,
      inflow: fromPaise(st.inflowPaise),
      outflowPaise: st.outflowPaise,
      outflow: fromPaise(st.outflowPaise),
      netPaise,
      net: fromPaise(netPaise),
      entryCount: st.entryCount,
    };
  });

  const netChangePaise = sumPaise(categories.map((c) => c.netPaise));
  const closingCashPaise = openingCashPaise + netChangePaise;
  const differencePaise = closingCashPaise - ledgerClosingCashPaise;

  return {
    from: range.from,
    to: range.to,
    openingCashPaise,
    openingCash: fromPaise(openingCashPaise),
    categories,
    netChangePaise,
    netChange: fromPaise(netChangePaise),
    closingCashPaise,
    closingCash: fromPaise(closingCashPaise),
    ledgerClosingCashPaise,
    ledgerClosingCash: fromPaise(ledgerClosingCashPaise),
    differencePaise,
    difference: fromPaise(differencePaise),
    matchesLedger: differencePaise === 0,
    transfers: {
      count: transferCount,
      volumePaise: transferVolumePaise,
      volume: fromPaise(transferVolumePaise),
    },
    accounts,
  };
}

export async function getCashFlowCategoryEntries(
  userId: string,
  options: {
    from?: string;
    to?: string;
    category: CashFlowCategoryKey;
    page?: number;
    pageSize?: number;
  }
): Promise<{
  from: string;
  to: string;
  category: CashFlowCategoryKey;
  entries: CashFlowEntryItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}> {
  let from = options.from?.trim();
  let to = options.to?.trim();
  if (!from || !to) {
    const def = await resolveDefaultFyRange(userId);
    from = from || def.from;
    to = to || def.to;
  }
  const range = validateDateRange(from, to);

  const cashAccRes = await query<{ id: string }>(
    `SELECT id
     FROM accounting_accounts
     WHERE user_id = $1
       AND deleted_at IS NULL
       AND type = 'asset'
       AND subtype IN ('cash', 'bank', 'upi')`,
    [userId]
  );
  const cashAccountIds = cashAccRes.rows.map((r) => r.id);

  const { entriesMap, origSourceTypeMap } = await fetchCashFlowRawEntries(
    userId,
    range.from,
    range.to,
    cashAccountIds
  );

  const { collectedEntries } = processCashFlowEntries(
    entriesMap.values(),
    origSourceTypeMap,
    options.category
  );

  const page = Math.max(1, Math.trunc(options.page || 1));
  const pageSize = Math.min(200, Math.max(1, Math.trunc(options.pageSize || 25)));
  const total = collectedEntries.length;
  const start = (page - 1) * pageSize;
  const entries = collectedEntries.slice(start, start + pageSize);

  return {
    from: range.from,
    to: range.to,
    category: options.category,
    entries,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}
