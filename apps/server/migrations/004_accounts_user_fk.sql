-- 004_accounts_user_fk.sql: Clean up unowned test accounts and tie accounts.user_id to auth_users(id)

DELETE FROM chats WHERE account_id IN (SELECT id FROM accounts WHERE user_id IS NULL);
DELETE FROM messages WHERE account_id IN (SELECT id FROM accounts WHERE user_id IS NULL);
DELETE FROM contacts WHERE account_id IN (SELECT id FROM accounts WHERE user_id IS NULL);
DELETE FROM lid_map WHERE account_id IN (SELECT id FROM accounts WHERE user_id IS NULL);
DELETE FROM wa_auth_keys WHERE account_id IN (SELECT id FROM accounts WHERE user_id IS NULL);
DELETE FROM accounts WHERE user_id IS NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'auth_users'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'accounts_user_id_fkey'
    ) THEN
      ALTER TABLE accounts
        ADD CONSTRAINT accounts_user_id_fkey
        FOREIGN KEY (user_id) REFERENCES auth_users(id) ON DELETE CASCADE;
    END IF;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts (user_id);
