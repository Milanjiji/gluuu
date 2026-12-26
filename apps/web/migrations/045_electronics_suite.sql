ALTER TABLE accounting_items
  ADD COLUMN IF NOT EXISTS requires_serial boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS warranty_months integer NULL;

CREATE TABLE IF NOT EXISTS accounting_item_serials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES accounting_items(id) ON DELETE CASCADE,
  serial_number text NOT NULL,
  status text NOT NULL DEFAULT 'in_stock' CHECK (status IN ('in_stock', 'sold', 'returned')),
  invoice_id uuid NULL REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  sold_at timestamptz NULL,
  warranty_expires_at date NULL,
  notes text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_item_serials_unique
  ON accounting_item_serials (user_id, lower(serial_number));

CREATE INDEX IF NOT EXISTS idx_item_serials_item_status
  ON accounting_item_serials (user_id, item_id, status);

CREATE TABLE IF NOT EXISTS accounting_electronics_repairs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  job_number text NOT NULL,
  customer_name text NOT NULL,
  customer_phone text NULL,
  device_name text NOT NULL,
  serial_or_imei text NULL,
  issue_description text NOT NULL,
  estimated_cost numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'diagnosing', 'ready', 'delivered')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_electronics_repairs_user
  ON accounting_electronics_repairs (user_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS accounting_electronics_trade_ins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  invoice_id uuid NULL REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  device_name text NOT NULL,
  serial_or_imei text NULL,
  trade_in_value numeric(12,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_electronics_trade_ins_user
  ON accounting_electronics_trade_ins (user_id, created_at DESC);
