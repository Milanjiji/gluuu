-- 021_reminders.sql: Payment reminders (WhatsApp), reminder logs, and settings

-- a. accounting_contacts: reuse existing phone column; add whatsapp_number and reminders_enabled
ALTER TABLE accounting_contacts
  ADD COLUMN IF NOT EXISTS whatsapp_number TEXT NULL,
  ADD COLUMN IF NOT EXISTS reminders_enabled BOOLEAN NOT NULL DEFAULT TRUE;

-- b. accounting_reminder_logs
CREATE TABLE IF NOT EXISTS accounting_reminder_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES accounting_contacts(id),
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'whatsapp_link')),
  status TEXT NOT NULL CHECK (status IN ('sent', 'failed', 'opened')),
  message_text TEXT NOT NULL,
  amount_due_paise BIGINT NOT NULL,
  as_of_date DATE NOT NULL,
  invoice_ids UUID[] NOT NULL DEFAULT '{}',
  whatsapp_account_id TEXT NULL,
  to_number TEXT NOT NULL,
  error TEXT NULL,
  sent_by UUID NULL REFERENCES auth_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_accounting_reminder_logs_user_contact_created
  ON accounting_reminder_logs (user_id, contact_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_accounting_reminder_logs_user_created
  ON accounting_reminder_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_accounting_reminder_logs_invoice_ids_gin
  ON accounting_reminder_logs USING GIN (invoice_ids);

ALTER TABLE accounting_reminder_logs ENABLE ROW LEVEL SECURITY;

-- c. accounting_settings: reminder template and guardrails
ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS reminder_template TEXT NOT NULL DEFAULT E'Hello {customer},\n\nThis is a friendly reminder from {business} regarding your overdue invoices totalling Rs {total_due} as of {today}.\n\n{invoice_list}\n\nOldest overdue: {oldest_days} days.\nPlease arrange payment at your earliest convenience. Thank you.',
  ADD COLUMN IF NOT EXISTS reminder_line_template TEXT NOT NULL DEFAULT '{invoice_number} dated {issue_date}: Rs {amount_due} (due {due_date}, {days_overdue} days overdue)',
  ADD COLUMN IF NOT EXISTS reminder_min_days_overdue INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS reminder_cooldown_days INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS reminder_daily_cap INTEGER NOT NULL DEFAULT 20,
  ADD COLUMN IF NOT EXISTS reminder_quiet_start TIME NOT NULL DEFAULT '21:00',
  ADD COLUMN IF NOT EXISTS reminder_quiet_end TIME NOT NULL DEFAULT '08:00';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'accounting_settings_reminder_min_days_chk'
  ) THEN
    ALTER TABLE accounting_settings
      ADD CONSTRAINT accounting_settings_reminder_min_days_chk
      CHECK (reminder_min_days_overdue BETWEEN 0 AND 365);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'accounting_settings_reminder_cooldown_chk'
  ) THEN
    ALTER TABLE accounting_settings
      ADD CONSTRAINT accounting_settings_reminder_cooldown_chk
      CHECK (reminder_cooldown_days BETWEEN 0 AND 60);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'accounting_settings_reminder_daily_cap_chk'
  ) THEN
    ALTER TABLE accounting_settings
      ADD CONSTRAINT accounting_settings_reminder_daily_cap_chk
      CHECK (reminder_daily_cap BETWEEN 1 AND 100);
  END IF;
END $$;
