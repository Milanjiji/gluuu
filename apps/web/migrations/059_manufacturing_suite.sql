-- Small Manufacturing & Assembly suite: BOMs, raw material lines, and production batches

CREATE TABLE IF NOT EXISTS accounting_mfg_boms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  bom_code VARCHAR(40) NOT NULL,
  finished_item_id UUID NOT NULL REFERENCES accounting_items(id) ON DELETE CASCADE,
  output_qty NUMERIC(14,3) NOT NULL DEFAULT 1,
  overhead_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, bom_code)
);

CREATE TABLE IF NOT EXISTS accounting_mfg_bom_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  bom_id UUID NOT NULL REFERENCES accounting_mfg_boms(id) ON DELETE CASCADE,
  raw_item_id UUID NOT NULL REFERENCES accounting_items(id) ON DELETE RESTRICT,
  qty_required NUMERIC(14,4) NOT NULL DEFAULT 1,
  wastage_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS accounting_mfg_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  batch_number VARCHAR(40) NOT NULL,
  bom_id UUID NOT NULL REFERENCES accounting_mfg_boms(id) ON DELETE RESTRICT,
  finished_item_id UUID NOT NULL REFERENCES accounting_items(id) ON DELETE RESTRICT,
  batches_count NUMERIC(12,3) NOT NULL DEFAULT 1,
  target_qty NUMERIC(14,3) NOT NULL DEFAULT 1,
  actual_qty NUMERIC(14,3),
  scrap_qty NUMERIC(14,3) NOT NULL DEFAULT 0,
  overhead_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  raw_cost_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  planned_date DATE NOT NULL DEFAULT CURRENT_DATE,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  status VARCHAR(24) NOT NULL DEFAULT 'planned', -- planned | in_progress | completed | cancelled
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, batch_number)
);

CREATE INDEX IF NOT EXISTS idx_mfg_orders_user_status
  ON accounting_mfg_orders (user_id, status, planned_date DESC);
