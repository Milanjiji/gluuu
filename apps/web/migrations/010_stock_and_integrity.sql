-- 010_stock_and_integrity.sql: Item active flag, stock movements ledger, numeric(12,3) quantities, and missing indexes

ALTER TABLE accounting_items
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE accounting_items
  ALTER COLUMN stock_qty TYPE NUMERIC(12,3);

ALTER TABLE accounting_invoice_items
  ALTER COLUMN quantity TYPE NUMERIC(12,3);

CREATE TABLE IF NOT EXISTS accounting_stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES accounting_items(id) ON DELETE CASCADE,
  qty_change NUMERIC(12,3) NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('invoice', 'adjustment', 'opening')),
  source_id UUID NULL,
  movement_date DATE NOT NULL,
  note TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reversed_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS accounting_stock_movements_user_item_idx
  ON accounting_stock_movements (user_id, item_id);

CREATE INDEX IF NOT EXISTS accounting_stock_movements_user_source_idx
  ON accounting_stock_movements (user_id, source_type, source_id);

ALTER TABLE accounting_stock_movements ENABLE ROW LEVEL SECURITY;

-- Ensure any pre-existing tracked items with non-zero stock_qty have an opening movement
INSERT INTO accounting_stock_movements (
  user_id, item_id, qty_change, source_type, source_id, movement_date, note
)
SELECT
  i.user_id,
  i.id,
  i.stock_qty,
  'opening',
  NULL,
  COALESCE(i.created_at::date, CURRENT_DATE),
  'Opening stock'
FROM accounting_items i
WHERE i.track_stock = TRUE
  AND i.stock_qty <> 0
  AND i.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM accounting_stock_movements m
    WHERE m.item_id = i.id AND m.reversed_at IS NULL
  );

-- Missing indexes on invoices, payments, and invoice items
CREATE INDEX IF NOT EXISTS accounting_invoices_user_deleted_idx
  ON accounting_invoices (user_id, deleted_at);

CREATE INDEX IF NOT EXISTS accounting_invoices_user_due_date_idx
  ON accounting_invoices (user_id, due_date);

CREATE INDEX IF NOT EXISTS accounting_payments_user_payment_date_idx
  ON accounting_payments (user_id, payment_date);

CREATE INDEX IF NOT EXISTS accounting_invoice_items_item_id_idx
  ON accounting_invoice_items (item_id);
