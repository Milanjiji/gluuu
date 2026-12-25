CREATE TABLE IF NOT EXISTS accounting_apparel_combos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  name text NOT NULL,
  combo_item_id uuid NOT NULL REFERENCES accounting_items(id) ON DELETE CASCADE,
  sale_price numeric(12,2) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_apparel_combos_user
  ON accounting_apparel_combos (user_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_apparel_combos_item
  ON accounting_apparel_combos (combo_item_id);

CREATE TABLE IF NOT EXISTS accounting_apparel_combo_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  combo_id uuid NOT NULL REFERENCES accounting_apparel_combos(id) ON DELETE CASCADE,
  component_item_id uuid NOT NULL REFERENCES accounting_items(id) ON DELETE CASCADE,
  qty numeric(12,3) NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_apparel_combo_items_combo
  ON accounting_apparel_combo_items (combo_id);
