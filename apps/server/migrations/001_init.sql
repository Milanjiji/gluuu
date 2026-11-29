-- 001_init.sql: Initial PostgreSQL schema for gluuu wa-service

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  user_id UUID NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL,
  phone_number TEXT,
  profile_name TEXT,
  qr TEXT,
  browser_desc TEXT,
  show_online BOOLEAN NOT NULL DEFAULT FALSE,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS chats (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  jid TEXT NOT NULL,
  name TEXT,
  last_message_preview TEXT,
  last_message_ts BIGINT,
  unread_count INTEGER NOT NULL DEFAULT 0,
  last_message_key TEXT,
  history_complete BOOLEAN NOT NULL DEFAULT FALSE,
  pinned BIGINT NOT NULL DEFAULT 0,
  name_priority INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account_id, jid)
);

CREATE TABLE IF NOT EXISTS messages (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  chat_jid TEXT NOT NULL,
  id TEXT NOT NULL,
  from_me BOOLEAN NOT NULL,
  sender TEXT NOT NULL,
  text TEXT,
  type TEXT NOT NULL DEFAULT 'text',
  media_path TEXT,
  media_mime TEXT,
  file_size BIGINT,
  duration INTEGER,
  file_name TEXT,
  thumbnail TEXT,
  media_info TEXT,
  media_status TEXT,
  status TEXT NOT NULL DEFAULT 'sent',
  ts BIGINT NOT NULL,
  raw_key TEXT,
  reactions TEXT,
  PRIMARY KEY (account_id, id)
);

CREATE TABLE IF NOT EXISTS contacts (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  jid TEXT NOT NULL,
  name TEXT,
  phone TEXT,
  name_priority INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account_id, jid)
);

CREATE TABLE IF NOT EXISTS lid_map (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  lid TEXT NOT NULL,
  pn TEXT NOT NULL,
  PRIMARY KEY (account_id, lid)
);

CREATE TABLE IF NOT EXISTS wa_auth_keys (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  key_type TEXT NOT NULL,
  key_id TEXT NOT NULL,
  encrypted_value TEXT NOT NULL,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY (account_id, key_type, key_id)
);

CREATE INDEX IF NOT EXISTS idx_messages_lookup ON messages (account_id, chat_jid, ts DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_chats_lookup ON chats (account_id, pinned DESC, last_message_ts DESC);
CREATE INDEX IF NOT EXISTS idx_lid_map_pn ON lid_map (account_id, pn);
CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts (user_id);

-- Enable Row Level Security on all tables with NO policies (service-role/postgres only)
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE lid_map ENABLE ROW LEVEL SECURITY;
ALTER TABLE wa_auth_keys ENABLE ROW LEVEL SECURITY;
