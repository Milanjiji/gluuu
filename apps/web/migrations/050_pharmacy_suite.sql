ALTER TABLE accounting_items
  ADD COLUMN IF NOT EXISTS is_schedule_h boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS drug_composition text NULL;

ALTER TABLE accounting_invoices
  ADD COLUMN IF NOT EXISTS doctor_name text NULL,
  ADD COLUMN IF NOT EXISTS patient_name text NULL,
  ADD COLUMN IF NOT EXISTS prescription_number text NULL;
