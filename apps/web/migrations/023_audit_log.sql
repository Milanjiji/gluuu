-- 023_audit_log.sql: Immutable audit trail for accounting mutations.
-- Money note: amounts copied into changes/snapshot jsonb are stored exactly as
-- the source rows carry them: NUMERIC money columns arrive as strings in
-- rupees with 2 decimals (e.g. "1234.50"); paise integer columns stay integer
-- strings. This migration never converts them to floats.
-- Idempotent: safe to run repeatedly. RLS enabled with no policies (server-only).

CREATE TABLE IF NOT EXISTS accounting_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  user_id uuid NOT NULL,
  actor_user_id uuid NULL,
  actor_role text NULL,
  actor_label text NULL,
  source text NOT NULL CHECK (source IN ('web','recurring','bank','system','auth')),
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid NULL,
  entity_label text NULL,
  summary text NOT NULL,
  changes jsonb NULL,
  snapshot jsonb NULL,
  related jsonb NULL,
  request_id text NULL,
  ip text NULL,
  user_agent text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- JS-level size cap (16KB) is enforced in app code with a truncated marker;
-- DB CHECK here is a hard backstop so no row can exceed it silently.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'accounting_audit_log_changes_size') THEN
    ALTER TABLE accounting_audit_log
      ADD CONSTRAINT accounting_audit_log_changes_size
      CHECK (changes IS NULL OR octet_length(changes::text) <= 16384);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'accounting_audit_log_snapshot_size') THEN
    ALTER TABLE accounting_audit_log
      ADD CONSTRAINT accounting_audit_log_snapshot_size
      CHECK (snapshot IS NULL OR octet_length(snapshot::text) <= 16384);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS accounting_audit_log_user_seq_idx
  ON accounting_audit_log (user_id, seq DESC);
CREATE INDEX IF NOT EXISTS accounting_audit_log_user_created_idx
  ON accounting_audit_log (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS accounting_audit_log_user_entity_idx
  ON accounting_audit_log (user_id, entity_type, entity_id, seq DESC);
CREATE INDEX IF NOT EXISTS accounting_audit_log_user_actor_idx
  ON accounting_audit_log (user_id, actor_user_id, seq DESC);
CREATE INDEX IF NOT EXISTS accounting_audit_log_user_action_idx
  ON accounting_audit_log (user_id, action, seq DESC);

ALTER TABLE accounting_audit_log ENABLE ROW LEVEL SECURITY;

-- Immutability: block UPDATE/DELETE/TRUNCATE. The ONLY exception is DELETE
-- inside a transaction where app.tenant_purge='on' has been set with
-- set_config(..., true) by the account-deletion code (transaction-local,
-- so it cannot leak to other requests/sessions).
CREATE OR REPLACE FUNCTION fn_block_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('app.tenant_purge', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'The audit log cannot be changed.';
END;
$$;

DROP TRIGGER IF EXISTS trg_block_audit_log_mutation ON accounting_audit_log;
CREATE TRIGGER trg_block_audit_log_mutation
  BEFORE UPDATE OR DELETE ON accounting_audit_log
  FOR EACH ROW
  EXECUTE FUNCTION fn_block_audit_log_mutation();

DROP TRIGGER IF EXISTS trg_block_audit_log_truncate ON accounting_audit_log;
CREATE TRIGGER trg_block_audit_log_truncate
  BEFORE TRUNCATE ON accounting_audit_log
  FOR EACH STATEMENT
  EXECUTE FUNCTION fn_block_audit_log_mutation();

-- Ledger fix (section 1a proof): account deletion is currently BROKEN because
-- the 006 immutability triggers block the ON DELETE CASCADE from auth_users.
-- Allow DELETE only under the same transaction-local tenant_purge flag.
CREATE OR REPLACE FUNCTION fn_block_ledger_lines_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('app.tenant_purge', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Ledger lines are immutable and cannot be updated or deleted';
END;
$$;

CREATE OR REPLACE FUNCTION fn_guard_ledger_entries_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF current_setting('app.tenant_purge', true) = 'on' THEN
      RETURN OLD;
    END IF;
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
