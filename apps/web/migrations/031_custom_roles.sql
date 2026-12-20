-- 031_custom_roles.sql
-- Reusable custom roles with granular per-feature Read / Write / Delete permissions.

CREATE TABLE IF NOT EXISTS accounting_custom_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, name)
);

CREATE INDEX IF NOT EXISTS idx_accounting_custom_roles_business
  ON accounting_custom_roles (business_id);

ALTER TABLE accounting_business_members
  ADD COLUMN IF NOT EXISTS custom_role_id UUID NULL
  REFERENCES accounting_custom_roles(id) ON DELETE SET NULL;

ALTER TABLE accounting_business_invites
  ADD COLUMN IF NOT EXISTS custom_role_id UUID NULL
  REFERENCES accounting_custom_roles(id) ON DELETE SET NULL;
