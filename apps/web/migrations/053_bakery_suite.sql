CREATE TABLE IF NOT EXISTS accounting_bakery_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  order_number text NOT NULL,
  customer_name text NOT NULL,
  customer_phone text NULL,
  cake_details text NOT NULL,
  weight_kg numeric(8,3) NULL,
  cake_message text NULL,
  pickup_at text NULL,
  advance_paid numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'baking', 'ready', 'delivered')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bakery_orders_user
  ON accounting_bakery_orders (user_id, status, created_at DESC);
