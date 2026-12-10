-- 015_vendor_credits.sql: Purchase vendor credits, allocations, refunds, bill credits_applied, stock movement 'vendor_credit', and settings counters

-- a. accounting_vendor_credits
CREATE TABLE IF NOT EXISTS accounting_vendor_credits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES accounting_contacts(id),
  bill_id UUID NULL REFERENCES accounting_bills(id),
  vendor_credit_number TEXT NOT NULL,
  vendor_reference TEXT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'open', 'closed', 'cancelled')),
  vendor_credit_date DATE NOT NULL,
  reason TEXT NULL,
  place_of_supply TEXT NULL,
  vendor_gstin_snapshot TEXT NULL,
  is_inter_state BOOLEAN NOT NULL DEFAULT FALSE,
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount_type TEXT NOT NULL DEFAULT 'flat'
    CHECK (discount_type IN ('flat', 'percent')),
  taxable_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  cgst_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  sgst_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  igst_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  tax_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  total NUMERIC(12,2) NOT NULL DEFAULT 0,
  amount_applied NUMERIC(12,2) NOT NULL DEFAULT 0,
  amount_refunded NUMERIC(12,2) NOT NULL DEFAULT 0,
  notes TEXT NULL,
  posted_entry_id UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS accounting_vendor_credits_user_number_uidx
  ON accounting_vendor_credits (user_id, vendor_credit_number);

CREATE INDEX IF NOT EXISTS accounting_vendor_credits_user_status_idx
  ON accounting_vendor_credits (user_id, status);

CREATE INDEX IF NOT EXISTS accounting_vendor_credits_user_date_idx
  ON accounting_vendor_credits (user_id, vendor_credit_date);

CREATE INDEX IF NOT EXISTS accounting_vendor_credits_contact_id_idx
  ON accounting_vendor_credits (contact_id);

CREATE INDEX IF NOT EXISTS accounting_vendor_credits_bill_id_idx
  ON accounting_vendor_credits (bill_id);

ALTER TABLE accounting_vendor_credits ENABLE ROW LEVEL SECURITY;

-- b. accounting_vendor_credit_items
CREATE TABLE IF NOT EXISTS accounting_vendor_credit_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_credit_id UUID NOT NULL REFERENCES accounting_vendor_credits(id) ON DELETE CASCADE,
  bill_item_id UUID NULL REFERENCES accounting_bill_items(id),
  item_id UUID NULL REFERENCES accounting_items(id),
  expense_account_id UUID NULL REFERENCES accounting_accounts(id),
  description TEXT NOT NULL,
  hsn_code TEXT NULL,
  quantity NUMERIC(12,3) NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  gst_rate NUMERIC(5,2) NOT NULL,
  itc_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  return_to_stock BOOLEAN NOT NULL DEFAULT FALSE,
  taxable_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  cgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  sgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  igst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  line_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS accounting_vendor_credit_items_vc_id_idx
  ON accounting_vendor_credit_items (vendor_credit_id);

CREATE INDEX IF NOT EXISTS accounting_vendor_credit_items_bill_item_id_idx
  ON accounting_vendor_credit_items (bill_item_id);

ALTER TABLE accounting_vendor_credit_items ENABLE ROW LEVEL SECURITY;

-- c. accounting_vendor_credit_allocations
CREATE TABLE IF NOT EXISTS accounting_vendor_credit_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  vendor_credit_id UUID NOT NULL REFERENCES accounting_vendor_credits(id) ON DELETE CASCADE,
  bill_id UUID NOT NULL REFERENCES accounting_bills(id),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  allocation_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS accounting_vendor_credit_allocations_vc_id_idx
  ON accounting_vendor_credit_allocations (vendor_credit_id);

CREATE INDEX IF NOT EXISTS accounting_vendor_credit_allocations_bill_id_idx
  ON accounting_vendor_credit_allocations (bill_id);

ALTER TABLE accounting_vendor_credit_allocations ENABLE ROW LEVEL SECURITY;

-- d. accounting_bills: add credits_applied
ALTER TABLE accounting_bills
  ADD COLUMN IF NOT EXISTS credits_applied NUMERIC(12,2) NOT NULL DEFAULT 0;

-- e. accounting_payments: link to vendor_credit_id for direction = 'received'
ALTER TABLE accounting_payments
  ADD COLUMN IF NOT EXISTS vendor_credit_id UUID NULL REFERENCES accounting_vendor_credits(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS accounting_payments_vendor_credit_id_idx
  ON accounting_payments (vendor_credit_id);

ALTER TABLE accounting_payments
  DROP CONSTRAINT IF EXISTS accounting_payments_single_doc_check;
ALTER TABLE accounting_payments
  ADD CONSTRAINT accounting_payments_single_doc_check
  CHECK (
    (CASE WHEN invoice_id IS NOT NULL THEN 1 ELSE 0 END)
    + (CASE WHEN bill_id IS NOT NULL THEN 1 ELSE 0 END)
    + (CASE WHEN credit_note_id IS NOT NULL THEN 1 ELSE 0 END)
    + (CASE WHEN vendor_credit_id IS NOT NULL THEN 1 ELSE 0 END)
    <= 1
  );

ALTER TABLE accounting_payments
  DROP CONSTRAINT IF EXISTS accounting_payments_direction_doc_check;
ALTER TABLE accounting_payments
  ADD CONSTRAINT accounting_payments_direction_doc_check
  CHECK (
    (direction = 'received' AND bill_id IS NULL AND credit_note_id IS NULL)
    OR (direction = 'paid' AND invoice_id IS NULL AND vendor_credit_id IS NULL)
  );

-- f. Extend stock_movements source_type to include 'vendor_credit'
DO $$
DECLARE
  c_name TEXT;
BEGIN
  SELECT conname INTO c_name
  FROM pg_constraint
  WHERE conrelid = 'accounting_stock_movements'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%source_type%';
  IF c_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE accounting_stock_movements DROP CONSTRAINT %I', c_name);
  END IF;
END $$;

ALTER TABLE accounting_stock_movements
  ADD CONSTRAINT accounting_stock_movements_source_type_check
  CHECK (source_type IN ('invoice', 'adjustment', 'opening', 'bill', 'credit_note', 'vendor_credit'));

-- g. Settings: vendor credit numbering
ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS vendor_credit_prefix TEXT NOT NULL DEFAULT 'VC-',
  ADD COLUMN IF NOT EXISTS vendor_credit_next_number INTEGER NOT NULL DEFAULT 1;
