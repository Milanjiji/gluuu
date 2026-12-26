ALTER TABLE accounting_contacts
  ADD COLUMN IF NOT EXISTS khata_credit_limit numeric(12,2) NULL;

CREATE TABLE IF NOT EXISTS accounting_item_batch_deductions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES accounting_invoices(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL REFERENCES accounting_item_batches(id) ON DELETE CASCADE,
  qty numeric(12,3) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_batch_deductions_invoice
  ON accounting_item_batch_deductions (invoice_id);
