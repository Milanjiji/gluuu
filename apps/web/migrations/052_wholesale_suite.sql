CREATE TABLE IF NOT EXISTS accounting_wholesale_routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  dispatch_number text NOT NULL,
  route_name text NOT NULL,
  driver_or_rep text NULL,
  dealer_name text NOT NULL,
  items_summary text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'dispatched', 'delivered')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wholesale_routes_user
  ON accounting_wholesale_routes (user_id, status, created_at DESC);
