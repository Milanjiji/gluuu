ALTER TABLE accounting_items
  ADD COLUMN IF NOT EXISTS mrp numeric(12,2) NULL,
  ADD COLUMN IF NOT EXISTS apparel_brand text NULL,
  ADD COLUMN IF NOT EXISTS apparel_season text NULL,
  ADD COLUMN IF NOT EXISTS apparel_gender text NULL,
  ADD COLUMN IF NOT EXISTS apparel_fabric text NULL,
  ADD COLUMN IF NOT EXISTS apparel_style_code text NULL;

ALTER TABLE accounting_invoices
  ADD COLUMN IF NOT EXISTS salesperson_name text NULL;

CREATE TABLE IF NOT EXISTS accounting_apparel_exchanges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  original_invoice_id uuid NULL REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  returned_item_id uuid NOT NULL REFERENCES accounting_items(id),
  replacement_item_id uuid NOT NULL REFERENCES accounting_items(id),
  qty numeric(12,3) NOT NULL DEFAULT 1,
  price_difference numeric(12,2) NOT NULL DEFAULT 0,
  note text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_apparel_exchanges_user
  ON accounting_apparel_exchanges (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS accounting_apparel_alterations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  slip_number text NOT NULL,
  invoice_id uuid NULL REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_phone text NULL,
  item_name text NOT NULL,
  instructions text NOT NULL,
  due_date date NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready', 'delivered')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_apparel_alterations_user_status
  ON accounting_apparel_alterations (user_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS accounting_apparel_promos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  name text NOT NULL,
  promo_type text NOT NULL CHECK (promo_type IN ('percent_off', 'buy_x_get_y')),
  season_filter text NULL,
  brand_filter text NULL,
  discount_percent numeric(5,2) NOT NULL DEFAULT 0,
  buy_qty integer NOT NULL DEFAULT 2,
  get_qty integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_apparel_promos_user_active
  ON accounting_apparel_promos (user_id, is_active);
