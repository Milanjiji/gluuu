-- 026_team_invites.sql: Team access B - business invitations
-- Idempotent migration. RLS enabled with no policies (app connects as service role).

CREATE TABLE IF NOT EXISTS accounting_business_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('accountant', 'staff')),
  token_hash text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid NULL REFERENCES auth_users(id) ON DELETE SET NULL,
  invited_by_label text NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_by uuid NULL REFERENCES auth_users(id) ON DELETE SET NULL,
  accepted_at timestamptz NULL,
  revoked_at timestamptz NULL,
  last_sent_at timestamptz NULL,
  send_count integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_accounting_business_invites_token_hash UNIQUE (token_hash)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_accounting_business_invites_pending
  ON accounting_business_invites (business_id, email)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_accounting_business_invites_biz_status
  ON accounting_business_invites (business_id, status);

CREATE INDEX IF NOT EXISTS idx_accounting_business_invites_email_status
  ON accounting_business_invites (email, status);

ALTER TABLE accounting_business_invites ENABLE ROW LEVEL SECURITY;
