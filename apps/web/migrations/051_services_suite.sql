CREATE TABLE IF NOT EXISTS accounting_service_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  booking_number text NOT NULL,
  booking_type text NOT NULL DEFAULT 'appointment' CHECK (booking_type IN ('appointment', 'job_card')),
  customer_name text NOT NULL,
  customer_phone text NULL,
  service_name text NOT NULL,
  staff_name text NULL,
  scheduled_at text NULL,
  advance_paid numeric(12,2) NOT NULL DEFAULT 0,
  notes text NULL,
  status text NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'in_progress', 'ready', 'completed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_bookings_user
  ON accounting_service_bookings (user_id, status, created_at DESC);
