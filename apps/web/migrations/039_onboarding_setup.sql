-- 039: Onboarding setup fields on accounting_settings
ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS business_sector text NULL,
  ADD COLUMN IF NOT EXISTS onboarding_completed boolean NOT NULL DEFAULT false;

UPDATE accounting_settings
SET onboarding_completed = true
WHERE business_name IS NOT NULL
  AND trim(business_name) <> ''
  AND onboarding_completed = false;
