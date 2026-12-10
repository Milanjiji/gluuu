-- 014_credit_notes.sql: Sales credit notes, allocations, refunds, stock returns, and new return system accounts

-- a. Seed 4050 Sales Returns and 5150 Purchase Returns for every existing user
INSERT INTO accounting_accounts (user_id, code, name, type, subtype, system_key, is_system, is_active)
SELECT u.id, v.code, v.name, v.type, v.subtype, v.system_key, TRUE, TRUE
FROM auth_users u
CROSS JOIN (
  VALUES
    ('4050', 'Sales Returns', 'income', 'sales_returns', 'sales_returns'),
    ('5150', 'Purchase Returns', 'expense', 'cogs', 'purchase_returns')
) AS v(code, name, type, subtype, system_key)
ON CONFLICT DO NOTHING;

-- b. accounting_credit_notes
CREATE TABLE IF NOT EXISTS accounting_credit_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES accounting_contacts(id),
  invoice_id UUID NULL REFERENCES accounting_invoices(id),
  credit_note_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'open', 'closed', 'cancelled')),
  credit_note_date DATE NOT NULL,
  reason TEXT NULL,
  place_of_supply TEXT NULL,
  customer_gstin_snapshot TEXT NULL,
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

CREATE UNIQUE INDEX IF NOT EXISTS accounting_credit_notes_user_number_uidx
  ON accounting_credit_notes (user_id, credit_note_number);

CREATE INDEX IF NOT EXISTS accounting_credit_notes_user_status_idx
  ON accounting_credit_notes (user_id, status);

CREATE INDEX IF NOT EXISTS accounting_credit_notes_user_date_idx
  ON accounting_credit_notes (user_id, credit_note_date);

CREATE INDEX IF NOT EXISTS accounting_credit_notes_contact_id_idx
  ON accounting_credit_notes (contact_id);

CREATE INDEX IF NOT EXISTS accounting_credit_notes_invoice_id_idx
  ON accounting_credit_notes (invoice_id);

ALTER TABLE accounting_credit_notes ENABLE ROW LEVEL SECURITY;

-- c. accounting_credit_note_items
CREATE TABLE IF NOT EXISTS accounting_credit_note_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  credit_note_id UUID NOT NULL REFERENCES accounting_credit_notes(id) ON DELETE CASCADE,
  invoice_item_id UUID NULL REFERENCES accounting_invoice_items(id),
  item_id UUID NULL REFERENCES accounting_items(id),
  description TEXT NOT NULL,
  hsn_code TEXT NULL,
  quantity NUMERIC(12,3) NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  gst_rate NUMERIC(5,2) NOT NULL,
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

CREATE INDEX IF NOT EXISTS accounting_credit_note_items_cn_id_idx
  ON accounting_credit_note_items (credit_note_id);

CREATE INDEX IF NOT EXISTS accounting_credit_note_items_inv_item_id_idx
  ON accounting_credit_note_items (invoice_item_id);

ALTER TABLE accounting_credit_note_items ENABLE ROW LEVEL SECURITY;

-- d. accounting_credit_note_allocations
CREATE TABLE IF NOT EXISTS accounting_credit_note_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  credit_note_id UUID NOT NULL REFERENCES accounting_credit_notes(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES accounting_invoices(id),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  allocation_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS accounting_credit_note_allocations_cn_id_idx
  ON accounting_credit_note_allocations (credit_note_id);

CREATE INDEX IF NOT EXISTS accounting_credit_note_allocations_inv_id_idx
  ON accounting_credit_note_allocations (invoice_id);

ALTER TABLE accounting_credit_note_allocations ENABLE ROW LEVEL SECURITY;

-- e. accounting_invoices: add credits_applied
ALTER TABLE accounting_invoices
  ADD COLUMN IF NOT EXISTS credits_applied NUMERIC(12,2) NOT NULL DEFAULT 0;

-- f. accounting_payments: link to credit_note_id for direction = 'paid'
ALTER TABLE accounting_payments
  ADD COLUMN IF NOT EXISTS credit_note_id UUID NULL REFERENCES accounting_credit_notes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS accounting_payments_credit_note_id_idx
  ON accounting_payments (credit_note_id);

ALTER TABLE accounting_payments
  DROP CONSTRAINT IF EXISTS accounting_payments_single_doc_check;
ALTER TABLE accounting_payments
  ADD CONSTRAINT accounting_payments_single_doc_check
  CHECK (
    (CASE WHEN invoice_id IS NOT NULL THEN 1 ELSE 0 END)
    + (CASE WHEN bill_id IS NOT NULL THEN 1 ELSE 0 END)
    + (CASE WHEN credit_note_id IS NOT NULL THEN 1 ELSE 0 END)
    <= 1
  );

ALTER TABLE accounting_payments
  DROP CONSTRAINT IF EXISTS accounting_payments_direction_doc_check;
ALTER TABLE accounting_payments
  ADD CONSTRAINT accounting_payments_direction_doc_check
  CHECK (
    (direction = 'received' AND bill_id IS NULL AND credit_note_id IS NULL)
    OR (direction = 'paid' AND invoice_id IS NULL)
  );

-- g. Extend stock_movements source_type and ledger_entries source_type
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
  CHECK (source_type IN ('invoice', 'adjustment', 'opening', 'bill', 'credit_note'));

DO $$
DECLARE
  c_name TEXT;
BEGIN
  SELECT conname INTO c_name
  FROM pg_constraint
  WHERE conrelid = 'accounting_ledger_entries'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%source_type%';
  IF c_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE accounting_ledger_entries DROP CONSTRAINT %I', c_name);
  END IF;
END $$;

ALTER TABLE accounting_ledger_entries
  ADD CONSTRAINT accounting_ledger_entries_source_type_check
  CHECK (
    source_type IN (
      'manual',
      'invoice',
      'payment',
      'expense',
      'transfer',
      'opening_balance',
      'reversal',
      'bill',
      'credit_note',
      'vendor_credit',
      'adjustment',
      'cogs',
      'stock_adjustment',
      'opening_stock',
      'stock_return'
    )
  );

-- h. accounting_settings: credit note numbering
ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS credit_note_prefix TEXT NOT NULL DEFAULT 'CN-',
  ADD COLUMN IF NOT EXISTS credit_note_next_number INTEGER NOT NULL DEFAULT 1;
