-- 024_orders.sql: Sales orders and Purchase orders
-- Orders NEVER post to the ledger and NEVER change stock.
-- Only the invoices/bills created from them do, through the SAME shared code paths.
-- Idempotent: safe to run repeatedly. RLS enabled with no policies (server-only).

-- a. Sales orders
CREATE TABLE IF NOT EXISTS accounting_sales_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES accounting_contacts(id),
  order_number text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','confirmed','closed','cancelled')),
  order_date date NOT NULL,
  expected_date date NULL,
  reference text NULL,
  place_of_supply text NULL,
  customer_gstin_snapshot text NULL,
  is_inter_state boolean NOT NULL DEFAULT false,
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  discount numeric(12,2) NOT NULL DEFAULT 0,
  discount_type text NOT NULL DEFAULT 'flat' CHECK (discount_type IN ('flat','percent')),
  taxable_total numeric(12,2) NOT NULL DEFAULT 0,
  cgst_total numeric(12,2) NOT NULL DEFAULT 0,
  sgst_total numeric(12,2) NOT NULL DEFAULT 0,
  igst_total numeric(12,2) NOT NULL DEFAULT 0,
  tax_total numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) NOT NULL DEFAULT 0,
  terms text NULL,
  notes text NULL,
  confirmed_at timestamptz NULL,
  closed_at timestamptz NULL,
  close_reason text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL,
  UNIQUE (user_id, order_number)
);

CREATE INDEX IF NOT EXISTS idx_accounting_sales_orders_user_status
  ON accounting_sales_orders (user_id, status);
CREATE INDEX IF NOT EXISTS idx_accounting_sales_orders_user_date
  ON accounting_sales_orders (user_id, order_date);
CREATE INDEX IF NOT EXISTS idx_accounting_sales_orders_contact
  ON accounting_sales_orders (contact_id);
CREATE INDEX IF NOT EXISTS idx_accounting_sales_orders_expected_date
  ON accounting_sales_orders (expected_date) WHERE expected_date IS NOT NULL;

ALTER TABLE accounting_sales_orders ENABLE ROW LEVEL SECURITY;

-- Sales order items
CREATE TABLE IF NOT EXISTS accounting_sales_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sales_order_id uuid NOT NULL REFERENCES accounting_sales_orders(id) ON DELETE CASCADE,
  item_id uuid NULL REFERENCES accounting_items(id) ON DELETE SET NULL,
  description text NOT NULL,
  hsn_code text NULL,
  quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0),
  gst_rate numeric(5,2) NOT NULL,
  taxable_value numeric(12,2) NOT NULL DEFAULT 0,
  cgst_amount numeric(12,2) NOT NULL DEFAULT 0,
  sgst_amount numeric(12,2) NOT NULL DEFAULT 0,
  igst_amount numeric(12,2) NOT NULL DEFAULT 0,
  line_total numeric(12,2) NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_accounting_sales_order_items_order
  ON accounting_sales_order_items (sales_order_id);
CREATE INDEX IF NOT EXISTS idx_accounting_sales_order_items_item
  ON accounting_sales_order_items (item_id);

ALTER TABLE accounting_sales_order_items ENABLE ROW LEVEL SECURITY;

-- b. Purchase orders
CREATE TABLE IF NOT EXISTS accounting_purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES accounting_contacts(id),
  order_number text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','confirmed','closed','cancelled')),
  order_date date NOT NULL,
  expected_date date NULL,
  reference text NULL,
  place_of_supply text NULL,
  vendor_gstin_snapshot text NULL,
  is_inter_state boolean NOT NULL DEFAULT false,
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  discount numeric(12,2) NOT NULL DEFAULT 0,
  discount_type text NOT NULL DEFAULT 'flat' CHECK (discount_type IN ('flat','percent')),
  taxable_total numeric(12,2) NOT NULL DEFAULT 0,
  cgst_total numeric(12,2) NOT NULL DEFAULT 0,
  sgst_total numeric(12,2) NOT NULL DEFAULT 0,
  igst_total numeric(12,2) NOT NULL DEFAULT 0,
  tax_total numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) NOT NULL DEFAULT 0,
  terms text NULL,
  notes text NULL,
  confirmed_at timestamptz NULL,
  closed_at timestamptz NULL,
  close_reason text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL,
  UNIQUE (user_id, order_number)
);

