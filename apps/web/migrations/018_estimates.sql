-- 018_estimates.sql
-- Sales estimates (quotes) that can convert to invoices.
-- Estimates never post to the ledger and never change stock.

CREATE TABLE IF NOT EXISTS accounting_estimates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES accounting_contacts(id),
  estimate_number text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','declined','invoiced')),
  estimate_date date NOT NULL,
  valid_until date NULL,
  reference text NULL,
  subject text NULL,
  place_of_supply text NULL,
  customer_gstin_snapshot text NULL,
  is_inter_state boolean NOT NULL DEFAULT false,
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  discount numeric(12,2) NOT NULL DEFAULT 0,
  discount_type text NOT NULL DEFAULT 'flat' CHECK (discount_type IN ('flat','percent')),
  taxable_total numeric(12,2) NOT NULL DEFAULT 0,
  cgst_total numeric(12,2) NOT NULL DEFAULT 0,
  sgst_total numeric(12,2) NOT NULL DEFAULT 0,
  igst_total numeric(12,2) NOT NULL DEFAULT 0,
  tax_total numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) NOT NULL DEFAULT 0,
  terms text NULL,
  notes text NULL,
  accepted_at timestamptz NULL,
  declined_at timestamptz NULL,
  converted_invoice_id uuid NULL REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_accounting_estimates_user_number
  ON accounting_estimates (user_id, estimate_number);
CREATE INDEX IF NOT EXISTS idx_accounting_estimates_user_status
  ON accounting_estimates (user_id, status);
CREATE INDEX IF NOT EXISTS idx_accounting_estimates_user_date
  ON accounting_estimates (user_id, estimate_date);
CREATE INDEX IF NOT EXISTS idx_accounting_estimates_contact
  ON accounting_estimates (contact_id);
CREATE INDEX IF NOT EXISTS idx_accounting_estimates_converted_invoice
  ON accounting_estimates (converted_invoice_id);

ALTER TABLE accounting_estimates ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS accounting_estimate_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estimate_id uuid NOT NULL REFERENCES accounting_estimates(id) ON DELETE CASCADE,
  item_id uuid NULL REFERENCES accounting_items(id),
  description text NOT NULL,
  hsn_code text NULL,
  quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0),
  gst_rate numeric(5,2) NOT NULL,
  taxable_value numeric(12,2) NOT NULL DEFAULT 0,
  cgst_amount numeric(12,2) NOT NULL DEFAULT 0,
  sgst_amount numeric(12,2) NOT NULL DEFAULT 0,
  igst_amount numeric(12,2) NOT NULL DEFAULT 0,
  line_total numeric(12,2) NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_accounting_estimate_items_estimate
  ON accounting_estimate_items (estimate_id);
CREATE INDEX IF NOT EXISTS idx_accounting_estimate_items_item
  ON accounting_estimate_items (item_id);

ALTER TABLE accounting_estimate_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE accounting_invoices
  ADD COLUMN IF NOT EXISTS estimate_id uuid NULL REFERENCES accounting_estimates(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_accounting_invoices_estimate_id
  ON accounting_invoices (estimate_id);

ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS estimate_prefix text NOT NULL DEFAULT 'EST-',
  ADD COLUMN IF NOT EXISTS estimate_next_number integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS estimate_validity_days integer NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS estimate_default_terms text NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'accounting_settings_estimate_validity_days_check'
  ) THEN
    ALTER TABLE accounting_settings
      ADD CONSTRAINT accounting_settings_estimate_validity_days_check
      CHECK (estimate_validity_days >= 1 AND estimate_validity_days <= 365);
  END IF;
END $$;
