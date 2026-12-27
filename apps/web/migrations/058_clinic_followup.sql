-- Add follow_up_date to OPD visits
ALTER TABLE accounting_clinic_visits
  ADD COLUMN IF NOT EXISTS follow_up_date DATE;
