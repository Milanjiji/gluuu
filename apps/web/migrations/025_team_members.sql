-- 025_team_members.sql: Team access A - business membership model & non-tenant FK safety
-- Idempotent migration. RLS enabled with no policies (app connects as service role).

CREATE TABLE IF NOT EXISTS accounting_business_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  member_user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'accountant', 'staff')),
  added_by uuid NULL REFERENCES auth_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_accounting_business_members_biz_member UNIQUE (business_id, member_user_id),
  CONSTRAINT chk_accounting_business_members_owner_self CHECK ((role = 'owner') = (business_id = member_user_id))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_accounting_business_members_owner
  ON accounting_business_members (business_id)
  WHERE role = 'owner';

CREATE INDEX IF NOT EXISTS idx_accounting_business_members_member
  ON accounting_business_members (member_user_id);

CREATE INDEX IF NOT EXISTS idx_accounting_business_members_biz_role
  ON accounting_business_members (business_id, role);

ALTER TABLE accounting_business_members ENABLE ROW LEVEL SECURITY;

-- Protect owner membership rows from modification or deletion outside account purge
CREATE OR REPLACE FUNCTION accounting_business_members_protect_owner()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('app.tenant_purge', true) = 'on' THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.role = 'owner' THEN
      RAISE EXCEPTION 'Owner membership row cannot be deleted outside tenant purge';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.role = 'owner' THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.member_user_id IS DISTINCT FROM OLD.member_user_id THEN
      RAISE EXCEPTION 'Owner membership row cannot be changed';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_accounting_business_members_protect_owner ON accounting_business_members;
CREATE TRIGGER trg_accounting_business_members_protect_owner
  BEFORE UPDATE OR DELETE ON accounting_business_members
  FOR EACH ROW
  EXECUTE FUNCTION accounting_business_members_protect_owner();

-- Seed one owner membership row for every existing auth_users row
INSERT INTO accounting_business_members (business_id, member_user_id, role, added_by)
SELECT id, id, 'owner', id
FROM auth_users
ON CONFLICT (business_id, member_user_id) DO NOTHING;

-- Fix all non-tenant FKs referencing auth_users(id) so deleting a member user
-- sets the actor/creator reference to NULL instead of blocking or cascading.
DO $$
DECLARE
  fk RECORD;
  target_cols CONSTANT text[][] := ARRAY[
    ARRAY['accounting_ledger_entries', 'created_by'],
    ARRAY['accounting_bank_imports', 'created_by'],
    ARRAY['accounting_bank_reconciliations', 'completed_by'],
    ARRAY['accounting_bank_reconciliations', 'undone_by'],
    ARRAY['accounting_bank_matches', 'created_by'],
    ARRAY['accounting_reminder_logs', 'sent_by']
  ];
  pair text[];
  new_con_name text;
BEGIN
  FOREACH pair SLICE 1 IN ARRAY target_cols LOOP
    -- Drop any existing FK on (table, column) referencing auth_users that is not ON DELETE SET NULL ('n')
    FOR fk IN
      SELECT c.conname, c.confdeltype
      FROM pg_constraint c
      JOIN pg_class rel ON rel.oid = c.conrelid
      JOIN pg_attribute att ON att.attrelid = rel.oid AND att.attnum = ANY(c.conkey)
      WHERE c.contype = 'f'
        AND c.confrelid = 'auth_users'::regclass
        AND rel.relname = pair[1]
        AND att.attname = pair[2]
    LOOP
      IF fk.confdeltype <> 'n' THEN
        EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', pair[1], fk.conname);
      END IF;
    END LOOP;

    new_con_name := pair[1] || '_' || pair[2] || '_fkey';
    IF NOT EXISTS (
      SELECT 1
      FROM pg_constraint c
      JOIN pg_class rel ON rel.oid = c.conrelid
      JOIN pg_attribute att ON att.attrelid = rel.oid AND att.attnum = ANY(c.conkey)
      WHERE c.contype = 'f'
        AND c.confrelid = 'auth_users'::regclass
        AND rel.relname = pair[1]
        AND att.attname = pair[2]
        AND c.confdeltype = 'n'
    ) THEN
      EXECUTE format(
        'ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES auth_users(id) ON DELETE SET NULL',
        pair[1],
        new_con_name,
        pair[2]
      );
    END IF;
  END LOOP;
END;
$$;

-- auth_users.role is no longer used for authorization; keep column with harmless default.
ALTER TABLE auth_users ALTER COLUMN role SET DEFAULT 'owner';
UPDATE auth_users SET role = 'owner' WHERE role <> 'owner';
COMMENT ON COLUMN auth_users.role IS 'Deprecated for authorization: membership role in accounting_business_members governs access.';

-- Allow ON DELETE SET NULL on accounting_ledger_entries.created_by when a member user is deleted,
-- while keeping all financial/entry columns strictly immutable.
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
    -- Allow ON DELETE SET NULL on created_by when a user is deleted
    IF OLD.created_by IS NOT NULL
       AND NEW.created_by IS NULL
       AND NEW.id IS NOT DISTINCT FROM OLD.id
       AND NEW.user_id IS NOT DISTINCT FROM OLD.user_id
       AND NEW.entry_number IS NOT DISTINCT FROM OLD.entry_number
       AND NEW.entry_date IS NOT DISTINCT FROM OLD.entry_date
       AND NEW.narration IS NOT DISTINCT FROM OLD.narration
       AND NEW.source_type IS NOT DISTINCT FROM OLD.source_type
       AND NEW.source_id IS NOT DISTINCT FROM OLD.source_id
       AND NEW.reverses_entry_id IS NOT DISTINCT FROM OLD.reverses_entry_id
       AND NEW.reversed_by_entry_id IS NOT DISTINCT FROM OLD.reversed_by_entry_id
       AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
    THEN
      RETURN NEW;
    END IF;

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
