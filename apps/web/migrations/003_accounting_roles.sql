-- 003_accounting_roles.sql: Add role column to auth_users for accounting permissions

ALTER TABLE auth_users
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'owner'
  CHECK (role IN ('owner', 'accountant', 'staff'));
