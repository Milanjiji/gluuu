-- Tier 1 Storefront Marketing, SEO, Pixels & Website Lead Capture

ALTER TABLE store_settings
  ADD COLUMN IF NOT EXISTS announcement_text VARCHAR(200),
  ADD COLUMN IF NOT EXISTS announcement_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS seo_title VARCHAR(120),
  ADD COLUMN IF NOT EXISTS seo_description VARCHAR(300),
  ADD COLUMN IF NOT EXISTS meta_pixel_id VARCHAR(40),
  ADD COLUMN IF NOT EXISTS ga_measurement_id VARCHAR(40),
  ADD COLUMN IF NOT EXISTS instagram_url VARCHAR(240),
  ADD COLUMN IF NOT EXISTS facebook_url VARCHAR(240),
  ADD COLUMN IF NOT EXISTS lead_capture_enabled BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS store_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  store_slug VARCHAR(60) NOT NULL,
  name VARCHAR(160) NOT NULL,
  phone VARCHAR(40),
  email VARCHAR(160),
  message TEXT,
  utm_source VARCHAR(80),
  utm_campaign VARCHAR(120),
  status VARCHAR(24) NOT NULL DEFAULT 'new', -- new | contacted | quoted | won | lost
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_leads_user_status
  ON store_leads (user_id, status, created_at DESC);
