-- Hotel enhancements: booking source, corporate GSTIN, and linked accounting invoice

ALTER TABLE accounting_hotel_stays
  ADD COLUMN IF NOT EXISTS booking_source VARCHAR(40) NOT NULL DEFAULT 'Walk-In',
  ADD COLUMN IF NOT EXISTS company_name VARCHAR(160),
  ADD COLUMN IF NOT EXISTS company_gstin VARCHAR(20),
  ADD COLUMN IF NOT EXISTS invoice_id UUID REFERENCES accounting_invoices(id) ON DELETE SET NULL;
