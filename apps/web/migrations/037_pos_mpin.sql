-- 037: POS Manager MPIN & Email OTP verification
ALTER TABLE accounting_settings
  ADD COLUMN IF NOT EXISTS pos_mpin_hash text NULL,
  ADD COLUMN IF NOT EXISTS pos_mpin_updated_at timestamptz NULL;

CREATE TABLE IF NOT EXISTS accounting_mpin_otps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  otp_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz NULL,
  attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE accounting_mpin_otps ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_accounting_mpin_otps_user_created
  ON accounting_mpin_otps (user_id, created_at DESC);
