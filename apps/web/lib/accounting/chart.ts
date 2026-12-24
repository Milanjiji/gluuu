import type { PoolClient, QueryResult, QueryResultRow } from "pg";
import { query } from "@/lib/db";

export const ACCOUNT_TYPES = [
  "asset",
  "liability",
  "equity",
  "income",
  "expense",
] as const;

export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const ACCOUNT_SUBTYPES = [
  "cash",
  "bank",
  "upi",
  "receivable",
  "payable",
  "tax",
  "inventory",
  "advance",
  "capital",
  "drawings",
  "opening",
  "retained",
  "sales",
  "sales_returns",
  "other_income",
  "round_off",
  "cogs",
  "operating_expense",
  "other",
] as const;

export type AccountSubtype = (typeof ACCOUNT_SUBTYPES)[number];

export const SUBTYPES_BY_TYPE: Record<AccountType, readonly AccountSubtype[]> = {
  asset: ["cash", "bank", "upi", "receivable", "inventory", "tax", "advance", "other"],
  liability: ["payable", "tax", "advance", "other"],
  equity: ["capital", "drawings", "opening", "retained", "other"],
  income: ["sales", "sales_returns", "other_income", "round_off", "other"],
  expense: ["operating_expense", "cogs", "round_off", "other"],
};

export const SYSTEM_KEYS = {
  CASH: "cash",
  BANK: "bank",
  UPI: "upi",
  ACCOUNTS_RECEIVABLE: "accounts_receivable",
  INVENTORY: "inventory",
  GST_INPUT_CGST: "gst_input_cgst",
  GST_INPUT_SGST: "gst_input_sgst",
  GST_INPUT_IGST: "gst_input_igst",
  TDS_RECEIVABLE: "tds_receivable",
  VENDOR_ADVANCES: "vendor_advances",
  ACCOUNTS_PAYABLE: "accounts_payable",
  GRNI: "grni",
  GST_OUTPUT_CGST: "gst_output_cgst",
  GST_OUTPUT_SGST: "gst_output_sgst",
  GST_OUTPUT_IGST: "gst_output_igst",
  TDS_PAYABLE: "tds_payable",
  CUSTOMER_ADVANCES: "customer_advances",
  STAFF_CHANGE_PAYABLE: "staff_change_payable",
  OWNER_CAPITAL: "owner_capital",
  OWNER_DRAWINGS: "owner_drawings",
  OPENING_BALANCE_EQUITY: "opening_balance_equity",
  RETAINED_EARNINGS: "retained_earnings",
  SALES: "sales",
  SALES_RETURNS: "sales_returns",
  OTHER_INCOME: "other_income",
  DISCOUNT_RECEIVED: "discount_received",
  ROUND_OFF_INCOME: "round_off_income",
  COGS: "cogs",
  PURCHASES: "purchases",
  PURCHASE_RETURNS: "purchase_returns",
  EXPENSE_RENT: "expense_rent",
  EXPENSE_SALARY: "expense_salary",
  EXPENSE_TRAVEL: "expense_travel",
  EXPENSE_OFFICE: "expense_office",
  EXPENSE_UTILITIES: "expense_utilities",
  EXPENSE_OTHER: "expense_other",
  DISCOUNT_GIVEN: "discount_given",
  ROUND_OFF_EXPENSE: "round_off_expense",
} as const;

export type SystemAccountKey = (typeof SYSTEM_KEYS)[keyof typeof SYSTEM_KEYS];

export interface DefaultAccountSeed {
  code: string;
  name: string;
  type: AccountType;
  subtype: AccountSubtype;
  system_key: SystemAccountKey;
}

