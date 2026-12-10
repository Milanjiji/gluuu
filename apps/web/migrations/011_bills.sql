-- 011_bills.sql: Purchase bills, bill items, vendor payment links, stock movement 'bill' type, and settings counters

CREATE TABLE IF NOT EXISTS accounting_bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES accounting_contacts(id),
  bill_number TEXT NOT NULL,
  internal_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'open', 'partially_paid', 'paid', 'cancelled')),
  bill_date DATE NOT NULL,
  due_date DATE NULL,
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
  amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0,
  notes TEXT NULL,
  posted_entry_id UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS accounting_bills_user_vendor_bill_uidx
  ON accounting_bills (user_id, contact_id, lower(bill_number))
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS accounting_bills_user_internal_uidx
  ON accounting_bills (user_id, internal_number);

CREATE INDEX IF NOT EXISTS accounting_bills_user_status_idx
  ON accounting_bills (user_id, status);

CREATE INDEX IF NOT EXISTS accounting_bills_user_bill_date_idx
  ON accounting_bills (user_id, bill_date);

CREATE INDEX IF NOT EXISTS accounting_bills_user_due_date_idx
  ON accounting_bills (user_id, due_date);

CREATE INDEX IF NOT EXISTS accounting_bills_contact_id_idx
  ON accounting_bills (contact_id);

ALTER TABLE accounting_bills ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS accounting_bill_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL REFERENCES accounting_bills(id) ON DELETE CASCADE,
  item_id UUID NULL REFERENCES accounting_items(id),
  expense_account_id UUID NULL REFERENCES accounting_accounts(id),
  description TEXT NOT NULL,
  hsn_code TEXT NULL,
  quantity NUMERIC(12,3) NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  gst_rate NUMERIC(5,2) NOT NULL,
  itc_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  taxable_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  cgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  sgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  igst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  line_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS accounting_bill_items_bill_id_idx
  ON accounting_bill_items (bill_id);

CREATE INDEX IF NOT EXISTS accounting_bill_items_item_id_idx
  ON accounting_bill_items (item_id);

ALTER TABLE accounting_bill_items ENABLE ROW LEVEL SECURITY;

-- Settings: bill numbering
ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS bill_prefix TEXT NOT NULL DEFAULT 'BILL-',
  ADD COLUMN IF NOT EXISTS bill_next_number INTEGER NOT NULL DEFAULT 1;

-- Payments: link to bills for direction = 'paid'
ALTER TABLE accounting_payments
  ADD COLUMN IF NOT EXISTS bill_id UUID NULL REFERENCES accounting_bills(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS accounting_payments_bill_id_idx
  ON accounting_payments (bill_id);

ALTER TABLE accounting_payments
  DROP CONSTRAINT IF EXISTS accounting_payments_single_doc_check;
ALTER TABLE accounting_payments
  ADD CONSTRAINT accounting_payments_single_doc_check
  CHECK (NOT (invoice_id IS NOT NULL AND bill_id IS NOT NULL));

ALTER TABLE accounting_payments
  DROP CONSTRAINT IF EXISTS accounting_payments_direction_doc_check;
ALTER TABLE accounting_payments
  ADD CONSTRAINT accounting_payments_direction_doc_check
  CHECK (
    (direction = 'received' AND bill_id IS NULL)
    OR (direction = 'paid' AND invoice_id IS NULL)
  );

-- Stock movements: allow 'bill' source_type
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
  CHECK (source_type IN ('invoice', 'adjustment', 'opening', 'bill'));

-- Items: informational last_purchase_price
ALTER TABLE accounting_items
  ADD COLUMN IF NOT EXISTS last_purchase_price NUMERIC(12,2) NULL;
