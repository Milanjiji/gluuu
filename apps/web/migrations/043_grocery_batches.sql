CREATE TABLE IF NOT EXISTS accounting_item_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES accounting_items(id) ON DELETE CASCADE,
  batch_number text NOT NULL,
  expiry_date date NULL,
  qty_remaining numeric(12,3) NOT NULL DEFAULT 0,
  cost_price numeric(12,2) NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_item_batches_fefo
  ON accounting_item_batches (user_id, item_id, expiry_date ASC NULLS LAST, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_item_batches_expiry
  ON accounting_item_batches (user_id, expiry_date ASC NULLS LAST);