CREATE INDEX IF NOT EXISTS idx_accounting_purchase_orders_user_status
  ON accounting_purchase_orders (user_id, status);
CREATE INDEX IF NOT EXISTS idx_accounting_purchase_orders_user_date
  ON accounting_purchase_orders (user_id, order_date);
CREATE INDEX IF NOT EXISTS idx_accounting_purchase_orders_contact
  ON accounting_purchase_orders (contact_id);
CREATE INDEX IF NOT EXISTS idx_accounting_purchase_orders_expected_date
  ON accounting_purchase_orders (expected_date) WHERE expected_date IS NOT NULL;

ALTER TABLE accounting_purchase_orders ENABLE ROW LEVEL SECURITY;

-- Purchase order items
CREATE TABLE IF NOT EXISTS accounting_purchase_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id uuid NOT NULL REFERENCES accounting_purchase_orders(id) ON DELETE CASCADE,
  item_id uuid NULL REFERENCES accounting_items(id) ON DELETE SET NULL,
  expense_account_id uuid NULL REFERENCES accounting_accounts(id) ON DELETE SET NULL,
  description text NOT NULL,
  hsn_code text NULL,
  quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0),
  gst_rate numeric(5,2) NOT NULL,
  itc_eligible boolean NOT NULL DEFAULT true,
  taxable_value numeric(12,2) NOT NULL DEFAULT 0,
  cgst_amount numeric(12,2) NOT NULL DEFAULT 0,
  sgst_amount numeric(12,2) NOT NULL DEFAULT 0,
  igst_amount numeric(12,2) NOT NULL DEFAULT 0,
  line_total numeric(12,2) NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_accounting_purchase_order_items_order
  ON accounting_purchase_order_items (purchase_order_id);
CREATE INDEX IF NOT EXISTS idx_accounting_purchase_order_items_item
  ON accounting_purchase_order_items (item_id);
CREATE INDEX IF NOT EXISTS idx_accounting_purchase_order_items_expense_account
  ON accounting_purchase_order_items (expense_account_id);

ALTER TABLE accounting_purchase_order_items ENABLE ROW LEVEL SECURITY;

-- c. Link invoices to sales orders
ALTER TABLE accounting_invoices
  ADD COLUMN IF NOT EXISTS sales_order_id uuid NULL REFERENCES accounting_sales_orders(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_accounting_invoices_sales_order_id
  ON accounting_invoices (sales_order_id);

-- Link invoice items to sales order items
ALTER TABLE accounting_invoice_items
  ADD COLUMN IF NOT EXISTS sales_order_item_id uuid NULL REFERENCES accounting_sales_order_items(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_accounting_invoice_items_sales_order_item_id
  ON accounting_invoice_items (sales_order_item_id);

-- Link bills to purchase orders
ALTER TABLE accounting_bills
  ADD COLUMN IF NOT EXISTS purchase_order_id uuid NULL REFERENCES accounting_purchase_orders(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_accounting_bills_purchase_order_id
  ON accounting_bills (purchase_order_id);

-- Link bill items to purchase order items
ALTER TABLE accounting_bill_items
  ADD COLUMN IF NOT EXISTS purchase_order_item_id uuid NULL REFERENCES accounting_purchase_order_items(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_accounting_bill_items_purchase_order_item_id
  ON accounting_bill_items (purchase_order_item_id);

ALTER TABLE accounting_bills ENABLE ROW LEVEL SECURITY;

-- e. settings: four prefix/counter columns + order_default_terms
ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS sales_order_prefix text NOT NULL DEFAULT 'SO-',
  ADD COLUMN IF NOT EXISTS sales_order_next_number integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS purchase_order_prefix text NOT NULL DEFAULT 'PO-',
  ADD COLUMN IF NOT EXISTS purchase_order_next_number integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS order_default_terms text NULL;