export const DEFAULT_ACCOUNTS: readonly DefaultAccountSeed[] = [
  // Assets
  { code: "1000", name: "Cash", type: "asset", subtype: "cash", system_key: SYSTEM_KEYS.CASH },
  { code: "1010", name: "Bank", type: "asset", subtype: "bank", system_key: SYSTEM_KEYS.BANK },
  { code: "1020", name: "UPI", type: "asset", subtype: "upi", system_key: SYSTEM_KEYS.UPI },
  { code: "1100", name: "Accounts Receivable", type: "asset", subtype: "receivable", system_key: SYSTEM_KEYS.ACCOUNTS_RECEIVABLE },
  { code: "1200", name: "Inventory", type: "asset", subtype: "inventory", system_key: SYSTEM_KEYS.INVENTORY },
  { code: "1300", name: "GST Input CGST", type: "asset", subtype: "tax", system_key: SYSTEM_KEYS.GST_INPUT_CGST },
  { code: "1310", name: "GST Input SGST", type: "asset", subtype: "tax", system_key: SYSTEM_KEYS.GST_INPUT_SGST },
  { code: "1320", name: "GST Input IGST", type: "asset", subtype: "tax", system_key: SYSTEM_KEYS.GST_INPUT_IGST },
  { code: "1400", name: "TDS Receivable", type: "asset", subtype: "tax", system_key: SYSTEM_KEYS.TDS_RECEIVABLE },
  { code: "1500", name: "Advances to Vendors", type: "asset", subtype: "advance", system_key: SYSTEM_KEYS.VENDOR_ADVANCES },
  // Liabilities
  { code: "2000", name: "Accounts Payable", type: "liability", subtype: "payable", system_key: SYSTEM_KEYS.ACCOUNTS_PAYABLE },
  { code: "2050", name: "Goods Received Not Billed", type: "liability", subtype: "other", system_key: SYSTEM_KEYS.GRNI },
  { code: "2100", name: "GST Output CGST", type: "liability", subtype: "tax", system_key: SYSTEM_KEYS.GST_OUTPUT_CGST },
  { code: "2110", name: "GST Output SGST", type: "liability", subtype: "tax", system_key: SYSTEM_KEYS.GST_OUTPUT_SGST },
  { code: "2120", name: "GST Output IGST", type: "liability", subtype: "tax", system_key: SYSTEM_KEYS.GST_OUTPUT_IGST },
  { code: "2200", name: "TDS Payable", type: "liability", subtype: "tax", system_key: SYSTEM_KEYS.TDS_PAYABLE },
  { code: "2300", name: "Customer Advances", type: "liability", subtype: "advance", system_key: SYSTEM_KEYS.CUSTOMER_ADVANCES },
  { code: "2350", name: "Staff Change Payable", type: "liability", subtype: "other", system_key: SYSTEM_KEYS.STAFF_CHANGE_PAYABLE },
  // Equity
  { code: "3000", name: "Owner's Capital", type: "equity", subtype: "capital", system_key: SYSTEM_KEYS.OWNER_CAPITAL },
  { code: "3100", name: "Owner's Drawings", type: "equity", subtype: "drawings", system_key: SYSTEM_KEYS.OWNER_DRAWINGS },
  { code: "3200", name: "Opening Balance Equity", type: "equity", subtype: "opening", system_key: SYSTEM_KEYS.OPENING_BALANCE_EQUITY },
  { code: "3300", name: "Retained Earnings", type: "equity", subtype: "retained", system_key: SYSTEM_KEYS.RETAINED_EARNINGS },
  // Income
  { code: "4000", name: "Sales", type: "income", subtype: "sales", system_key: SYSTEM_KEYS.SALES },
  { code: "4050", name: "Sales Returns", type: "income", subtype: "sales_returns", system_key: SYSTEM_KEYS.SALES_RETURNS },
  { code: "4100", name: "Other Income", type: "income", subtype: "other_income", system_key: SYSTEM_KEYS.OTHER_INCOME },
  { code: "4200", name: "Discount Received", type: "income", subtype: "other_income", system_key: SYSTEM_KEYS.DISCOUNT_RECEIVED },
  { code: "4300", name: "Round Off Income", type: "income", subtype: "round_off", system_key: SYSTEM_KEYS.ROUND_OFF_INCOME },
  // Expenses
  { code: "5000", name: "Cost of Goods Sold", type: "expense", subtype: "cogs", system_key: SYSTEM_KEYS.COGS },
  { code: "5100", name: "Purchases", type: "expense", subtype: "cogs", system_key: SYSTEM_KEYS.PURCHASES },
  { code: "5150", name: "Purchase Returns", type: "expense", subtype: "cogs", system_key: SYSTEM_KEYS.PURCHASE_RETURNS },
  { code: "5200", name: "Rent", type: "expense", subtype: "operating_expense", system_key: SYSTEM_KEYS.EXPENSE_RENT },
  { code: "5210", name: "Salary", type: "expense", subtype: "operating_expense", system_key: SYSTEM_KEYS.EXPENSE_SALARY },
  { code: "5220", name: "Travel", type: "expense", subtype: "operating_expense", system_key: SYSTEM_KEYS.EXPENSE_TRAVEL },
  { code: "5230", name: "Office", type: "expense", subtype: "operating_expense", system_key: SYSTEM_KEYS.EXPENSE_OFFICE },
  { code: "5240", name: "Utilities", type: "expense", subtype: "operating_expense", system_key: SYSTEM_KEYS.EXPENSE_UTILITIES },
  { code: "5290", name: "Other Expenses", type: "expense", subtype: "operating_expense", system_key: SYSTEM_KEYS.EXPENSE_OTHER },
  { code: "5300", name: "Discount Given", type: "expense", subtype: "operating_expense", system_key: SYSTEM_KEYS.DISCOUNT_GIVEN },
  { code: "5400", name: "Round Off Expense", type: "expense", subtype: "round_off", system_key: SYSTEM_KEYS.ROUND_OFF_EXPENSE },
] as const;

