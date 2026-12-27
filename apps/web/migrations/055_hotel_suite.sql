-- Hotels, Resorts & Homestays suite: rooms, stays/bookings, and guest room folio charges

CREATE TABLE IF NOT EXISTS accounting_hotel_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  room_number VARCHAR(40) NOT NULL,
  floor VARCHAR(40) NOT NULL DEFAULT 'Ground',
  room_type VARCHAR(60) NOT NULL DEFAULT 'Deluxe',
  nightly_rate NUMERIC(14,2) NOT NULL DEFAULT 0,
  extra_bed_rate NUMERIC(14,2) NOT NULL DEFAULT 0,
  max_guests INTEGER NOT NULL DEFAULT 2,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 12,
  status VARCHAR(24) NOT NULL DEFAULT 'available', -- available | occupied | dirty | maintenance
  amenities TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, room_number)
);

CREATE INDEX IF NOT EXISTS idx_hotel_rooms_user_status
  ON accounting_hotel_rooms (user_id, status);

CREATE TABLE IF NOT EXISTS accounting_hotel_stays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  booking_number VARCHAR(40) NOT NULL,
  room_id UUID NOT NULL REFERENCES accounting_hotel_rooms(id) ON DELETE RESTRICT,
  guest_name VARCHAR(160) NOT NULL,
  guest_phone VARCHAR(40),
  guest_email VARCHAR(160),
  id_proof_type VARCHAR(40),
  id_proof_number VARCHAR(80),
  adults INTEGER NOT NULL DEFAULT 1,
  children INTEGER NOT NULL DEFAULT 0,
  extra_beds INTEGER NOT NULL DEFAULT 0,
  check_in_date DATE NOT NULL,
  check_out_date DATE NOT NULL,
  checked_in_at TIMESTAMPTZ,
  checked_out_at TIMESTAMPTZ,
  nightly_rate NUMERIC(14,2) NOT NULL DEFAULT 0,
  extra_bed_rate NUMERIC(14,2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 12,
  advance_paid NUMERIC(14,2) NOT NULL DEFAULT 0,
  payment_mode VARCHAR(40) DEFAULT 'Cash',
  status VARCHAR(24) NOT NULL DEFAULT 'reserved', -- reserved | checked_in | checked_out | cancelled
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, booking_number)
);

CREATE INDEX IF NOT EXISTS idx_hotel_stays_user_status
  ON accounting_hotel_stays (user_id, status, check_in_date);

CREATE TABLE IF NOT EXISTS accounting_hotel_folio_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  stay_id UUID NOT NULL REFERENCES accounting_hotel_stays(id) ON DELETE CASCADE,
  category VARCHAR(40) NOT NULL DEFAULT 'room_service', -- room_tariff | extra_bed | room_service | minibar | laundry | spa | transport | misc | payment
  description VARCHAR(240) NOT NULL,
  quantity NUMERIC(10,2) NOT NULL DEFAULT 1,
  unit_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  is_payment BOOLEAN NOT NULL DEFAULT FALSE,
  payment_mode VARCHAR(40),
  posted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hotel_folio_stay
  ON accounting_hotel_folio_items (user_id, stay_id, posted_at DESC);
