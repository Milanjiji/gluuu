-- 038: Staff-pocket change reimbursements in Counter Billing (POS)
INSERT INTO accounting_accounts (user_id, code, name, type, subtype, system_key, is_system)
SELECT u.id, '2350', 'Staff Change Payable', 'liability', 'other', 'staff_change_payable', true
FROM auth_users u
WHERE u.deleted_at IS NULL
ON CONFLICT (user_id, system_key) WHERE system_key IS NOT NULL DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'accounting_ledger_entries_source_type_check'
  ) THEN
    ALTER TABLE accounting_ledger_entries DROP CONSTRAINT accounting_ledger_entries_source_type_check;
  END IF;
  ALTER TABLE accounting_ledger_entries
    ADD CONSTRAINT accounting_ledger_entries_source_type_check
    CHECK (source_type IN (
      'manual','invoice','payment','expense','transfer','opening_balance','reversal',
      'bill','credit_note','vendor_credit','adjustment','cogs','stock_adjustment',
      'opening_stock','stock_return','grn','pos_staff_change'
    ));
END $$;

CREATE TABLE IF NOT EXISTS accounting_pos_staff_change (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  pos_session_id uuid NOT NULL REFERENCES accounting_pos_sessions(id) ON DELETE CASCADE,
  invoice_id uuid NULL REFERENCES accounting_invoices(id) ON DELETE SET NULL,
  staff_user_id uuid NULL REFERENCES auth_users(id) ON DELETE SET NULL,
  staff_name text NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','settled','cancelled')),
  created_entry_id uuid NULL REFERENCES accounting_ledger_entries(id),
  settled_at timestamptz NULL,
  settled_by uuid NULL REFERENCES auth_users(id) ON DELETE SET NULL,
  settled_method text NULL CHECK (settled_method IN ('cash','bank','upi')),
  settled_session_id uuid NULL REFERENCES accounting_pos_sessions(id) ON DELETE SET NULL,
  settled_entry_id uuid NULL REFERENCES accounting_ledger_entries(id),
  notes text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE accounting_pos_staff_change ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_pos_staff_change_user_status
  ON accounting_pos_staff_change (user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pos_staff_change_session
  ON accounting_pos_staff_change (pos_session_id);