export interface AccountingAccount {
  id: string;
  user_id: string;
  code: string;
  name: string;
  type: AccountType;
  subtype: string | null;
  parent_id: string | null;
  system_key: string | null;
  is_system: boolean;
  is_active: boolean;
  description: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

function runQuery<T extends QueryResultRow>(
  client: PoolClient | undefined,
  text: string,
  params: unknown[]
): Promise<QueryResult<T>> {
  if (client) {
    return client.query<T>(text, params);
  }
  return query<T>(text, params);
}

const seededUsersCache = new Set<string>();

/**
 * Idempotently seeds all 34 default system accounts for `userId`.
 * Safe to call concurrently via ON CONFLICT DO NOTHING.
 */
export async function ensureDefaultAccounts(
  userId: string,
  client?: PoolClient
): Promise<void> {
  if (!client && seededUsersCache.has(userId)) {
    return;
  }

  const codes = DEFAULT_ACCOUNTS.map((a) => a.code);
  const names = DEFAULT_ACCOUNTS.map((a) => a.name);
  const types = DEFAULT_ACCOUNTS.map((a) => a.type);
  const subtypes = DEFAULT_ACCOUNTS.map((a) => a.subtype);
  const keys = DEFAULT_ACCOUNTS.map((a) => a.system_key);

  await runQuery(
    client,
    `INSERT INTO accounting_accounts (user_id, code, name, type, subtype, system_key, is_system, is_active)
     SELECT $1::uuid, t.code, t.name, t.type, t.subtype, t.system_key, TRUE, TRUE
     FROM UNNEST($2::text[], $3::text[], $4::text[], $5::text[], $6::text[])
       AS t(code, name, type, subtype, system_key)
     ON CONFLICT DO NOTHING`,
    [userId, codes, names, types, subtypes, keys]
  );

  seededUsersCache.add(userId);
}

export function clearSeededAccountsCache(userId?: string): void {
  if (userId) seededUsersCache.delete(userId);
  else seededUsersCache.clear();
}

export async function getAccountBySystemKey(
  userId: string,
  key: SystemAccountKey,
  client?: PoolClient
): Promise<AccountingAccount> {
  const res = await runQuery<AccountingAccount>(
    client,
    `SELECT *
     FROM accounting_accounts
     WHERE user_id = $1 AND system_key = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [userId, key]
  );
  const row = res.rows[0];
  if (!row) {
    throw new Error(
      `System account "${key}" not found for user ${userId}. Ensure default accounts are seeded.`
    );
  }
  return row;
}

export async function listAccounts(
  userId: string,
  filters?: {
    type?: AccountType;
    active?: boolean;
    q?: string;
  },
  client?: PoolClient
): Promise<AccountingAccount[]> {
  const conditions: string[] = ["user_id = $1", "deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (filters?.type) {
    params.push(filters.type);
    conditions.push(`type = $${params.length}`);
  }

  if (filters?.active !== undefined) {
    params.push(filters.active);
    conditions.push(`is_active = $${params.length}`);
  }

  if (filters?.q && filters.q.trim() !== "") {
    params.push(`%${filters.q.trim()}%`);
    conditions.push(
      `(code ILIKE $${params.length} OR name ILIKE $${params.length} OR COALESCE(subtype, '') ILIKE $${params.length})`
    );
  }

  const res = await runQuery<AccountingAccount>(
    client,
    `SELECT *
     FROM accounting_accounts
     WHERE ${conditions.join(" AND ")}
     ORDER BY code ASC, name ASC`,
    params
  );

  return res.rows;
}

/**
 * Checks whether an account has any ledger postings.
 */
export async function accountHasPostings(accountId: string): Promise<boolean> {
  const res = await query<{ exists: number }>(
    `SELECT 1 AS exists
     FROM accounting_ledger_lines
     WHERE account_id = $1
     LIMIT 1`,
    [accountId]
  );
  return res.rows.length > 0;
}
