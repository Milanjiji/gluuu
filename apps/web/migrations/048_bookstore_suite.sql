ALTER TABLE accounting_items
  ADD COLUMN IF NOT EXISTS isbn_code text NULL,
  ADD COLUMN IF NOT EXISTS book_author text NULL,
  ADD COLUMN IF NOT EXISTS book_publisher text NULL;

CREATE TABLE IF NOT EXISTS accounting_bookstore_vouchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  code text NOT NULL,
  initial_amount numeric(12,2) NOT NULL,
  remaining_balance numeric(12,2) NOT NULL,
  recipient_name text NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_bookstore_vouchers_code
  ON accounting_bookstore_vouchers (user_id, upper(code));
