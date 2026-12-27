-- Schools, Coaching & Charities suite: students, fee receipts, and 80G donor receipts

CREATE TABLE IF NOT EXISTS accounting_edu_students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  roll_number VARCHAR(40) NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  batch_name VARCHAR(120) NOT NULL DEFAULT 'General',
  guardian_name VARCHAR(160),
  phone VARCHAR(40),
  total_fee NUMERIC(14,2) NOT NULL DEFAULT 0,
  status VARCHAR(24) NOT NULL DEFAULT 'active', -- active | completed | dropped
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, roll_number)
);

CREATE TABLE IF NOT EXISTS accounting_edu_fee_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  receipt_number VARCHAR(40) NOT NULL,
  student_id UUID NOT NULL REFERENCES accounting_edu_students(id) ON DELETE RESTRICT,
  term_label VARCHAR(120) NOT NULL DEFAULT 'Tuition Fee',
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  payment_mode VARCHAR(40) NOT NULL DEFAULT 'UPI',
  paid_date DATE NOT NULL DEFAULT CURRENT_DATE,
  invoice_id UUID REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, receipt_number)
);

CREATE TABLE IF NOT EXISTS accounting_edu_donations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  receipt_number VARCHAR(40) NOT NULL,
  donor_name VARCHAR(160) NOT NULL,
  donor_phone VARCHAR(40),
  donor_pan VARCHAR(20),
  donor_address VARCHAR(240),
  fund_purpose VARCHAR(120) NOT NULL DEFAULT 'General Fund',
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  payment_mode VARCHAR(40) NOT NULL DEFAULT 'UPI',
  donation_date DATE NOT NULL DEFAULT CURRENT_DATE,
  is_80g_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, receipt_number)
);

CREATE INDEX IF NOT EXISTS idx_edu_fees_user_date
  ON accounting_edu_fee_receipts (user_id, paid_date DESC);

CREATE INDEX IF NOT EXISTS idx_edu_donations_user_date
  ON accounting_edu_donations (user_id, donation_date DESC);
