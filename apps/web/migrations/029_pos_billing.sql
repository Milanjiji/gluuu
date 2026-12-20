-- 029_pos_billing.sql: Fast billing (POS), cashier role, barcode, walk-in customer, sessions & held bills
-- Idempotent migration. RLS enabled with no policies (app connects as service role).

-- 1. Extend team role constraints to include 'cashier'
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT c.conname, t.relname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname IN ('accounting_business_members', 'accounting_business_invites')
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', r.relname, r.conname);
  END LOOP;
END $$;

ALTER TABLE accounting_business_members
  ADD CONSTRAINT chk_accounting_business_members_role
  CHECK (role IN ('owner', 'accountant', 'staff', 'cashier'));

ALTER TABLE accounting_business_invites
  ADD CONSTRAINT chk_accounting_business_invites_role
  CHECK (role IN ('accountant', 'staff', 'cashier'));

-- 2. Items: barcode
ALTER TABLE accounting_items
  ADD COLUMN IF NOT EXISTS barcode text NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_accounting_items_barcode_unique
  ON accounting_items (user_id, barcode)
  WHERE barcode IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_accounting_items_pos_lookup
  ON accounting_items (user_id, is_active, name)
  WHERE deleted_at IS NULL;

-- 3. Contacts: walk-in customer
ALTER TABLE accounting_contacts
  ADD COLUMN IF NOT EXISTS is_walk_in boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS idx_accounting_contacts_walk_in_unique
  ON accounting_contacts (user_id)
  WHERE is_walk_in = true AND deleted_at IS NULL;

-- 4. POS settings on accounting_settings
ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS pos_allow_price_override boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pos_cashier_can_void boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pos_max_sale_paise bigint NOT NULL DEFAULT 100000000;

-- 5. POS sessions
CREATE TABLE IF NOT EXISTS accounting_pos_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  opened_by uuid NULL REFERENCES auth_users(id) ON DELETE SET NULL,
  opened_at timestamptz NOT NULL DEFAULT now(),
  opening_cash_paise bigint NOT NULL DEFAULT 0 CHECK (opening_cash_paise >= 0),
  closed_by uuid NULL REFERENCES auth_users(id) ON DELETE SET NULL,
  closed_at timestamptz NULL,
  counted_cash_paise bigint NULL CHECK (counted_cash_paise IS NULL OR counted_cash_paise >= 0),
  expected_cash_paise bigint NULL,
  difference_paise bigint NULL,
  notes text NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed'))
);

ALTER TABLE accounting_pos_sessions ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS idx_accounting_pos_sessions_one_open
  ON accounting_pos_sessions (user_id, opened_by)
  WHERE status = 'open';

CREATE INDEX IF NOT EXISTS idx_accounting_pos_sessions_user_status
  ON accounting_pos_sessions (user_id, status, opened_at DESC);

-- 6. POS held bills
CREATE TABLE IF NOT EXISTS accounting_pos_held_bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  created_by uuid NULL REFERENCES auth_users(id) ON DELETE SET NULL,
  pos_session_id uuid NULL REFERENCES accounting_pos_sessions(id) ON DELETE SET NULL,
  label text NOT NULL DEFAULT 'Held bill',
  cart jsonb NOT NULL,
  customer_contact_id uuid NULL REFERENCES accounting_contacts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE accounting_pos_held_bills ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_accounting_pos_held_bills_user_created
  ON accounting_pos_held_bills (user_id, created_at DESC);

-- 7. Invoices & payments: source, pos_session_id, idempotency_key
ALTER TABLE accounting_invoices
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'web',
  ADD COLUMN IF NOT EXISTS pos_session_id uuid NULL REFERENCES accounting_pos_sessions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS idempotency_key text NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_accounting_invoices_source'
  ) THEN
    ALTER TABLE accounting_invoices
      ADD CONSTRAINT chk_accounting_invoices_source
      CHECK (source IN ('web', 'pos', 'store', 'recurring', 'api'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_accounting_invoices_idempotency
  ON accounting_invoices (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_accounting_invoices_pos_session
  ON accounting_invoices (user_id, pos_session_id)
  WHERE pos_session_id IS NOT NULL;

ALTER TABLE accounting_payments
  ADD COLUMN IF NOT EXISTS pos_session_id uuid NULL REFERENCES accounting_pos_sessions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_accounting_payments_pos_session
  ON accounting_payments (user_id, pos_session_id)
  WHERE pos_session_id IS NOT NULL;
