-- 006_ledger.sql: Double-entry ledger tables, immutability triggers, balance constraint trigger, and lock_date

CREATE TABLE IF NOT EXISTS accounting_ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  entry_number BIGINT NOT NULL,
  entry_date DATE NOT NULL,
  narration TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (
    source_type IN (
      'manual',
      'invoice',
      'payment',
      'expense',
      'transfer',
      'opening_balance',
      'reversal',
      'bill',
      'credit_note',
      'vendor_credit',
      'adjustment'
    )
  ),
  source_id UUID NULL,
  reverses_entry_id UUID NULL REFERENCES accounting_ledger_entries(id),
  reversed_by_entry_id UUID NULL REFERENCES accounting_ledger_entries(id),
  created_by UUID NULL REFERENCES auth_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS accounting_ledger_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id UUID NOT NULL REFERENCES accounting_ledger_entries(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  account_id UUID NOT NULL REFERENCES accounting_accounts(id),
  debit_paise BIGINT NOT NULL DEFAULT 0 CHECK (debit_paise >= 0),
  credit_paise BIGINT NOT NULL DEFAULT 0 CHECK (credit_paise >= 0),
  line_narration TEXT NULL,
  contact_id UUID NULL REFERENCES accounting_contacts(id),
  CHECK (
    (debit_paise > 0 AND credit_paise = 0)
    OR (credit_paise > 0 AND debit_paise = 0)
  )
);

CREATE INDEX IF NOT EXISTS accounting_ledger_entries_user_date_idx
  ON accounting_ledger_entries (user_id, entry_date);

CREATE INDEX IF NOT EXISTS accounting_ledger_entries_user_source_idx
  ON accounting_ledger_entries (user_id, source_type, source_id);

CREATE UNIQUE INDEX IF NOT EXISTS accounting_ledger_entries_user_number_uidx
  ON accounting_ledger_entries (user_id, entry_number);

CREATE INDEX IF NOT EXISTS accounting_ledger_lines_account_user_idx
  ON accounting_ledger_lines (account_id, user_id);

CREATE INDEX IF NOT EXISTS accounting_ledger_lines_entry_id_idx
  ON accounting_ledger_lines (entry_id);

CREATE INDEX IF NOT EXISTS accounting_ledger_lines_contact_id_idx
  ON accounting_ledger_lines (contact_id);

ALTER TABLE accounting_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounting_ledger_lines ENABLE ROW LEVEL SECURITY;

-- Add lock_date to accounting_settings
ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS lock_date DATE NULL;

-- Immutability trigger: block UPDATE and DELETE on accounting_ledger_lines
CREATE OR REPLACE FUNCTION fn_block_ledger_lines_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Ledger lines are immutable and cannot be updated or deleted';
END;
$$;

DROP TRIGGER IF EXISTS trg_block_ledger_lines_mutation ON accounting_ledger_lines;
CREATE TRIGGER trg_block_ledger_lines_mutation
  BEFORE UPDATE OR DELETE ON accounting_ledger_lines
  FOR EACH ROW
  EXECUTE FUNCTION fn_block_ledger_lines_mutation();

-- Immutability trigger: block DELETE on accounting_ledger_entries; allow only one-time reversed_by_entry_id update
CREATE OR REPLACE FUNCTION fn_guard_ledger_entries_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Ledger entries cannot be deleted';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.reversed_by_entry_id IS NOT NULL THEN
      RAISE EXCEPTION 'Ledger entry % is already reversed and cannot be modified', OLD.id;
    END IF;

    IF NEW.reversed_by_entry_id IS NULL THEN
      RAISE EXCEPTION 'Ledger entries cannot be updated except to set reversed_by_entry_id';
    END IF;

    IF NEW.id IS DISTINCT FROM OLD.id
      OR NEW.user_id IS DISTINCT FROM OLD.user_id
      OR NEW.entry_number IS DISTINCT FROM OLD.entry_number
      OR NEW.entry_date IS DISTINCT FROM OLD.entry_date
      OR NEW.narration IS DISTINCT FROM OLD.narration
      OR NEW.source_type IS DISTINCT FROM OLD.source_type
      OR NEW.source_id IS DISTINCT FROM OLD.source_id
      OR NEW.reverses_entry_id IS DISTINCT FROM OLD.reverses_entry_id
      OR NEW.created_by IS DISTINCT FROM OLD.created_by
      OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'Ledger entries are immutable; only reversed_by_entry_id may be set once';
    END IF;

    RETURN NEW;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_ledger_entries_mutation ON accounting_ledger_entries;
CREATE TRIGGER trg_guard_ledger_entries_mutation
  BEFORE UPDATE OR DELETE ON accounting_ledger_entries
  FOR EACH ROW
  EXECUTE FUNCTION fn_guard_ledger_entries_mutation();

-- Deferred constraint trigger: verify debits == credits and >= 2 lines at commit
CREATE OR REPLACE FUNCTION fn_check_ledger_entry_balanced()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_debit BIGINT;
  v_credit BIGINT;
  v_count INTEGER;
BEGIN
  SELECT
    COALESCE(SUM(debit_paise), 0),
    COALESCE(SUM(credit_paise), 0),
    COUNT(*)
  INTO v_debit, v_credit, v_count
  FROM accounting_ledger_lines
  WHERE entry_id = NEW.id;

  IF v_count < 2 THEN
    RAISE EXCEPTION 'Ledger entry % must have at least 2 lines (found %)', NEW.id, v_count;
  END IF;

  IF v_debit <= 0 OR v_debit <> v_credit THEN
    RAISE EXCEPTION 'Ledger entry % is unbalanced at commit: debit_paise=%, credit_paise=%', NEW.id, v_debit, v_credit;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_ledger_entry_balanced ON accounting_ledger_entries;
CREATE CONSTRAINT TRIGGER trg_check_ledger_entry_balanced
  AFTER INSERT ON accounting_ledger_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION fn_check_ledger_entry_balanced();
