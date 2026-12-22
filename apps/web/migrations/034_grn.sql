-- 034_grn.sql
-- Adds Goods Received Notes (GRN), GRNI clearing liability account, and Bill->GRN linking.

INSERT INTO accounting_accounts (user_id, code, name, type, subtype, system_key, is_system)
SELECT id, '2050', 'Goods Received Not Billed', 'liability', 'other', 'grni', true
FROM auth_users
ON CONFLICT (user_id, system_key) WHERE system_key IS NOT NULL DO NOTHING;

ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS grn_prefix text NOT NULL DEFAULT 'GRN-',
  ADD COLUMN IF NOT EXISTS grn_next_number integer NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS accounting_grns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  purchase_order_id uuid NULL REFERENCES accounting_purchase_orders(id) ON DELETE SET NULL,
  contact_id uuid NOT NULL REFERENCES accounting_contacts(id),
  grn_number text NOT NULL,
  challan_number text NULL,
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'billed', 'cancelled')),
  grn_date date NOT NULL,
  notes text NULL,
  posted_entry_id uuid NULL,
  bill_id uuid NULL REFERENCES accounting_bills(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS accounting_grns_user_number_uniq
  ON accounting_grns (user_id, grn_number)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS accounting_grns_user_status_idx
  ON accounting_grns (user_id, status);
CREATE INDEX IF NOT EXISTS accounting_grns_user_date_idx
  ON accounting_grns (user_id, grn_date);
CREATE INDEX IF NOT EXISTS accounting_grns_po_idx
  ON accounting_grns (purchase_order_id);

ALTER TABLE accounting_grns ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS accounting_grn_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grn_id uuid NOT NULL REFERENCES accounting_grns(id) ON DELETE CASCADE,
  purchase_order_item_id uuid NULL REFERENCES accounting_purchase_order_items(id) ON DELETE SET NULL,
  item_id uuid NULL REFERENCES accounting_items(id),
  description text NOT NULL,
  hsn_code text NULL,
  quantity_received numeric(12,3) NOT NULL CHECK (quantity_received > 0),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0),
  line_total numeric(12,2) NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS accounting_grn_items_grn_idx
  ON accounting_grn_items (grn_id);
CREATE INDEX IF NOT EXISTS accounting_grn_items_po_item_idx
  ON accounting_grn_items (purchase_order_item_id);

ALTER TABLE accounting_grn_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE accounting_bills
  ADD COLUMN IF NOT EXISTS grn_id uuid NULL REFERENCES accounting_grns(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS accounting_bills_grn_idx
  ON accounting_bills (grn_id);

ALTER TABLE accounting_stock_movements
  DROP CONSTRAINT IF EXISTS accounting_stock_movements_source_type_check;
ALTER TABLE accounting_stock_movements
  ADD CONSTRAINT accounting_stock_movements_source_type_check
  CHECK (source_type IN ('invoice', 'adjustment', 'opening', 'bill', 'credit_note', 'vendor_credit', 'grn'));

ALTER TABLE accounting_ledger_entries
  DROP CONSTRAINT IF EXISTS accounting_ledger_entries_source_type_check;
ALTER TABLE accounting_ledger_entries
  ADD CONSTRAINT accounting_ledger_entries_source_type_check
  CHECK (source_type IN (
    'manual', 'invoice', 'payment', 'expense', 'transfer',
    'opening_balance', 'reversal', 'bill', 'credit_note',
    'vendor_credit', 'adjustment', 'cogs', 'stock_adjustment',
    'opening_stock', 'grn'
  ));
