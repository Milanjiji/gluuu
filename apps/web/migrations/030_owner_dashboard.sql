-- 030_owner_dashboard.sql: Add reorder_level to accounting_items
-- Idempotent migration.

ALTER TABLE accounting_items
  ADD COLUMN IF NOT EXISTS reorder_level numeric(12,3) NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_accounting_items_reorder_level'
  ) THEN
    ALTER TABLE accounting_items
      ADD CONSTRAINT chk_accounting_items_reorder_level
      CHECK (reorder_level IS NULL OR reorder_level >= 0);
  END IF;
END $$;
