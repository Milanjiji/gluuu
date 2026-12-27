-- Clinics & Diagnostic Labs suite: patients, doctors, test catalog, OPD visits, and lab orders/results

CREATE TABLE IF NOT EXISTS accounting_clinic_patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  patient_code VARCHAR(40) NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  phone VARCHAR(40),
  age INTEGER,
  gender VARCHAR(20),
  blood_group VARCHAR(12),
  allergies TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, patient_code)
);

CREATE TABLE IF NOT EXISTS accounting_clinic_doctors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  specialization VARCHAR(120) NOT NULL DEFAULT 'General Physician',
  reg_number VARCHAR(80),
  consultation_fee NUMERIC(14,2) NOT NULL DEFAULT 300,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS accounting_clinic_tests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  test_code VARCHAR(40) NOT NULL,
  test_name VARCHAR(160) NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Pathology',
  sample_type VARCHAR(60) NOT NULL DEFAULT 'Blood',
  normal_range VARCHAR(120),
  unit VARCHAR(40),
  price NUMERIC(14,2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, test_code)
);

CREATE TABLE IF NOT EXISTS accounting_clinic_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  visit_number VARCHAR(40) NOT NULL,
  patient_id UUID NOT NULL REFERENCES accounting_clinic_patients(id) ON DELETE RESTRICT,
  doctor_id UUID REFERENCES accounting_clinic_doctors(id) ON DELETE SET NULL,
  visit_date DATE NOT NULL DEFAULT CURRENT_DATE,
  complaints TEXT,
  vitals VARCHAR(200),
  diagnosis TEXT,
  prescription TEXT,
  consultation_fee NUMERIC(14,2) NOT NULL DEFAULT 0,
  payment_mode VARCHAR(40) DEFAULT 'Cash',
  is_paid BOOLEAN NOT NULL DEFAULT FALSE,
  invoice_id UUID REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'waiting', -- waiting | in_consultation | completed | cancelled
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, visit_number)
);

CREATE TABLE IF NOT EXISTS accounting_clinic_lab_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  order_number VARCHAR(40) NOT NULL,
  patient_id UUID NOT NULL REFERENCES accounting_clinic_patients(id) ON DELETE RESTRICT,
  doctor_id UUID REFERENCES accounting_clinic_doctors(id) ON DELETE SET NULL,
  visit_id UUID REFERENCES accounting_clinic_visits(id) ON DELETE SET NULL,
  order_date DATE NOT NULL DEFAULT CURRENT_DATE,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  payment_mode VARCHAR(40) DEFAULT 'Cash',
  is_paid BOOLEAN NOT NULL DEFAULT FALSE,
  invoice_id UUID REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'ordered', -- ordered | sample_collected | processing | ready | delivered
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, order_number)
);

CREATE TABLE IF NOT EXISTS accounting_clinic_lab_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  lab_order_id UUID NOT NULL REFERENCES accounting_clinic_lab_orders(id) ON DELETE CASCADE,
  test_id UUID REFERENCES accounting_clinic_tests(id) ON DELETE SET NULL,
  test_name VARCHAR(160) NOT NULL,
  sample_type VARCHAR(60),
  normal_range VARCHAR(120),
  unit VARCHAR(40),
  price NUMERIC(14,2) NOT NULL DEFAULT 0,
  observed_value VARCHAR(120),
  flag VARCHAR(16) NOT NULL DEFAULT 'normal', -- normal | high | low
  remarks VARCHAR(240),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clinic_visits_user_date
  ON accounting_clinic_visits (user_id, visit_date DESC, status);

CREATE INDEX IF NOT EXISTS idx_clinic_lab_orders_user_status
  ON accounting_clinic_lab_orders (user_id, status, order_date DESC);
