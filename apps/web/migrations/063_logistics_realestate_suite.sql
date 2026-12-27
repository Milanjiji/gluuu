-- Logistics / Transport & Real Estate Rentals suites

CREATE TABLE IF NOT EXISTS accounting_logistics_trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  lr_number VARCHAR(40) NOT NULL,
  vehicle_number VARCHAR(40) NOT NULL,
  driver_name VARCHAR(120),
  driver_phone VARCHAR(40),
  consignor_name VARCHAR(160) NOT NULL,
  consignee_name VARCHAR(160) NOT NULL,
  origin_city VARCHAR(120) NOT NULL,
  destination_city VARCHAR(120) NOT NULL,
  cargo_desc VARCHAR(240) NOT NULL,
  weight_kg NUMERIC(12,2) NOT NULL DEFAULT 0,
  eway_bill_no VARCHAR(60),
  freight_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  advance_paid NUMERIC(14,2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 5,
  dispatch_date DATE NOT NULL DEFAULT CURRENT_DATE,
  invoice_id UUID REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'booked', -- booked | in_transit | delivered | settled
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, lr_number)
);

CREATE INDEX IF NOT EXISTS idx_logistics_trips_user_status
  ON accounting_logistics_trips (user_id, status, dispatch_date DESC);

CREATE TABLE IF NOT EXISTS accounting_rental_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  unit_code VARCHAR(40) NOT NULL,
  property_name VARCHAR(160) NOT NULL,
  unit_type VARCHAR(40) NOT NULL DEFAULT 'Commercial', -- Commercial | Residential | Warehouse | Co-Working
  monthly_rent NUMERIC(14,2) NOT NULL DEFAULT 0,
  maintenance_charge NUMERIC(14,2) NOT NULL DEFAULT 0,
  security_deposit NUMERIC(14,2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 18,
  status VARCHAR(24) NOT NULL DEFAULT 'vacant', -- vacant | occupied
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, unit_code)
);

CREATE TABLE IF NOT EXISTS accounting_rental_leases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  lease_number VARCHAR(40) NOT NULL,
  unit_id UUID NOT NULL REFERENCES accounting_rental_units(id) ON DELETE RESTRICT,
  tenant_name VARCHAR(160) NOT NULL,
  tenant_phone VARCHAR(40),
  tenant_gstin VARCHAR(20),
  start_date DATE NOT NULL,
  end_date DATE,
  monthly_rent NUMERIC(14,2) NOT NULL DEFAULT 0,
  maintenance_charge NUMERIC(14,2) NOT NULL DEFAULT 0,
  deposit_held NUMERIC(14,2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 18,
  last_billed_month VARCHAR(20),
  last_invoice_id UUID REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'active', -- active | ended
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, lease_number)
);
