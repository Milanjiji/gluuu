-- 005_chart_of_accounts.sql: Chart of accounts table and default system accounts seed

CREATE TABLE IF NOT EXISTS accounting_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('asset', 'liability', 'equity', 'income', 'expense')),
  subtype TEXT NULL,
  parent_id UUID NULL REFERENCES accounting_accounts(id),
  system_key TEXT NULL,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  description TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS accounting_accounts_user_code_idx
  ON accounting_accounts (user_id, code)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS accounting_accounts_user_name_lower_idx
  ON accounting_accounts (user_id, lower(name))
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS accounting_accounts_user_system_key_idx
  ON accounting_accounts (user_id, system_key)
  WHERE system_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS accounting_accounts_user_type_idx
  ON accounting_accounts (user_id, type);

ALTER TABLE accounting_accounts ENABLE ROW LEVEL SECURITY;

-- Seed default system accounts for every existing user in auth_users (idempotent)
INSERT INTO accounting_accounts (user_id, code, name, type, subtype, system_key, is_system, is_active)
SELECT u.id, v.code, v.name, v.type, v.subtype, v.system_key, TRUE, TRUE
FROM auth_users u
CROSS JOIN (
  VALUES
    -- Assets
    ('1000', 'Cash', 'asset', 'cash', 'cash'),
    ('1010', 'Bank', 'asset', 'bank', 'bank'),
    ('1020', 'UPI', 'asset', 'bank', 'upi'),
    ('1100', 'Accounts Receivable', 'asset', 'receivable', 'accounts_receivable'),
    ('1200', 'Inventory', 'asset', 'inventory', 'inventory'),
    ('1300', 'GST Input CGST', 'asset', 'tax', 'gst_input_cgst'),
    ('1310', 'GST Input SGST', 'asset', 'tax', 'gst_input_sgst'),
    ('1320', 'GST Input IGST', 'asset', 'tax', 'gst_input_igst'),
    ('1400', 'TDS Receivable', 'asset', 'tax', 'tds_receivable'),
    ('1500', 'Advances to Vendors', 'asset', 'other', 'vendor_advances'),
    -- Liabilities
    ('2000', 'Accounts Payable', 'liability', 'payable', 'accounts_payable'),
    ('2100', 'GST Output CGST', 'liability', 'tax', 'gst_output_cgst'),
    ('2110', 'GST Output SGST', 'liability', 'tax', 'gst_output_sgst'),
    ('2120', 'GST Output IGST', 'liability', 'tax', 'gst_output_igst'),
    ('2200', 'TDS Payable', 'liability', 'tax', 'tds_payable'),
    ('2300', 'Customer Advances', 'liability', 'other', 'customer_advances'),
    -- Equity
    ('3000', 'Owner''s Capital', 'equity', 'other', 'owner_capital'),
    ('3100', 'Owner''s Drawings', 'equity', 'other', 'owner_drawings'),
    ('3200', 'Opening Balance Equity', 'equity', 'other', 'opening_balance_equity'),
    ('3300', 'Retained Earnings', 'equity', 'other', 'retained_earnings'),
    -- Income
    ('4000', 'Sales', 'income', 'other', 'sales'),
    ('4100', 'Other Income', 'income', 'other', 'other_income'),
    ('4200', 'Discount Received', 'income', 'other', 'discount_received'),
    ('4300', 'Round Off Income', 'income', 'other', 'round_off_income'),
    -- Expenses
    ('5000', 'Cost of Goods Sold', 'expense', 'cogs', 'cogs'),
    ('5100', 'Purchases', 'expense', 'cogs', 'purchases'),
    ('5200', 'Rent', 'expense', 'operating_expense', 'expense_rent'),
    ('5210', 'Salary', 'expense', 'operating_expense', 'expense_salary'),
    ('5220', 'Travel', 'expense', 'operating_expense', 'expense_travel'),
    ('5230', 'Office', 'expense', 'operating_expense', 'expense_office'),
    ('5240', 'Utilities', 'expense', 'operating_expense', 'expense_utilities'),
    ('5290', 'Other Expenses', 'expense', 'operating_expense', 'expense_other'),
    ('5300', 'Discount Given', 'expense', 'other', 'discount_given'),
    ('5400', 'Round Off Expense', 'expense', 'other', 'round_off_expense')
) AS v(code, name, type, subtype, system_key)
ON CONFLICT DO NOTHING;
