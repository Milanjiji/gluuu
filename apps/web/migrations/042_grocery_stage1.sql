ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS fssai_number text NULL;

ALTER TABLE accounting_items
  ADD COLUMN IF NOT EXISTS is_loose_item boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pack_unit text NULL,
  ADD COLUMN IF NOT EXISTS pack_size numeric(12,3) NULL;
