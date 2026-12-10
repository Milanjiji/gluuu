-- 017_aging.sql: Composite indexes for Receivables/Payables Aging and Party Statements

CREATE INDEX IF NOT EXISTS accounting_payments_user_contact_date_idx
  ON accounting_payments (user_id, contact_id, payment_date);

CREATE INDEX IF NOT EXISTS accounting_cn_allocations_inv_date_idx
  ON accounting_credit_note_allocations (invoice_id, allocation_date);

CREATE INDEX IF NOT EXISTS accounting_vc_allocations_bill_date_idx
  ON accounting_vendor_credit_allocations (bill_id, allocation_date);

CREATE INDEX IF NOT EXISTS accounting_invoices_user_contact_issue_idx
  ON accounting_invoices (user_id, contact_id, issue_date);

CREATE INDEX IF NOT EXISTS accounting_bills_user_contact_date_idx
  ON accounting_bills (user_id, contact_id, bill_date);
