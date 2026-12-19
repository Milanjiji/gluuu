-- 028_store_orders.sql: Store 3 - public online ordering tables and store_settings order config
-- Idempotent migration. RLS enabled with no policies (app connects as service role).

ALTER TABLE store_settings
  ADD COLUMN IF NOT EXISTS orders_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cod_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS upi_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS upi_id text NULL,
  ADD COLUMN IF NOT EXISTS payment_instructions text NULL,
  ADD COLUMN IF NOT EXISTS min_order_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS order_note text NULL,
  ADD COLUMN IF NOT EXISTS order_next_number integer NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_store_settings_min_order_paise'
  ) THEN
    ALTER TABLE store_settings
      ADD CONSTRAINT chk_store_settings_min_order_paise CHECK (min_order_paise >= 0);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_store_settings_order_next_number'
  ) THEN
    ALTER TABLE store_settings
      ADD CONSTRAINT chk_store_settings_order_next_number CHECK (order_next_number >= 1);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS store_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  order_number text NOT NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'rejected', 'cancelled', 'invoiced')),
  payment_method text NOT NULL CHECK (payment_method IN ('cod', 'upi')),
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  customer_email text NULL,
  shipping_address text NOT NULL,
  city text NULL,
  pincode text NULL,
  note text NULL,
  subtotal_paise bigint NOT NULL CHECK (subtotal_paise >= 0),
  total_paise bigint NOT NULL CHECK (total_paise >= 0),
  contact_id uuid NULL REFERENCES accounting_contacts(id) ON DELETE SET NULL,
  sales_order_id uuid NULL REFERENCES accounting_sales_orders(id) ON DELETE SET NULL,
  invoice_id uuid NULL REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  reject_reason text NULL,
  public_token text NOT NULL UNIQUE CHECK (char_length(public_token) >= 24),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz NULL,
  UNIQUE (user_id, order_number)
);

ALTER TABLE store_orders ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_store_orders_user_status_created
  ON store_orders (user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_store_orders_user_created
  ON store_orders (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_store_orders_sales_order
  ON store_orders (sales_order_id)
  WHERE sales_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_store_orders_invoice
  ON store_orders (invoice_id)
  WHERE invoice_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS store_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES store_orders(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES accounting_items(id),
  name_snapshot text NOT NULL,
  unit_price_paise bigint NOT NULL CHECK (unit_price_paise >= 0),
  quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
  line_total_paise bigint NOT NULL CHECK (line_total_paise >= 0)
);

ALTER TABLE store_order_items ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_store_order_items_order
  ON store_order_items (order_id);

CREATE INDEX IF NOT EXISTS idx_store_order_items_item
  ON store_order_items (item_id);
