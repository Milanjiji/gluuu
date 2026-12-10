-- 019_recurring.sql
-- Recurring invoice and expense profiles + execution run log.
-- Profiles never post to the ledger or change stock; only generated documents do.

CREATE TABLE IF NOT EXISTS accounting_recurring_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('invoice', 'expense')),
  name text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed')),
  frequency_unit text NOT NULL CHECK (frequency_unit IN ('day', 'week', 'month', 'year')),
  frequency_interval integer NOT NULL CHECK (frequency_interval >= 1 AND frequency_interval <= 366),
  start_date date NOT NULL,
  end_date date NULL,
  max_occurrences integer NULL CHECK (max_occurrences > 0),
  occurrences_created integer NOT NULL DEFAULT 0,
  anchor_day integer NULL,
  next_run_date date NULL,
  last_run_at timestamptz NULL,
  last_error text NULL,
  consecutive_failures integer NOT NULL DEFAULT 0,
  payload jsonb NOT NULL,
  contact_id uuid NULL REFERENCES accounting_contacts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_accounting_recurring_profiles_user_status
  ON accounting_recurring_profiles (user_id, status);

CREATE INDEX IF NOT EXISTS idx_accounting_recurring_profiles_due
  ON accounting_recurring_profiles (status, next_run_date)
  WHERE deleted_at IS NULL;

ALTER TABLE accounting_recurring_profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS accounting_recurring_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES accounting_recurring_profiles(id) ON DELETE CASCADE,
  scheduled_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('success', 'failed')),
  document_type text NULL CHECK (document_type IN ('invoice', 'expense')),
  document_id uuid NULL,
  error text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_accounting_recurring_runs_unique_success
  ON accounting_recurring_runs (profile_id, scheduled_date)
  WHERE status = 'success';

CREATE INDEX IF NOT EXISTS idx_accounting_recurring_runs_profile_created
  ON accounting_recurring_runs (profile_id, created_at DESC);

ALTER TABLE accounting_recurring_runs ENABLE ROW LEVEL SECURITY;

ALTER TABLE accounting_invoices
  ADD COLUMN IF NOT EXISTS recurring_profile_id uuid NULL REFERENCES accounting_recurring_profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_accounting_invoices_recurring_profile
  ON accounting_invoices (recurring_profile_id);

ALTER TABLE accounting_expenses
  ADD COLUMN IF NOT EXISTS recurring_profile_id uuid NULL REFERENCES accounting_recurring_profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_accounting_expenses_recurring_profile
  ON accounting_expenses (recurring_profile_id);

ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'Asia/Kolkata';
