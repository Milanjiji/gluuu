-- 032_business_logo_url.sql
-- Adds business_logo_url to accounting_settings for Purchase Order & document branding.

ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS business_logo_url text null;
