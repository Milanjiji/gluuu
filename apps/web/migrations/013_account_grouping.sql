-- 013_account_grouping.sql: Normalize subtypes on seeded system accounts (never touches custom accounts)

UPDATE accounting_accounts
SET subtype = CASE system_key
  -- Income
  WHEN 'sales' THEN 'sales'
  WHEN 'other_income' THEN 'other_income'
  WHEN 'discount_received' THEN 'other_income'
  WHEN 'round_off_income' THEN 'round_off'
  -- Expense
  WHEN 'cogs' THEN 'cogs'
  WHEN 'purchases' THEN 'cogs'
  WHEN 'expense_rent' THEN 'operating_expense'
  WHEN 'expense_salary' THEN 'operating_expense'
  WHEN 'expense_travel' THEN 'operating_expense'
  WHEN 'expense_office' THEN 'operating_expense'
  WHEN 'expense_utilities' THEN 'operating_expense'
  WHEN 'expense_other' THEN 'operating_expense'
  WHEN 'discount_given' THEN 'operating_expense'
  WHEN 'round_off_expense' THEN 'round_off'
  -- Asset
  WHEN 'cash' THEN 'cash'
  WHEN 'bank' THEN 'bank'
  WHEN 'upi' THEN 'upi'
  WHEN 'accounts_receivable' THEN 'receivable'
  WHEN 'inventory' THEN 'inventory'
  WHEN 'gst_input_cgst' THEN 'tax'
  WHEN 'gst_input_sgst' THEN 'tax'
  WHEN 'gst_input_igst' THEN 'tax'
  WHEN 'tds_receivable' THEN 'tax'
  WHEN 'vendor_advances' THEN 'advance'
  -- Liability
  WHEN 'accounts_payable' THEN 'payable'
  WHEN 'gst_output_cgst' THEN 'tax'
  WHEN 'gst_output_sgst' THEN 'tax'
  WHEN 'gst_output_igst' THEN 'tax'
  WHEN 'tds_payable' THEN 'tax'
  WHEN 'customer_advances' THEN 'advance'
  -- Equity
  WHEN 'owner_capital' THEN 'capital'
  WHEN 'owner_drawings' THEN 'drawings'
  WHEN 'opening_balance_equity' THEN 'opening'
  WHEN 'retained_earnings' THEN 'retained'
  ELSE subtype
END,
updated_at = NOW()
WHERE is_system = TRUE
  AND system_key IN (
    'sales', 'other_income', 'discount_received', 'round_off_income',
    'cogs', 'purchases', 'expense_rent', 'expense_salary', 'expense_travel',
    'expense_office', 'expense_utilities', 'expense_other', 'discount_given',
    'round_off_expense', 'cash', 'bank', 'upi', 'accounts_receivable',
    'inventory', 'gst_input_cgst', 'gst_input_sgst', 'gst_input_igst',
    'tds_receivable', 'vendor_advances', 'accounts_payable',
    'gst_output_cgst', 'gst_output_sgst', 'gst_output_igst', 'tds_payable',
    'customer_advances', 'owner_capital', 'owner_drawings',
    'opening_balance_equity', 'retained_earnings'
  );
