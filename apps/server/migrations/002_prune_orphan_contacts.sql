-- 002_prune_orphan_contacts.sql: Remove contacts and lid_map rows that have no matching chat

DELETE FROM contacts ct
WHERE NOT EXISTS (
  SELECT 1
  FROM chats ch
  WHERE ch.account_id = ct.account_id
    AND (
      ch.jid = ct.jid
      OR EXISTS (
        SELECT 1
        FROM lid_map lm
        WHERE lm.account_id = ct.account_id
          AND ((lm.lid = ct.jid AND lm.pn = ch.jid) OR (lm.pn = ct.jid AND lm.lid = ch.jid))
      )
    )
);

DELETE FROM lid_map lm
WHERE NOT EXISTS (
  SELECT 1
  FROM chats ch
  WHERE ch.account_id = lm.account_id
    AND (ch.jid = lm.lid OR ch.jid = lm.pn)
);
