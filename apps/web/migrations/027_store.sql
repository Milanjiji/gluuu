-- 027_store.sql: Store 1 - public storefront settings and item display fields
-- Idempotent migration. RLS enabled with no policies (app connects as service role).

CREATE TABLE IF NOT EXISTS store_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth_users(id) ON DELETE CASCADE,
  store_name text NOT NULL,
  slug text NOT NULL UNIQUE,
  is_published boolean NOT NULL DEFAULT false,
  hero_image_url text NULL,
  hero_title text NOT NULL DEFAULT 'Welcome',
  hero_subtitle text NULL,
  primary_button_label text NOT NULL DEFAULT 'See products',
  secondary_button_label text NOT NULL DEFAULT 'Chat on WhatsApp',
  whatsapp_number text NULL,
  products_heading text NOT NULL DEFAULT 'Our products',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_store_settings_slug_format CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$')
);

ALTER TABLE store_settings ENABLE ROW LEVEL SECURITY;

ALTER TABLE accounting_items
  ADD COLUMN IF NOT EXISTS image_url text NULL,
  ADD COLUMN IF NOT EXISTS shop_description text NULL,
  ADD COLUMN IF NOT EXISTS show_in_store boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS store_sort integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_accounting_items_store
  ON accounting_items (user_id, show_in_store, is_active, store_sort)
  WHERE deleted_at IS NULL;
