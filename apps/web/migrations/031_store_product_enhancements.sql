-- 031_store_product_enhancements.sql: Multi-photo image_urls and wholesale_price on accounting_items
-- Idempotent migration.

ALTER TABLE accounting_items
  ADD COLUMN IF NOT EXISTS image_urls text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS wholesale_price numeric(12,2) NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_accounting_items_wholesale_price'
  ) THEN
    ALTER TABLE accounting_items
      ADD CONSTRAINT chk_accounting_items_wholesale_price
      CHECK (wholesale_price IS NULL OR wholesale_price >= 0);
  END IF;
END $$;

UPDATE accounting_items
SET image_urls = ARRAY[image_url]
WHERE image_url IS NOT NULL
  AND COALESCE(array_length(image_urls, 1), 0) = 0;
