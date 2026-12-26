ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS gold_rate_24k numeric(12,2) NULL,
  ADD COLUMN IF NOT EXISTS gold_rate_22k numeric(12,2) NULL,
  ADD COLUMN IF NOT EXISTS gold_rate_18k numeric(12,2) NULL,
  ADD COLUMN IF NOT EXISTS silver_rate_gram numeric(12,2) NULL;

ALTER TABLE accounting_items
  ADD COLUMN IF NOT EXISTS jewellery_purity text NULL,
  ADD COLUMN IF NOT EXISTS net_weight_grams numeric(12,3) NULL,
  ADD COLUMN IF NOT EXISTS making_charge_per_gram numeric(12,2) NULL,
  ADD COLUMN IF NOT EXISTS huid_code text NULL;

CREATE TABLE IF NOT EXISTS accounting_jewellery_old_gold (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  invoice_id uuid NULL REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  description text NOT NULL,
  weight_grams numeric(12,3) NOT NULL DEFAULT 0,
  purity text NULL,
  exchange_value numeric(12,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_jewellery_old_gold_user
  ON accounting_jewellery_old_gold (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS accounting_jewellery_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  order_number text NOT NULL,
  customer_name text NOT NULL,
  customer_phone text NULL,
  item_description text NOT NULL,
  target_weight_grams numeric(12,3) NULL,
  advance_paid numeric(12,2) NOT NULL DEFAULT 0,
  due_date date NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'making', 'ready', 'delivered')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_jewellery_orders_user
  ON accounting_jewellery_orders (user_id, status, created_at DESC);
