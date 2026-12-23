-- 035: Add SKU and Shelf/Bin Location to accounting_items
ALTER TABLE accounting_items
  ADD COLUMN IF NOT EXISTS sku text NULL,
  ADD COLUMN IF NOT EXISTS bin_location text NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_accounting_items_user_sku_unique
  ON accounting_items (user_id, lower(sku))
  WHERE sku IS NOT NULL AND deleted_at IS NULL;
