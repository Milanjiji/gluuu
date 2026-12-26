CREATE TABLE IF NOT EXISTS accounting_catering_recipes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  dish_item_id uuid NOT NULL REFERENCES accounting_items(id) ON DELETE CASCADE,
  ingredient_item_id uuid NOT NULL REFERENCES accounting_items(id) ON DELETE CASCADE,
  qty_per_unit numeric(12,3) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_catering_recipes_dish
  ON accounting_catering_recipes (user_id, dish_item_id);

CREATE TABLE IF NOT EXISTS accounting_catering_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  event_number text NOT NULL,
  client_name text NOT NULL,
  client_phone text NULL,
  event_date date NULL,
  guest_count integer NOT NULL DEFAULT 50,
  price_per_plate numeric(12,2) NOT NULL DEFAULT 0,
  menu_summary text NOT NULL,
  advance_paid numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'quoted' CHECK (status IN ('quoted', 'confirmed', 'prepping', 'completed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_catering_events_user
  ON accounting_catering_events (user_id, status, created_at DESC);
