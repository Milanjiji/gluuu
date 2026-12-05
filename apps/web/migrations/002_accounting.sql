-- 002_accounting.sql: Accounting module tables scoped by user_id

CREATE TABLE IF NOT EXISTS accounting_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('customer', 'vendor', 'both')),
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  gstin TEXT,
  pan TEXT,
  billing_address TEXT,
  shipping_address TEXT,
  opening_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS accounting_contacts_user_type_idx
  ON accounting_contacts (user_id, type);

CREATE TABLE IF NOT EXISTS accounting_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  type TEXT NOT NULL CHECK (type IN ('product', 'service')),
  unit TEXT NOT NULL DEFAULT 'pcs',
  sale_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  purchase_price NUMERIC(12,2),
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 18,
  hsn_code TEXT,
  track_stock BOOLEAN NOT NULL DEFAULT FALSE,
  stock_qty NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS accounting_items_user_type_idx
  ON accounting_items (user_id, type);

CREATE TABLE IF NOT EXISTS accounting_settings (
  user_id UUID PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
  business_name TEXT,
  business_address TEXT,
  business_gstin TEXT,
  business_phone TEXT,
  business_email TEXT,
  invoice_prefix TEXT NOT NULL DEFAULT 'INV-',
  invoice_next_number INTEGER NOT NULL DEFAULT 1,
  financial_year_start_month SMALLINT NOT NULL DEFAULT 4,
  currency TEXT NOT NULL DEFAULT 'INR',
  default_payment_terms_days INTEGER NOT NULL DEFAULT 15,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS accounting_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES accounting_contacts(id),
  invoice_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'partially_paid', 'paid', 'cancelled')),
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE,
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount_type TEXT NOT NULL DEFAULT 'flat' CHECK (discount_type IN ('flat', 'percent')),
  tax_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  total NUMERIC(12,2) NOT NULL DEFAULT 0,
  amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0,
  is_inter_state BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  terms TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL,
  UNIQUE (user_id, invoice_number)
);

CREATE INDEX IF NOT EXISTS accounting_invoices_user_status_idx
  ON accounting_invoices (user_id, status);

CREATE INDEX IF NOT EXISTS accounting_invoices_user_issue_date_idx
  ON accounting_invoices (user_id, issue_date);

CREATE INDEX IF NOT EXISTS accounting_invoices_contact_id_idx
  ON accounting_invoices (contact_id);

CREATE TABLE IF NOT EXISTS accounting_invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES accounting_invoices(id) ON DELETE CASCADE,
  item_id UUID REFERENCES accounting_items(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  quantity NUMERIC(12,2) NOT NULL,
  unit_price NUMERIC(12,2) NOT NULL,
  gst_rate NUMERIC(5,2) NOT NULL,
  line_total NUMERIC(12,2) NOT NULL,
  tax_amount NUMERIC(12,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS accounting_invoice_items_invoice_id_idx
  ON accounting_invoice_items (invoice_id);

CREATE TABLE IF NOT EXISTS accounting_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('received', 'paid')),
  contact_id UUID REFERENCES accounting_contacts(id),
  invoice_id UUID REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  amount NUMERIC(12,2) NOT NULL,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  method TEXT NOT NULL DEFAULT 'upi' CHECK (method IN ('cash', 'upi', 'bank_transfer', 'card', 'cheque', 'other')),
  reference TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS accounting_payments_user_direction_idx
  ON accounting_payments (user_id, direction);

CREATE INDEX IF NOT EXISTS accounting_payments_invoice_id_idx
  ON accounting_payments (invoice_id);

CREATE INDEX IF NOT EXISTS accounting_payments_contact_id_idx
  ON accounting_payments (contact_id);

CREATE TABLE IF NOT EXISTS accounting_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  vendor_id UUID REFERENCES accounting_contacts(id),
  category TEXT NOT NULL CHECK (category IN ('rent', 'salary', 'travel', 'office', 'utilities', 'other')),
  amount NUMERIC(12,2) NOT NULL,
  gst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'upi', 'bank_transfer', 'card', 'cheque', 'other')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS accounting_expenses_user_category_idx
  ON accounting_expenses (user_id, category);

CREATE INDEX IF NOT EXISTS accounting_expenses_user_expense_date_idx
  ON accounting_expenses (user_id, expense_date);

-- Enable Row Level Security on all accounting tables (server-only access)
ALTER TABLE accounting_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounting_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounting_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounting_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounting_invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounting_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounting_expenses ENABLE ROW LEVEL SECURITY;
