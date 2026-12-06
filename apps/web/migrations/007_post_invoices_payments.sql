-- 007_post_invoices_payments.sql: Clean old test transactions, add voucher_type, invoice GST/state snapshots, and payment > 0 check

-- a. Delete old test transactions (never touch contacts, items, settings rows, accounts, or ledger tables)
DELETE FROM accounting_invoice_items;
DELETE FROM accounting_invoices;
DELETE FROM accounting_payments;
DELETE FROM accounting_expenses;
DELETE FROM accounting_transfers;
DELETE FROM accounting_journal_lines;
DELETE FROM accounting_journal_entries;

UPDATE accounting_settings
SET invoice_next_number = 1, updated_at = NOW();

-- b. Add voucher_type to accounting_ledger_entries
ALTER TABLE accounting_ledger_entries
  ADD COLUMN IF NOT EXISTS voucher_type TEXT NOT NULL DEFAULT 'journal';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'accounting_ledger_entries_voucher_type_check'
  ) THEN
    ALTER TABLE accounting_ledger_entries
      ADD CONSTRAINT accounting_ledger_entries_voucher_type_check
      CHECK (voucher_type IN ('sales', 'receipt', 'payment', 'purchase', 'contra', 'journal', 'credit_note', 'debit_note'));
  END IF;
END $$;

-- c. Add per-line GST breakdown & HSN snapshot to accounting_invoice_items
ALTER TABLE accounting_invoice_items
  ADD COLUMN IF NOT EXISTS taxable_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS igst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS hsn_code TEXT NULL;

-- d. Add place_of_supply, customer_gstin_snapshot, posted_entry_id to accounting_invoices
ALTER TABLE accounting_invoices
  ADD COLUMN IF NOT EXISTS place_of_supply TEXT NULL,
  ADD COLUMN IF NOT EXISTS customer_gstin_snapshot TEXT NULL,
  ADD COLUMN IF NOT EXISTS posted_entry_id UUID NULL;

-- Add optional business_state to accounting_settings for place_of_supply / inter-state defaults
ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS business_state TEXT NULL;

-- e. Add amount > 0 check on accounting_payments if not already present
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'accounting_payments_amount_positive'
  ) THEN
    ALTER TABLE accounting_payments
      ADD CONSTRAINT accounting_payments_amount_positive
      CHECK (amount > 0);
  END IF;
END $$;
