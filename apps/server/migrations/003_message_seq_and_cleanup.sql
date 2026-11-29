-- 003_message_seq_and_cleanup.sql:
-- 1. Add seq and created_at columns to messages, allow NULL ts when history message lacks timestamp
-- 2. Update lookup index to (account_id, chat_jid, ts DESC NULLS LAST, seq DESC)
-- 3. One-time cleanup of ingest-time messages (>5 messages in same chat within 1000ms window)

ALTER TABLE messages ADD COLUMN IF NOT EXISTS seq INTEGER NOT NULL DEFAULT 0;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS created_at BIGINT;
ALTER TABLE messages ALTER COLUMN ts DROP NOT NULL;

DROP INDEX IF EXISTS idx_messages_lookup;
CREATE INDEX IF NOT EXISTS idx_messages_lookup
  ON messages (account_id, chat_jid, ts DESC NULLS LAST, seq DESC);

WITH bad_msgs AS (
  SELECT m.account_id, m.chat_jid, m.id
  FROM messages m
  WHERE m.ts IS NOT NULL
    AND (m.created_at IS NULL OR ABS(m.ts - m.created_at) <= 300000)
    AND (
      SELECT COUNT(*)
      FROM messages m2
      WHERE m2.account_id = m.account_id
        AND m2.chat_jid = m.chat_jid
        AND m2.ts IS NOT NULL
        AND m2.ts BETWEEN m.ts - 500 AND m.ts + 500
    ) > 5
),
affected_chats AS (
  SELECT DISTINCT account_id, chat_jid FROM bad_msgs
),
deleted AS (
  DELETE FROM messages m
  USING bad_msgs b
  WHERE m.account_id = b.account_id AND m.id = b.id
  RETURNING m.account_id, m.chat_jid
)
UPDATE chats c
SET history_complete = FALSE,
    last_message_ts = (
      SELECT MAX(m.ts)
      FROM messages m
      WHERE m.account_id = c.account_id AND m.chat_jid = c.jid AND m.ts IS NOT NULL
    )
FROM affected_chats a
WHERE c.account_id = a.account_id AND c.jid = a.chat_jid;
