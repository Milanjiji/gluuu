CREATE TABLE IF NOT EXISTS accounting_restaurant_tables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  table_name text NOT NULL,
  seats integer NOT NULL DEFAULT 4,
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'occupied')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_restaurant_tables_user
  ON accounting_restaurant_tables (user_id, table_name);

CREATE TABLE IF NOT EXISTS accounting_restaurant_kots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  kot_number text NOT NULL,
  table_name text NULL,
  order_type text NOT NULL DEFAULT 'dine_in' CHECK (order_type IN ('dine_in', 'takeaway', 'delivery')),
  items_summary text NOT NULL,
  notes text NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'preparing', 'ready', 'served')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_restaurant_kots_user
  ON accounting_restaurant_kots (user_id, status, created_at DESC);
