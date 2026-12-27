-- Import / Export (EXIM) suite: trade compliance profile, multi-currency shipments, and line items

CREATE TABLE IF NOT EXISTS accounting_exim_profile (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth_users(id) ON DELETE CASCADE,
  iec_code VARCHAR(40),
  ad_code VARCHAR(40),
  lut_number VARCHAR(80),
  lut_valid_until DATE,
  default_port_code VARCHAR(40) DEFAULT 'INNSA1',
  default_currency VARCHAR(10) DEFAULT 'USD',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS accounting_exim_shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  shipment_number VARCHAR(40) NOT NULL,
  direction VARCHAR(16) NOT NULL DEFAULT 'export', -- export | import
  party_name VARCHAR(160) NOT NULL,
  party_country VARCHAR(80) NOT NULL DEFAULT 'United States',
  incoterm VARCHAR(16) NOT NULL DEFAULT 'FOB', -- FOB | CIF | EXW | CFR | DDP
  currency VARCHAR(10) NOT NULL DEFAULT 'USD',
  exchange_rate NUMERIC(12,4) NOT NULL DEFAULT 84.0000,
  port_loading VARCHAR(80),
  port_discharge VARCHAR(80),
  shipping_bill_no VARCHAR(80),
  shipping_bill_date DATE,
  bl_awb_number VARCHAR(80),
  carrier_name VARCHAR(120),
  export_scheme VARCHAR(40) DEFAULT 'LUT_ZERO_GST', -- LUT_ZERO_GST | IGST_PAID | IMPORT_CUSTOMS
  freight_inr NUMERIC(14,2) NOT NULL DEFAULT 0,
  insurance_inr NUMERIC(14,2) NOT NULL DEFAULT 0,
  customs_bcd_inr NUMERIC(14,2) NOT NULL DEFAULT 0,
  customs_igst_inr NUMERIC(14,2) NOT NULL DEFAULT 0,
  foreign_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  inr_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  invoice_id UUID REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'draft', -- draft | customs_filed | in_transit | cleared | settled
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, shipment_number)
);

CREATE TABLE IF NOT EXISTS accounting_exim_shipment_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  shipment_id UUID NOT NULL REFERENCES accounting_exim_shipments(id) ON DELETE CASCADE,
  description VARCHAR(240) NOT NULL,
  hsn_code VARCHAR(20) NOT NULL,
  quantity NUMERIC(14,3) NOT NULL DEFAULT 1,
  unit VARCHAR(30) NOT NULL DEFAULT 'pcs',
  foreign_unit_price NUMERIC(14,4) NOT NULL DEFAULT 0,
  foreign_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  inr_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_exim_shipments_user_dir
  ON accounting_exim_shipments (user_id, direction, status, created_at DESC);
