-- 020_bank_reconciliation.sql
-- Bank reconciliation: bank_account_id on payments/expenses, bank settings,
-- CSV imports, statement lines, matches, reconciliations, and immutability triggers.

ALTER TABLE accounting_payments
  ADD COLUMN IF NOT EXISTS bank_account_id uuid NULL REFERENCES accounting_accounts(id);

ALTER TABLE accounting_expenses
  ADD COLUMN IF NOT EXISTS bank_account_id uuid NULL REFERENCES accounting_accounts(id);

CREATE TABLE IF NOT EXISTS accounting_bank_account_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES accounting_accounts(id),
  start_date date NOT NULL,
  opening_statement_balance_paise bigint NOT NULL,
  books_balance_at_start_paise bigint NOT NULL,
  opening_difference_paise bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, account_id)
);

ALTER TABLE accounting_bank_account_settings ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS accounting_bank_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES accounting_accounts(id),
  file_name text NOT NULL,
  row_count integer NOT NULL DEFAULT 0,
  imported_count integer NOT NULL DEFAULT 0,
  duplicate_count integer NOT NULL DEFAULT 0,
  skipped_count integer NOT NULL DEFAULT 0,
  date_from date NULL,
  date_to date NULL,
  mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid NULL REFERENCES auth_users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_accounting_bank_imports_user_account
  ON accounting_bank_imports (user_id, account_id, created_at DESC)
  WHERE deleted_at IS NULL;

ALTER TABLE accounting_bank_imports ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS accounting_bank_reconciliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES accounting_accounts(id),
  period_start date NULL,
  statement_end_date date NOT NULL,
  opening_statement_balance_paise bigint NOT NULL,
  closing_statement_balance_paise bigint NOT NULL,
  books_balance_paise bigint NOT NULL,
  cleared_balance_paise bigint NOT NULL,
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','undone')),
  notes text NULL,
  completed_by uuid NULL REFERENCES auth_users(id),
  completed_at timestamptz NOT NULL DEFAULT now(),
  undone_by uuid NULL REFERENCES auth_users(id),
  undone_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_accounting_bank_reconciliations_lookup
  ON accounting_bank_reconciliations (user_id, account_id, statement_end_date DESC);

ALTER TABLE accounting_bank_reconciliations ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS accounting_bank_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES accounting_accounts(id),
  kind text NOT NULL CHECK (kind IN ('manual','suggested','created')),
  created_by uuid NULL REFERENCES auth_users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz NULL,
  reconciliation_id uuid NULL REFERENCES accounting_bank_reconciliations(id)
);

CREATE INDEX IF NOT EXISTS idx_accounting_bank_matches_reconciliation
  ON accounting_bank_matches (reconciliation_id);

ALTER TABLE accounting_bank_matches ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS accounting_bank_statement_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES accounting_accounts(id),
  import_id uuid NOT NULL REFERENCES accounting_bank_imports(id),
  line_no integer NOT NULL,
  line_date date NOT NULL,
  description text NOT NULL DEFAULT '',
  reference text NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise <> 0),
  balance_after_paise bigint NULL,
  dedupe_hash text NOT NULL,
  occurrence integer NOT NULL DEFAULT 1,
  match_id uuid NULL REFERENCES accounting_bank_matches(id),
  reconciliation_id uuid NULL REFERENCES accounting_bank_reconciliations(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_accounting_bank_stmt_dedupe
  ON accounting_bank_statement_lines (user_id, account_id, dedupe_hash, occurrence)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_accounting_bank_stmt_date
  ON accounting_bank_statement_lines (user_id, account_id, line_date);

CREATE INDEX IF NOT EXISTS idx_accounting_bank_stmt_match
  ON accounting_bank_statement_lines (match_id);

CREATE INDEX IF NOT EXISTS idx_accounting_bank_stmt_recon
  ON accounting_bank_statement_lines (reconciliation_id);

CREATE INDEX IF NOT EXISTS idx_accounting_bank_stmt_import
  ON accounting_bank_statement_lines (import_id);

ALTER TABLE accounting_bank_statement_lines ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS accounting_bank_match_ledger_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES accounting_bank_matches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES accounting_accounts(id),
  ledger_line_id uuid NOT NULL REFERENCES accounting_ledger_lines(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ledger_line_id)
);

CREATE INDEX IF NOT EXISTS idx_accounting_bank_mll_match
  ON accounting_bank_match_ledger_lines (match_id);

ALTER TABLE accounting_bank_match_ledger_lines ENABLE ROW LEVEL SECURITY;

-- Safety triggers: prevent mutating/deleting reconciled statement lines and matches
CREATE OR REPLACE FUNCTION guard_reconciled_bank_statement_line()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.reconciliation_id IS NOT NULL THEN
      RAISE EXCEPTION 'Reconciled bank statement lines cannot be deleted';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.reconciliation_id IS NOT NULL THEN
    IF NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL THEN
      RAISE EXCEPTION 'Reconciled bank statement lines cannot be deleted';
    END IF;
    IF NEW.amount_paise IS DISTINCT FROM OLD.amount_paise
       OR NEW.line_date IS DISTINCT FROM OLD.line_date
       OR NEW.account_id IS DISTINCT FROM OLD.account_id THEN
      RAISE EXCEPTION 'Reconciled bank statement lines cannot have amount, date, or account changed';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_reconciled_bank_statement_line ON accounting_bank_statement_lines;
CREATE TRIGGER trg_guard_reconciled_bank_statement_line
BEFORE UPDATE OR DELETE ON accounting_bank_statement_lines
FOR EACH ROW
EXECUTE FUNCTION guard_reconciled_bank_statement_line();

CREATE OR REPLACE FUNCTION guard_reconciled_bank_match()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.reconciliation_id IS NOT NULL THEN
      RAISE EXCEPTION 'Reconciled bank matches cannot be deleted';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.reconciliation_id IS NOT NULL THEN
    IF NEW.removed_at IS NOT NULL AND OLD.removed_at IS NULL THEN
      RAISE EXCEPTION 'Reconciled bank matches cannot be removed';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_reconciled_bank_match ON accounting_bank_matches;
CREATE TRIGGER trg_guard_reconciled_bank_match
BEFORE UPDATE OR DELETE ON accounting_bank_matches
FOR EACH ROW
EXECUTE FUNCTION guard_reconciled_bank_match();
