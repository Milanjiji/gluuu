ALTER TABLE accounting_items
  ADD COLUMN IF NOT EXISTS coverage_sqft_per_unit numeric(12,3) NULL;

ALTER TABLE accounting_invoices
  ADD COLUMN IF NOT EXISTS contractor_name text NULL,
  ADD COLUMN IF NOT EXISTS contractor_commission_pct numeric(5,2) NULL;

CREATE TABLE IF NOT EXISTS accounting_hardware_dispatches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  challan_number text NOT NULL,
  invoice_id uuid NULL REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  site_address text NOT NULL,
  vehicle_info text NULL,
  items_summary text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'dispatched', 'delivered')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hardware_dispatches_user
  ON accounting_hardware_dispatches (user_id, status, created_at DESC);
