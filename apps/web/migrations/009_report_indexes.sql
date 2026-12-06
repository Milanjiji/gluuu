-- 009_report_indexes.sql: Composite indexes for ledger reports, trial balance, party balances, voucher register, and day book

CREATE INDEX IF NOT EXISTS accounting_ledger_lines_user_account_entry_idx
  ON accounting_ledger_lines (user_id, account_id, entry_id);

CREATE INDEX IF NOT EXISTS accounting_ledger_lines_user_contact_account_idx
  ON accounting_ledger_lines (user_id, contact_id, account_id);

CREATE INDEX IF NOT EXISTS accounting_ledger_entries_user_date_number_idx
  ON accounting_ledger_entries (user_id, entry_date, entry_number);

CREATE INDEX IF NOT EXISTS accounting_ledger_entries_user_voucher_date_idx
  ON accounting_ledger_entries (user_id, voucher_type, entry_date);
