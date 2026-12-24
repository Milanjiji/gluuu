-- 036: Parent-Child Product Variants on accounting_items
ALTER TABLE accounting_items
  ADD COLUMN IF NOT EXISTS is_variant_parent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS parent_item_id uuid NULL REFERENCES accounting_items(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS variant_options jsonb NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_accounting_items_parent_not_child'
  ) THEN
    ALTER TABLE accounting_items
      ADD CONSTRAINT chk_accounting_items_parent_not_child
      CHECK (NOT (is_variant_parent = true AND parent_item_id IS NOT NULL));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_accounting_items_parent_id
  ON accounting_items (user_id, parent_item_id)
  WHERE parent_item_id IS NOT NULL AND deleted_at IS NULL;
