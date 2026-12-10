-- 016_gst_reports.sql: GST registration type on settings + composite indexes for GSTR-1 / GSTR-3B / Purchase Register

ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS gst_registration_type TEXT NULL DEFAULT 'regular';

ALTER TABLE accounting_settings
  DROP CONSTRAINT IF EXISTS accounting_settings_gst_reg_type_check;
ALTER TABLE accounting_settings
  ADD CONSTRAINT accounting_settings_gst_reg_type_check
  CHECK (gst_registration_type IS NULL OR gst_registration_type IN ('regular', 'composition', 'unregistered'));

CREATE INDEX IF NOT EXISTS accounting_invoices_user_status_issue_idx
  ON accounting_invoices (user_id, status, issue_date);

CREATE INDEX IF NOT EXISTS accounting_invoice_items_inv_rate_idx
  ON accounting_invoice_items (invoice_id, gst_rate);

CREATE INDEX IF NOT EXISTS accounting_credit_notes_user_status_date_idx
  ON accounting_credit_notes (user_id, status, credit_note_date);

CREATE INDEX IF NOT EXISTS accounting_bills_user_status_date_idx
  ON accounting_bills (user_id, status, bill_date);

CREATE INDEX IF NOT EXISTS accounting_vendor_credits_user_status_date_idx
  ON accounting_vendor_credits (user_id, status, vendor_credit_date);
