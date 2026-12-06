-- 008_post_expenses_transfers_opening.sql: Expenses, transfers, contacts opening balances, and is_reversal

-- a. Delete all rows from old expense/transfer/journal tables, then drop old journal tables
DELETE FROM accounting_expenses;
DELETE FROM accounting_transfers;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'accounting_journal_lines') THEN
    DELETE FROM accounting_journal_lines;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'accounting_journal_entries') THEN
    DELETE FROM accounting_journal_entries;
  END IF;
END $$;

DROP TABLE IF EXISTS accounting_journal_lines;
DROP TABLE IF EXISTS accounting_journal_entries;

-- b. Update accounting_expenses: drop category, add expense_account_id, GST breakdown, and checks
DROP INDEX IF EXISTS accounting_expenses_user_category_idx;

ALTER TABLE accounting_expenses
  DROP COLUMN IF EXISTS category,
  ADD COLUMN IF NOT EXISTS expense_account_id UUID NOT NULL REFERENCES accounting_accounts(id),
  ADD COLUMN IF NOT EXISTS is_inter_state BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS cgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS igst_amount NUMERIC(12,2) NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS accounting_expenses_user_account_idx
  ON accounting_expenses (user_id, expense_account_id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'accounting_expenses_amount_positive') THEN
    ALTER TABLE accounting_expenses
      ADD CONSTRAINT accounting_expenses_amount_positive CHECK (amount > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'accounting_expenses_gst_non_negative') THEN
    ALTER TABLE accounting_expenses
      ADD CONSTRAINT accounting_expenses_gst_non_negative CHECK (gst_amount >= 0);
  END IF;
END $$;

-- c. Update accounting_transfers: replace text from_account/to_account with UUID account references
ALTER TABLE accounting_transfers
  DROP COLUMN IF EXISTS from_account,
  DROP COLUMN IF EXISTS to_account,
  ADD COLUMN IF NOT EXISTS from_account_id UUID NOT NULL REFERENCES accounting_accounts(id),
  ADD COLUMN IF NOT EXISTS to_account_id UUID NOT NULL REFERENCES accounting_accounts(id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'accounting_transfers_distinct_accounts') THEN
    ALTER TABLE accounting_transfers
      ADD CONSTRAINT accounting_transfers_distinct_accounts CHECK (from_account_id <> to_account_id);
  END IF;
END $$;

-- d. Update accounting_contacts: add opening_balance_side and is_active
ALTER TABLE accounting_contacts
  ADD COLUMN IF NOT EXISTS opening_balance_side TEXT NOT NULL DEFAULT 'receivable',
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'accounting_contacts_opening_side_check') THEN
    ALTER TABLE accounting_contacts
      ADD CONSTRAINT accounting_contacts_opening_side_check CHECK (opening_balance_side IN ('receivable', 'payable'));
  END IF;
END $$;

-- e. Update accounting_settings: add opening_balance_date
ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS opening_balance_date DATE NULL;

-- f. Update accounting_ledger_entries: add is_reversal flag
ALTER TABLE accounting_ledger_entries
  ADD COLUMN IF NOT EXISTS is_reversal BOOLEAN NOT NULL DEFAULT FALSE;
