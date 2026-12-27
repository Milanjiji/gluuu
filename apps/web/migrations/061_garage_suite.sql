-- Auto Garages & Workshops suite: vehicles, job cards, and spares + labour lines

CREATE TABLE IF NOT EXISTS accounting_garage_vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  reg_number VARCHAR(40) NOT NULL,
  make_model VARCHAR(120) NOT NULL,
  fuel_type VARCHAR(24) NOT NULL DEFAULT 'Petrol',
  owner_name VARCHAR(160) NOT NULL,
  owner_phone VARCHAR(40),
  chassis_no VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, reg_number)
);

CREATE TABLE IF NOT EXISTS accounting_garage_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  job_number VARCHAR(40) NOT NULL,
  vehicle_id UUID NOT NULL REFERENCES accounting_garage_vehicles(id) ON DELETE RESTRICT,
  odometer_km INTEGER NOT NULL DEFAULT 0,
  fuel_level VARCHAR(20) NOT NULL DEFAULT '1/2',
  mechanic_name VARCHAR(120),
  complaints TEXT,
  next_service_km INTEGER,
  parts_subtotal NUMERIC(14,2) NOT NULL DEFAULT 0,
  labour_subtotal NUMERIC(14,2) NOT NULL DEFAULT 0,
  gst_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  payment_mode VARCHAR(40) DEFAULT 'Cash',
  is_paid BOOLEAN NOT NULL DEFAULT FALSE,
  invoice_id UUID REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'received', -- received | inspecting | in_repair | ready | delivered | cancelled
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, job_number)
);

CREATE TABLE IF NOT EXISTS accounting_garage_job_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  job_id UUID NOT NULL REFERENCES accounting_garage_jobs(id) ON DELETE CASCADE,
  line_type VARCHAR(16) NOT NULL DEFAULT 'part', -- part | labour
  item_id UUID REFERENCES accounting_items(id) ON DELETE SET NULL,
  description VARCHAR(240) NOT NULL,
  quantity NUMERIC(12,2) NOT NULL DEFAULT 1,
  unit_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 18,
  line_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_garage_jobs_user_status
  ON accounting_garage_jobs (user_id, status, created_at DESC);
