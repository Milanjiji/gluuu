import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import {
  NamePriority,
  type AccountStatus,
  type UIStatus,
  type WhatsAppAccount,
  type WhatsAppChat,
  type WhatsAppContact,
  type WhatsAppMessage,
} from "./types";
import { logger } from "./logger";

export function isRealName(name: string | null | undefined): boolean {
  if (!name) return false;
  const trimmed = name.trim();
  if (!trimmed) return false;
  if (trimmed.includes("@lid") || trimmed.includes("@s.whatsapp.net")) return false;
  if (trimmed === "Unknown contact" || trimmed === "Group Chat") return false;
  if (/^\+?\d{7,}$/.test(trimmed)) return false;
  return true;
}

export function cleanNameString(name: string | null | undefined): string | null {
  if (!name) return null;
  const trimmed = name.trim();
  if (!isRealName(trimmed)) return null;
  return trimmed;
}

const DATA_DIR = path.resolve(process.cwd(), ".data");
const DB_PATH = path.join(DATA_DIR, "wa.db");

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const db = new Database(DB_PATH);

// Configure WAL mode and busy timeout for maximum concurrency and reliability
db.pragma("journal_mode = WAL");
db.pragma("busy_timeout = 5000");
db.pragma("synchronous = NORMAL");

// Initialize tables and indexes
db.exec(`
  CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    status TEXT NOT NULL,
    phone_number TEXT,
    profile_name TEXT,
    qr TEXT,
    browser_desc TEXT,
    show_online INTEGER DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chats (
    account_id TEXT NOT NULL,
    jid TEXT NOT NULL,
    name TEXT,
    last_message_preview TEXT,
    last_message_ts INTEGER,
    unread_count INTEGER DEFAULT 0,
    last_message_key TEXT,
    history_complete INTEGER DEFAULT 0,
    pinned INTEGER DEFAULT 0,
    name_priority INTEGER DEFAULT 0,
    PRIMARY KEY (account_id, jid)
  );

  CREATE TABLE IF NOT EXISTS messages (
    account_id TEXT NOT NULL,
    chat_jid TEXT NOT NULL,
    id TEXT NOT NULL,
    from_me INTEGER NOT NULL,
    sender TEXT NOT NULL,
    text TEXT,
    type TEXT DEFAULT 'text',
    media_path TEXT,
    media_mime TEXT,
    file_size INTEGER,
    duration INTEGER,
    file_name TEXT,
    thumbnail TEXT,
    media_info TEXT,
    media_status TEXT,
    status TEXT DEFAULT 'sent',
    ts INTEGER NOT NULL,
    raw_key TEXT,
    reactions TEXT,
    PRIMARY KEY (account_id, id)
  );

  CREATE TABLE IF NOT EXISTS contacts (
    account_id TEXT NOT NULL,
    jid TEXT NOT NULL,
    name TEXT,
    phone TEXT,
    name_priority INTEGER DEFAULT 0,
    PRIMARY KEY (account_id, jid)
  );

  CREATE TABLE IF NOT EXISTS lid_map (
    account_id TEXT NOT NULL,
    lid TEXT NOT NULL,
    pn TEXT NOT NULL,
    PRIMARY KEY (account_id, lid)
  );

  CREATE INDEX IF NOT EXISTS idx_messages_lookup ON messages (account_id, chat_jid, ts DESC, id DESC);
  CREATE INDEX IF NOT EXISTS idx_chats_lookup ON chats (account_id, pinned DESC, last_message_ts DESC);
  CREATE INDEX IF NOT EXISTS idx_lid_map_pn ON lid_map (account_id, pn);
`);

// Automated migration: ensure messages table uses PRIMARY KEY (account_id, id)
try {
  const cols = db.prepare("PRAGMA table_info(messages)").all() as Array<{ name: string; pk: number }>;
  const chatJidCol = cols.find((c) => c.name === "chat_jid");
  if (chatJidCol && chatJidCol.pk > 0) {
    logger.info("Migrating messages table schema to PRIMARY KEY (account_id, id)");
    db.transaction(() => {
      db.exec(`
        CREATE TABLE messages_temp (
          account_id TEXT NOT NULL,
          chat_jid TEXT NOT NULL,
          id TEXT NOT NULL,
          from_me INTEGER NOT NULL,
          sender TEXT NOT NULL,
          text TEXT,
          type TEXT DEFAULT 'text',
          media_path TEXT,
          media_mime TEXT,
          status TEXT DEFAULT 'sent',
          ts INTEGER NOT NULL,
          raw_key TEXT,
          reactions TEXT,
          PRIMARY KEY (account_id, id)
        );

        INSERT OR REPLACE INTO messages_temp
        SELECT
          account_id,
          chat_jid,
          id,
          from_me,
          sender,
          text,
          type,
          media_path,
          media_mime,
          status,
          ts,
          raw_key,
          reactions
        FROM messages
        ORDER BY
          CASE status
            WHEN 'deleted' THEN 5
            WHEN 'read' THEN 4
            WHEN 'delivered' THEN 3
            WHEN 'sent' THEN 2
            ELSE 1
          END ASC,
          CASE WHEN text IS NOT NULL AND trim(text) != '' THEN 1 ELSE 0 END ASC,
          ts ASC;

        DROP TABLE messages;
        ALTER TABLE messages_temp RENAME TO messages;
        CREATE INDEX IF NOT EXISTS idx_messages_lookup ON messages (account_id, chat_jid, ts DESC, id DESC);
      `);
    })();
  }
} catch (err) {
  logger.error({ err }, "Error running messages table migration");
}

try {
  db.exec("ALTER TABLE messages ADD COLUMN reactions TEXT");
} catch {}

try {
  db.exec("ALTER TABLE chats ADD COLUMN history_complete INTEGER DEFAULT 0");
} catch {}

try {
  const chatCols = db.prepare("PRAGMA table_info(chats)").all() as Array<{ name: string; notnull: number }>;
  const tsCol = chatCols.find((c) => c.name === "last_message_ts");
  const hasPinned = chatCols.some((c) => c.name === "pinned");
  const hasPriority = chatCols.some((c) => c.name === "name_priority");

  if (tsCol && tsCol.notnull === 1) {
    logger.info("Migrating chats table schema to make last_message_ts nullable and add pinned/name_priority");
    db.transaction(() => {
      db.exec(`
        CREATE TABLE chats_temp (
          account_id TEXT NOT NULL,
          jid TEXT NOT NULL,
          name TEXT,
          last_message_preview TEXT,
          last_message_ts INTEGER,
          unread_count INTEGER DEFAULT 0,
          last_message_key TEXT,
          history_complete INTEGER DEFAULT 0,
          pinned INTEGER DEFAULT 0,
          name_priority INTEGER DEFAULT 0,
          PRIMARY KEY (account_id, jid)
        );

        INSERT OR REPLACE INTO chats_temp (account_id, jid, name, last_message_preview, last_message_ts, unread_count, last_message_key, history_complete)
        SELECT account_id, jid, name, last_message_preview, last_message_ts, unread_count, last_message_key, history_complete FROM chats;

        DROP TABLE chats;
        ALTER TABLE chats_temp RENAME TO chats;
        CREATE INDEX IF NOT EXISTS idx_chats_lookup ON chats (account_id, pinned DESC, last_message_ts DESC);
      `);
    })();
  } else {
    if (!hasPinned) {
      try { db.exec("ALTER TABLE chats ADD COLUMN pinned INTEGER DEFAULT 0"); } catch {}
    }
    if (!hasPriority) {
      try { db.exec("ALTER TABLE chats ADD COLUMN name_priority INTEGER DEFAULT 0"); } catch {}
    }
  }
} catch (err) {
  logger.error({ err }, "Error running chats table migration");
}

try {
  const contactCols = db.prepare("PRAGMA table_info(contacts)").all() as Array<{ name: string }>;
  if (!contactCols.some((c) => c.name === "name_priority")) {
    db.exec("ALTER TABLE contacts ADD COLUMN name_priority INTEGER DEFAULT 0");
  }
} catch (err) {
  logger.error({ err }, "Error running contacts table migration");
}

try {
  const accCols = db.prepare("PRAGMA table_info(accounts)").all() as Array<{ name: string }>;
  if (!accCols.some((c) => c.name === "show_online")) {
    db.exec("ALTER TABLE accounts ADD COLUMN show_online INTEGER DEFAULT 0");
  }
} catch (err) {
  logger.error({ err }, "Error running accounts table migration");
}

try {
  const msgCols = db.prepare("PRAGMA table_info(messages)").all() as Array<{ name: string }>;
  const colNames = new Set(msgCols.map((c) => c.name));
  if (!colNames.has("file_size")) db.exec("ALTER TABLE messages ADD COLUMN file_size INTEGER");
  if (!colNames.has("duration")) db.exec("ALTER TABLE messages ADD COLUMN duration INTEGER");
  if (!colNames.has("file_name")) db.exec("ALTER TABLE messages ADD COLUMN file_name TEXT");
  if (!colNames.has("thumbnail")) db.exec("ALTER TABLE messages ADD COLUMN thumbnail TEXT");
  if (!colNames.has("media_info")) db.exec("ALTER TABLE messages ADD COLUMN media_info TEXT");
  if (!colNames.has("media_status")) db.exec("ALTER TABLE messages ADD COLUMN media_status TEXT");
} catch (err) {
  logger.error({ err }, "Error checking or adding media columns to messages table");
}

export function mapAccountStatusToUI(status: AccountStatus): UIStatus {
  switch (status) {
    case "open":
      return "connected";
    case "qr":
      return "scan_qr";
    case "connecting":
      return "connecting";
    case "idle":
    case "closing":
    case "unlinked":
    case "replaced":
    case "error":
    default:
      return "disconnected";
  }
}

export function resetAccountStatusesOnStartup() {
  try {
    db.prepare(`
      UPDATE accounts
      SET status = 'idle', qr = NULL
      WHERE status != 'unlinked'
    `).run();
    logger.info("Reset all active account statuses in DB to idle on startup");
  } catch (err) {
    logger.error({ err }, "Error resetting account statuses on startup");
  }
}

export function cleanJidNumber(jid: string): string {
  if (!jid) return "";
  const part = jid.split("@")[0] || "";
  return part.split(":")[0] || "";
}

// Canonical JID resolver using lid_map
export function resolveCanonicalJid(accountId: string, jid: string): string {
  if (!jid || jid.endsWith("@g.us") || jid === "status@broadcast" || jid.endsWith("@broadcast") || jid.endsWith("@newsletter")) {
    return jid;
  }

  try {
    if (jid.endsWith("@lid")) {
      const row = db
        .prepare("SELECT pn FROM lid_map WHERE account_id = ? AND lid = ?")
        .get(accountId, jid) as { pn?: string } | undefined;
      if (row?.pn) {
        return row.pn.endsWith("@s.whatsapp.net") ? row.pn : `${cleanJidNumber(row.pn)}@s.whatsapp.net`;
      }
      const num = cleanJidNumber(jid);
      const rowNum = db
        .prepare("SELECT pn FROM lid_map WHERE account_id = ? AND lid LIKE ?")
        .get(accountId, `${num}%`) as { pn?: string } | undefined;
      if (rowNum?.pn) {
        return rowNum.pn.endsWith("@s.whatsapp.net") ? rowNum.pn : `${cleanJidNumber(rowNum.pn)}@s.whatsapp.net`;
      }
    }
  } catch (err) {
    logger.error({ err, accountId, jid }, "Error resolving canonical JID");
  }

  return jid;
}

export function mergeLidChatIntoCanonical(accountId: string, lid: string, pn: string) {
  try {
    const cleanLidJid = lid.endsWith("@lid") ? lid : `${cleanJidNumber(lid)}@lid`;
    const cleanPnJid = pn.endsWith("@s.whatsapp.net") ? pn : `${cleanJidNumber(pn)}@s.whatsapp.net`;

    if (cleanLidJid === cleanPnJid) return;

    db.transaction(() => {
      // 1. Move messages: deduplicate first
      db.prepare(`
        DELETE FROM messages
        WHERE account_id = ? AND chat_jid = ? AND id IN (
          SELECT id FROM messages WHERE account_id = ? AND chat_jid = ?
        )
      `).run(accountId, cleanLidJid, accountId, cleanPnJid);

      db.prepare(`
        UPDATE OR IGNORE messages
        SET chat_jid = ?
        WHERE account_id = ? AND chat_jid = ?
      `).run(cleanPnJid, accountId, cleanLidJid);

      db.prepare(`
        DELETE FROM messages
        WHERE account_id = ? AND chat_jid = ?
      `).run(accountId, cleanLidJid);

      // 2. Merge chats row
      const lidChat = db.prepare("SELECT * FROM chats WHERE account_id = ? AND jid = ?").get(accountId, cleanLidJid) as {
        name: string | null;
        last_message_preview: string | null;
        last_message_ts: number | null;
        unread_count: number;
        last_message_key: string | null;
        pinned?: number;
        name_priority?: number;
      } | undefined;

      const pnChat = db.prepare("SELECT * FROM chats WHERE account_id = ? AND jid = ?").get(accountId, cleanPnJid) as {
        name: string | null;
        last_message_preview: string | null;
        last_message_ts: number | null;
        unread_count: number;
        last_message_key: string | null;
        pinned?: number;
        name_priority?: number;
      } | undefined;

      if (lidChat) {
        if (pnChat) {
          const tsLid = lidChat.last_message_ts ?? 0;
          const tsPn = pnChat.last_message_ts ?? 0;
          const newerTs = Math.max(tsLid, tsPn) || (lidChat.last_message_ts ?? pnChat.last_message_ts ?? null);
          const preview = tsLid > tsPn
            ? (lidChat.last_message_preview || pnChat.last_message_preview)
            : (pnChat.last_message_preview || lidChat.last_message_preview);
          const lastKey = tsLid > tsPn
            ? (lidChat.last_message_key || pnChat.last_message_key)
            : (pnChat.last_message_key || lidChat.last_message_key);
          const unread = Math.max(pnChat.unread_count || 0, lidChat.unread_count || 0);
          const pinned = Math.max(pnChat.pinned || 0, lidChat.pinned || 0);

          let name: string | null = null;
          let priority = 0;
          if (pnChat.name && isRealName(pnChat.name) && (pnChat.name_priority ?? 0) >= (lidChat.name_priority ?? 0)) {
            name = pnChat.name;
            priority = pnChat.name_priority ?? NamePriority.CHAT_NAME;
          } else if (lidChat.name && isRealName(lidChat.name)) {
            name = lidChat.name;
            priority = lidChat.name_priority ?? NamePriority.CHAT_NAME;
          } else if (pnChat.name && isRealName(pnChat.name)) {
            name = pnChat.name;
            priority = pnChat.name_priority ?? NamePriority.CHAT_NAME;
          }

          db.prepare(`
            UPDATE chats
            SET name = COALESCE(?, chats.name),
                name_priority = MAX(chats.name_priority, ?),
                last_message_preview = ?,
                last_message_ts = ?,
                unread_count = ?,
                last_message_key = ?,
                pinned = ?
            WHERE account_id = ? AND jid = ?
          `).run(name, priority, preview, newerTs, unread, lastKey, pinned, accountId, cleanPnJid);

          db.prepare("DELETE FROM chats WHERE account_id = ? AND jid = ?").run(accountId, cleanLidJid);
        } else {
          // No pnChat row yet, update lidChat to canonical JID
          const name = (lidChat.name && isRealName(lidChat.name)) ? lidChat.name : null;
          const priority = name ? (lidChat.name_priority || NamePriority.CHAT_NAME) : 0;
          db.prepare(`
            UPDATE OR REPLACE chats
            SET jid = ?, name = ?, name_priority = ?
            WHERE account_id = ? AND jid = ?
          `).run(cleanPnJid, name, priority, accountId, cleanLidJid);
        }
      }

      // 3. Merge contacts row
      const lidContact = db.prepare("SELECT * FROM contacts WHERE account_id = ? AND jid = ?").get(accountId, cleanLidJid) as {
        name: string | null;
        phone: string | null;
        name_priority?: number;
      } | undefined;

      const pnContact = db.prepare("SELECT * FROM contacts WHERE account_id = ? AND jid = ?").get(accountId, cleanPnJid) as {
        name: string | null;
        phone: string | null;
        name_priority?: number;
      } | undefined;

      const cleanNum = cleanJidNumber(cleanPnJid);
      if (lidContact) {
        let bestName: string | null = null;
        let priority = 0;
        if (pnContact?.name && isRealName(pnContact.name) && (pnContact.name_priority ?? 0) >= (lidContact.name_priority ?? 0)) {
          bestName = pnContact.name;
          priority = pnContact.name_priority ?? NamePriority.CONTACT_NAME;
        } else if (lidContact.name && isRealName(lidContact.name)) {
          bestName = lidContact.name;
          priority = lidContact.name_priority ?? NamePriority.CONTACT_NAME;
        } else if (pnContact?.name && isRealName(pnContact.name)) {
          bestName = pnContact.name;
          priority = pnContact.name_priority ?? NamePriority.CONTACT_NAME;
        }

        if (pnContact) {
          db.prepare("UPDATE contacts SET name = COALESCE(?, name), name_priority = MAX(name_priority, ?), phone = ? WHERE account_id = ? AND jid = ?")
            .run(bestName, priority, `+${cleanNum}`, accountId, cleanPnJid);
          db.prepare("DELETE FROM contacts WHERE account_id = ? AND jid = ?").run(accountId, cleanLidJid);
        } else {
          db.prepare("UPDATE OR REPLACE contacts SET jid = ?, name = ?, name_priority = ?, phone = ? WHERE account_id = ? AND jid = ?")
            .run(cleanPnJid, bestName, priority, `+${cleanNum}`, accountId, cleanLidJid);
        }
      }
    })();
  } catch (err) {
    logger.error({ err, accountId, lid, pn }, "Failed to merge LID chat into canonical");
  }
}

export function setLidPnMapping(accountId: string, lid: string, pn: string) {
  try {
    const cleanLid = lid.endsWith("@lid") ? lid : `${cleanJidNumber(lid)}@lid`;
    const cleanPn = pn.endsWith("@s.whatsapp.net") ? pn : `${cleanJidNumber(pn)}@s.whatsapp.net`;
    db.prepare(
      `INSERT INTO lid_map (account_id, lid, pn) VALUES (?, ?, ?)
       ON CONFLICT(account_id, lid) DO UPDATE SET pn = excluded.pn`
    ).run(accountId, cleanLid, cleanPn);

    // Immediately merge existing messages and chat rows for this LID
    mergeLidChatIntoCanonical(accountId, cleanLid, cleanPn);

    // When a LID mapping arrives for a chat or contact, update its name if the mapped phone number has a contact name
    const contactRow = db.prepare(`
      SELECT name, name_priority FROM contacts WHERE account_id = ? AND jid = ?
    `).get(accountId, cleanPn) as { name?: string | null; name_priority?: number } | undefined;

    if (contactRow?.name && isRealName(contactRow.name)) {
      const priority = contactRow.name_priority || NamePriority.CONTACT_NAME;
      db.prepare(`
        UPDATE chats
        SET name = ?, name_priority = ?
        WHERE account_id = ? AND (jid = ? OR jid = ?)
          AND (? >= name_priority OR name IS NULL OR name = '')
      `).run(contactRow.name, priority, accountId, cleanLid, cleanPn, priority);
    }
  } catch (err) {
    logger.error({ err, accountId, lid, pn }, "Failed to save LID/PN mapping");
  }
}

// Accounts Repository
export function getAccounts(): WhatsAppAccount[] {
  try {
    const rows = db.prepare("SELECT * FROM accounts ORDER BY created_at ASC").all() as Array<{
      id: string;
      name: string;
      status: string;
      phone_number: string | null;
      profile_name: string | null;
      qr: string | null;
      browser_desc: string | null;
      show_online?: number | null;
      created_at: number;
      updated_at: number;
    }>;

    return rows.map((r) => {
      const counts = db
        .prepare(
          `SELECT
            (SELECT COUNT(*) FROM chats WHERE account_id = ?) as chatsCount,
            (SELECT COUNT(*) FROM messages WHERE account_id = ?) as messagesCount`
        )
        .get(r.id, r.id) as { chatsCount: number; messagesCount: number } | undefined;

      const status = (r.status || "idle") as AccountStatus;
      return {
        id: r.id,
        name: r.name,
        status,
        uiStatus: mapAccountStatusToUI(status),
        phoneNumber: r.phone_number ?? undefined,
        profileName: r.profile_name ?? undefined,
        qr: r.qr,
        browserDesc: r.browser_desc ?? undefined,
        showOnline: Boolean(r.show_online),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        chatsCount: counts?.chatsCount ?? 0,
        messagesCount: counts?.messagesCount ?? 0,
      };
    });
  } catch (err) {
    logger.error({ err }, "Error getting accounts from DB");
    return [];
  }
}

export function getAccount(id: string): WhatsAppAccount | null {
  try {
    const r = db.prepare("SELECT * FROM accounts WHERE id = ?").get(id) as
      | {
          id: string;
          name: string;
          status: string;
          phone_number: string | null;
          profile_name: string | null;
          qr: string | null;
          browser_desc: string | null;
          show_online?: number | null;
          created_at: number;
          updated_at: number;
        }
      | undefined;

    if (!r) return null;

    const counts = db
      .prepare(
        `SELECT
          (SELECT COUNT(*) FROM chats WHERE account_id = ?) as chatsCount,
          (SELECT COUNT(*) FROM messages WHERE account_id = ?) as messagesCount`
      )
      .get(id, id) as { chatsCount: number; messagesCount: number } | undefined;

    const status = (r.status || "idle") as AccountStatus;
    return {
      id: r.id,
      name: r.name,
      status,
      uiStatus: mapAccountStatusToUI(status),
      phoneNumber: r.phone_number ?? undefined,
      profileName: r.profile_name ?? undefined,
      qr: r.qr,
      browserDesc: r.browser_desc ?? undefined,
      showOnline: Boolean(r.show_online),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      chatsCount: counts?.chatsCount ?? 0,
      messagesCount: counts?.messagesCount ?? 0,
    };
  } catch (err) {
    logger.error({ err, id }, "Error getting account from DB");
    return null;
  }
}

export function upsertAccount(account: Partial<WhatsAppAccount> & { id: string; name?: string }) {
  try {
    const existing = db.prepare("SELECT * FROM accounts WHERE id = ?").get(account.id) as
      | {
          name: string;
          status: string;
          phone_number: string | null;
          profile_name: string | null;
          qr: string | null;
          browser_desc: string | null;
          show_online?: number | null;
          created_at: number;
        }
      | undefined;

    const now = Date.now();
    const name = account.name ?? existing?.name ?? "WhatsApp";
    const status = account.status ?? (existing?.status as AccountStatus) ?? "idle";
    const phoneNumber = account.phoneNumber !== undefined ? account.phoneNumber : (existing?.phone_number ?? null);
    const profileName = account.profileName !== undefined ? account.profileName : (existing?.profile_name ?? null);
    const qr = account.qr !== undefined ? account.qr : (existing?.qr ?? null);
    const browserDesc = account.browserDesc !== undefined ? account.browserDesc : (existing?.browser_desc ?? null);
    const showOnline = account.showOnline !== undefined ? (account.showOnline ? 1 : 0) : (existing?.show_online ?? 0);
    const createdAt = existing?.created_at ?? now;

    db.prepare(
      `INSERT INTO accounts (id, name, status, phone_number, profile_name, qr, browser_desc, show_online, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         status = excluded.status,
         phone_number = excluded.phone_number,
         profile_name = excluded.profile_name,
         qr = excluded.qr,
         browser_desc = excluded.browser_desc,
         show_online = excluded.show_online,
         updated_at = excluded.updated_at`
    ).run(account.id, name, status, phoneNumber, profileName, qr, browserDesc, showOnline, createdAt, now);
  } catch (err) {
    logger.error({ err, account }, "Error upserting account in DB");
  }
}

export function updateAccountShowOnline(id: string, showOnline: boolean) {
  try {
    db.prepare("UPDATE accounts SET show_online = ?, updated_at = ? WHERE id = ?").run(
      showOnline ? 1 : 0,
      Date.now(),
      id
    );
  } catch (err) {
    logger.error({ err, id, showOnline }, "Error updating show_online in DB");
  }
}

export function deleteAccount(id: string) {
  try {
    const trans = db.transaction(() => {
      db.prepare("DELETE FROM messages WHERE account_id = ?").run(id);
      db.prepare("DELETE FROM chats WHERE account_id = ?").run(id);
      db.prepare("DELETE FROM contacts WHERE account_id = ?").run(id);
      db.prepare("DELETE FROM lid_map WHERE account_id = ?").run(id);
      db.prepare("DELETE FROM accounts WHERE id = ?").run(id);
    });
    trans();
  } catch (err) {
    logger.error({ err, id }, "Error deleting account from DB");
  }
}

// Helper to check if a chat has at least 1 real, readable message
export function hasRealMessages(accountId: string, chatJid: string): boolean {
  try {
    const canonical = resolveCanonicalJid(accountId, chatJid);
    const row = db.prepare(`
      SELECT 1 FROM messages
      WHERE account_id = ? AND (chat_jid = ? OR chat_jid = ?)
        AND (
          (text IS NOT NULL AND trim(text) != '' AND type != 'system')
          OR type IN ('image', 'video', 'audio', 'document', 'sticker', 'unsupported')
        )
      LIMIT 1
    `).get(accountId, chatJid, canonical);
    return Boolean(row);
  } catch {
    return false;
  }
}

export function countRealMessages(accountId: string, chatJid: string): number {
  try {
    const canonical = resolveCanonicalJid(accountId, chatJid);
    const row = db.prepare(`
      SELECT count(*) as cnt FROM messages
      WHERE account_id = ? AND (chat_jid = ? OR chat_jid = ?)
        AND (
          (text IS NOT NULL AND trim(text) != '' AND type != 'system')
          OR type IN ('image', 'video', 'audio', 'document', 'sticker', 'unsupported')
        )
    `).get(accountId, chatJid, canonical) as { cnt: number } | undefined;
    return row?.cnt || 0;
  } catch {
    return 0;
  }
}

export function updateChatNameIfUnset(accountId: string, chatJid: string, newName: string, priority: number = NamePriority.PUSH_NAME) {
  try {
    const canonical = resolveCanonicalJid(accountId, chatJid);
    const cleanName = cleanNameString(newName);
    if (!cleanName) return;
    db.prepare(`
      UPDATE chats
      SET name = ?, name_priority = ?
      WHERE account_id = ? AND (jid = ? OR jid = ?)
        AND (name IS NULL OR name = '' OR ? >= name_priority)
    `).run(cleanName, priority, accountId, chatJid, canonical, priority);
  } catch (err) {
    logger.error({ err, accountId, chatJid, newName }, "Failed to update chat name");
  }
}

// Chats Repository
export function getChats(accountId: string): WhatsAppChat[] {
  try {
    const rows = db
      .prepare(`
        SELECT * FROM chats
        WHERE account_id = ?
        ORDER BY
          CASE WHEN pinned > 0 THEN 1 ELSE 0 END DESC,
          pinned DESC,
          last_message_ts DESC NULLS LAST
      `)
      .all(accountId) as Array<{
      account_id: string;
      jid: string;
      name: string | null;
      last_message_preview: string | null;
      last_message_ts: number | null;
      unread_count: number;
      last_message_key: string | null;
      history_complete?: number | null;
      pinned?: number | null;
      name_priority?: number | null;
    }>;

    const result: WhatsAppChat[] = [];
    const seenJids = new Set<string>();

    for (const r of rows) {
      // 1. Always hide status@broadcast, @broadcast, @newsletter
      if (r.jid === "status@broadcast" || r.jid.endsWith("@broadcast") || r.jid.endsWith("@newsletter")) {
        continue;
      }

      // 2. Hide WhatsApp system account ("0@s.whatsapp.net" or any number part "0" or shorter than 7 digits)
      const cleanNum = cleanJidNumber(r.jid);
      const isGroup = r.jid.endsWith("@g.us");
      if (!isGroup && (cleanNum === "0" || cleanNum.length < 7 || r.jid === "0@s.whatsapp.net")) {
        continue;
      }

      // 3. Resolve LID -> phone number JID if possible
      let canonicalJid = r.jid;
      if (r.jid.endsWith("@lid")) {
        canonicalJid = resolveCanonicalJid(accountId, r.jid);
        if (canonicalJid !== r.jid) {
          mergeLidChatIntoCanonical(accountId, r.jid, canonicalJid);
          if (seenJids.has(canonicalJid)) {
            continue;
          }
        }
      }

      if (seenJids.has(canonicalJid)) {
        continue;
      }

      const isCanonicalLid = canonicalJid.endsWith("@lid");
      const canonicalCleanNum = cleanJidNumber(canonicalJid);
      const realMsgsExist = hasRealMessages(accountId, canonicalJid);

      // 4. Query saved contact name from contacts table
      const contactRow = db.prepare(`
        SELECT name, phone FROM contacts
        WHERE account_id = ? AND (jid = ? OR jid = ?)
      `).get(accountId, canonicalJid, r.jid) as { name?: string | null; phone?: string | null } | undefined;

      const hasSavedContactName = Boolean(contactRow?.name && isRealName(contactRow.name));

      // Determine display name and phone number (NEVER display digits of a @lid as a phone number)
      // Name Priority:
      // 1. Saved contact name (from contacts table)
      // 2. Verified business name
      // 3. Notify / pushName
      // 4. Chat name from WhatsApp (chat.name / subject)
      // 5. Formatted phone number (only if not group and not LID)
      // 6. "Unknown contact"
      let displayName: string;
      if (isGroup) {
        displayName = isRealName(r.name) ? r.name! : "Group Chat";
      } else if (hasSavedContactName && contactRow?.name) {
        displayName = contactRow.name;
      } else if (r.name && isRealName(r.name)) {
        displayName = r.name;
      } else if (!isCanonicalLid && canonicalCleanNum.length >= 7) {
        displayName = `+${canonicalCleanNum}`;
      } else {
        displayName = "Unknown contact";
      }

      const phoneNumber = isGroup
        ? "Group"
        : isCanonicalLid
        ? undefined
        : `+${canonicalCleanNum}`;

      // 5. Visibility rules (Phone-like chat list):
      // Hide only: status@broadcast, @broadcast, @newsletter, WhatsApp system account,
      // and truly empty chats with no name and no mapped phone number.
      if (!isGroup && isCanonicalLid) {
        const hasTimestamp = Boolean(r.last_message_ts && r.last_message_ts > 0);
        if (displayName === "Unknown contact" && !realMsgsExist && !hasTimestamp) {
          continue;
        }
      }

      // Check latest message for preview and timestamp
      let preview = r.last_message_preview || "";
      let lastTs: number | null = r.last_message_ts ?? null;
      const latestMsg = db.prepare(`
        SELECT text, type, ts FROM messages
        WHERE account_id = ? AND (chat_jid = ? OR chat_jid = ?)
          AND ((text IS NOT NULL AND trim(text) != '') OR type IN ('image', 'video', 'audio', 'document', 'sticker', 'system', 'unsupported'))
        ORDER BY ts DESC LIMIT 1
      `).get(accountId, canonicalJid, r.jid) as { text?: string | null; type?: string; ts?: number } | undefined;

      if (latestMsg) {
        preview = latestMsg.text || (latestMsg.type && latestMsg.type !== "text" ? `[${latestMsg.type}]` : "");
        if (latestMsg.ts) {
          lastTs = lastTs !== null ? Math.max(lastTs, latestMsg.ts) : latestMsg.ts;
        }
      }

      let parsedKey: unknown;
      if (r.last_message_key) {
        try {
          parsedKey = JSON.parse(r.last_message_key);
        } catch {}
      }

      seenJids.add(canonicalJid);
      result.push({
        jid: canonicalJid,
        name: displayName,
        phoneNumber,
        lastMessage: preview,
        timestamp: lastTs,
        pinned: r.pinned || 0,
        unreadCount: r.unread_count,
        lastMessageKey: parsedKey,
        historyComplete: Boolean(r.history_complete),
        namePriority: r.name_priority ?? 0,
      });
    }

    // Sort rule:
    // 1. Pinned chats first (newest pin time first)
    // 2. Then newest timestamp first
    // 3. Chats with no known timestamp (null) go to the bottom (never the top)
    result.sort((a, b) => {
      const pinA = a.pinned || 0;
      const pinB = b.pinned || 0;
      if (pinA > 0 || pinB > 0) {
        if (pinA > 0 && pinB > 0) return pinB - pinA;
        return pinA > 0 ? -1 : 1;
      }
      const tsA = a.timestamp;
      const tsB = b.timestamp;
      if (tsA !== null && tsB !== null) return tsB - tsA;
      if (tsA !== null && tsB === null) return -1;
      if (tsA === null && tsB !== null) return 1;
      return 0;
    });

    return result;
  } catch (err) {
    logger.error({ err, accountId }, "Error getting chats from DB");
    return [];
  }
}

export function getChat(accountId: string, jid: string): WhatsAppChat | null {
  try {
    const canonical = resolveCanonicalJid(accountId, jid);
    const cleanNum = cleanJidNumber(canonical);
    const isGroup = canonical.endsWith("@g.us");

    if (!isGroup && (cleanNum === "0" || cleanNum.length < 7 || canonical === "0@s.whatsapp.net")) {
      return null;
    }
    if (canonical === "status@broadcast" || canonical.endsWith("@broadcast") || canonical.endsWith("@newsletter")) {
      return null;
    }

    const r = db
      .prepare("SELECT * FROM chats WHERE account_id = ? AND (jid = ? OR jid = ?)")
      .get(accountId, jid, canonical) as
      | {
          account_id: string;
          jid: string;
          name: string | null;
          last_message_preview: string | null;
          last_message_ts: number | null;
          unread_count: number;
          last_message_key: string | null;
          history_complete: number;
          pinned?: number | null;
          name_priority?: number | null;
        }
      | undefined;

    if (!r) return null;

    const isLid = canonical.endsWith("@lid");
    const contactRow = db.prepare(`
      SELECT name FROM contacts
      WHERE account_id = ? AND (jid = ? OR jid = ?)
    `).get(accountId, canonical, jid) as { name?: string | null } | undefined;

    const hasSavedName = Boolean(contactRow?.name && isRealName(contactRow.name));

    const displayName = isGroup
      ? (isRealName(r.name) ? r.name! : "Group Chat")
      : hasSavedName && contactRow?.name
      ? contactRow.name
      : r.name && isRealName(r.name)
      ? r.name
      : !isLid && cleanNum.length >= 7
      ? `+${cleanNum}`
      : "Unknown contact";

    const phoneNumber = isGroup ? "Group" : isLid ? undefined : `+${cleanNum}`;

    let parsedKey: unknown;
    if (r.last_message_key) {
      try {
        parsedKey = JSON.parse(r.last_message_key);
      } catch {}
    }

    let preview = r.last_message_preview || "";
    let lastTs: number | null = r.last_message_ts ?? null;
    const latestMsg = db.prepare(`
      SELECT text, type, ts FROM messages
      WHERE account_id = ? AND (chat_jid = ? OR chat_jid = ?)
        AND ((text IS NOT NULL AND trim(text) != '') OR type IN ('image', 'video', 'audio', 'document', 'sticker', 'system', 'unsupported'))
      ORDER BY ts DESC LIMIT 1
    `).get(accountId, canonical, jid) as { text?: string | null; type?: string; ts?: number } | undefined;

    if (latestMsg) {
      preview = latestMsg.text || (latestMsg.type && latestMsg.type !== "text" ? `[${latestMsg.type}]` : "");
      if (latestMsg.ts) {
        lastTs = lastTs !== null ? Math.max(lastTs, latestMsg.ts) : latestMsg.ts;
      }
    }

    return {
      jid: canonical,
      name: displayName,
      phoneNumber,
      lastMessage: preview,
      timestamp: lastTs,
      pinned: r.pinned || 0,
      unreadCount: r.unread_count,
      lastMessageKey: parsedKey,
      historyComplete: Boolean(r.history_complete),
      namePriority: r.name_priority ?? 0,
    };
  } catch (err) {
    logger.error({ err, accountId, jid }, "Error getting chat from DB");
    return null;
  }
}

export function upsertChat(accountId: string, chat: WhatsAppChat, defaultPriority: number = NamePriority.UNKNOWN) {
  try {
    const canonicalJid = resolveCanonicalJid(accountId, chat.jid);
    const keyJson = chat.lastMessageKey ? JSON.stringify(chat.lastMessageKey) : null;
    const historyComplete = chat.historyComplete ? 1 : 0;
    const cleanName = cleanNameString(chat.name);
    const priority = chat.namePriority ?? (cleanName ? (chat.jid.endsWith("@g.us") ? NamePriority.CHAT_NAME : defaultPriority || NamePriority.CHAT_NAME) : NamePriority.UNKNOWN);
    const pinnedVal = chat.pinned || 0;

    db.prepare(
      `INSERT INTO chats (account_id, jid, name, last_message_preview, last_message_ts, unread_count, last_message_key, history_complete, pinned, name_priority)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(account_id, jid) DO UPDATE SET
         name = CASE
           WHEN excluded.name IS NOT NULL AND excluded.name != '' AND (excluded.name_priority >= chats.name_priority OR chats.name IS NULL OR chats.name = '')
             THEN excluded.name
           ELSE chats.name
         END,
         name_priority = CASE
           WHEN excluded.name IS NOT NULL AND excluded.name != '' AND (excluded.name_priority >= chats.name_priority OR chats.name IS NULL OR chats.name = '')
             THEN excluded.name_priority
           ELSE chats.name_priority
         END,
         last_message_preview = CASE
           WHEN excluded.last_message_preview IS NOT NULL THEN excluded.last_message_preview
           ELSE chats.last_message_preview
         END,
         last_message_ts = CASE
           WHEN excluded.last_message_ts IS NOT NULL AND (chats.last_message_ts IS NULL OR excluded.last_message_ts > chats.last_message_ts)
             THEN excluded.last_message_ts
           ELSE chats.last_message_ts
         END,
         unread_count = excluded.unread_count,
         last_message_key = CASE
           WHEN excluded.last_message_key IS NOT NULL THEN excluded.last_message_key
           ELSE chats.last_message_key
         END,
         history_complete = CASE
           WHEN excluded.history_complete = 1 THEN 1
           ELSE chats.history_complete
         END,
         pinned = CASE
           WHEN excluded.pinned > 0 THEN excluded.pinned
           ELSE chats.pinned
         END`
    ).run(
      accountId,
      canonicalJid,
      cleanName,
      chat.lastMessage || null,
      chat.timestamp ?? null,
      chat.unreadCount || 0,
      keyJson,
      historyComplete,
      pinnedVal,
      priority
    );
  } catch (err) {
    logger.error({ err, accountId, chat }, "Error upserting chat in DB");
  }
}

export function updateChatRead(accountId: string, jid: string) {
  try {
    const canonicalJid = resolveCanonicalJid(accountId, jid);
    db.prepare("UPDATE chats SET unread_count = 0 WHERE account_id = ? AND (jid = ? OR jid = ?)").run(
      accountId,
      jid,
      canonicalJid
    );
  } catch (err) {
    logger.error({ err, accountId, jid }, "Error updating chat read status in DB");
  }
}

export function deleteChat(accountId: string, jid: string) {
  try {
    const canonicalJid = resolveCanonicalJid(accountId, jid);
    db.prepare("DELETE FROM chats WHERE account_id = ? AND (jid = ? OR jid = ?)").run(
      accountId,
      jid,
      canonicalJid
    );
  } catch (err) {
    logger.error({ err, accountId, jid }, "Error deleting chat in DB");
  }
}

export function markChatHistoryComplete(accountId: string, jid: string) {
  try {
    const canonical = resolveCanonicalJid(accountId, jid);
    db.prepare(`
      UPDATE chats
      SET history_complete = 1
      WHERE account_id = ? AND (jid = ? OR jid = ?)
    `).run(accountId, jid, canonical);
    logger.info({ accountId, jid: canonical }, "Marked chat history as complete");
  } catch (err) {
    logger.error({ err, accountId, jid }, "Failed to mark chat history complete");
  }
}

export function isChatHistoryComplete(accountId: string, jid: string): boolean {
  try {
    const canonical = resolveCanonicalJid(accountId, jid);
    const row = db.prepare(`
      SELECT history_complete FROM chats
      WHERE account_id = ? AND (jid = ? OR jid = ?)
    `).get(accountId, jid, canonical) as { history_complete?: number } | undefined;
    return Boolean(row?.history_complete);
  } catch {
    return false;
  }
}

export function resetAllChatHistoryComplete(accountId: string) {
  try {
    db.prepare(`
      UPDATE chats
      SET history_complete = 0
      WHERE account_id = ?
    `).run(accountId);
    logger.info({ accountId }, "Reset chat history complete flags for account");
  } catch (err) {
    logger.error({ err, accountId }, "Failed to reset chat history complete flags");
  }
}

// Messages Repository
export function getMessages(
  accountId: string,
  chatJid: string,
  beforeTs?: number,
  limit = 50
): WhatsAppMessage[] {
  try {
    const canonicalJid = resolveCanonicalJid(accountId, chatJid);
    const cleanNum = cleanJidNumber(canonicalJid);
    const isGroup = canonicalJid.endsWith("@g.us");

    // Hide WhatsApp system account messages
    if (!isGroup && (cleanNum === "0" || cleanNum.length < 7 || canonicalJid === "0@s.whatsapp.net")) {
      return [];
    }

    let rows: Array<{
      id: string;
      chat_jid: string;
      from_me: number;
      sender: string;
      text: string | null;
      type: string;
      media_mime: string | null;
      file_size: number | null;
      duration: number | null;
      file_name: string | null;
      thumbnail: string | null;
      media_status: string | null;
      status: string;
      ts: number;
      raw_key: string | null;
      reactions: string | null;
    }>;

    // Server requirement 3: Query by canonical JID only, return each id once, ordered by ts then id
    const baseFilter = `
      account_id = ? AND chat_jid = ?
      AND (
        (text IS NOT NULL AND trim(text) != '')
        OR type IN ('image', 'video', 'audio', 'document', 'sticker', 'system', 'unsupported')
      )
    `;

    if (beforeTs && beforeTs > 0) {
      rows = db
        .prepare(
          `SELECT id, chat_jid, from_me, sender, text, type, media_mime, file_size, duration, file_name, thumbnail, media_status, status, ts, raw_key, reactions
           FROM messages
           WHERE ${baseFilter} AND ts < ?
           ORDER BY ts DESC, id DESC LIMIT ?`
        )
        .all(accountId, canonicalJid, beforeTs, limit) as typeof rows;
    } else {
      rows = db
        .prepare(
          `SELECT id, chat_jid, from_me, sender, text, type, media_mime, file_size, duration, file_name, thumbnail, media_status, status, ts, raw_key, reactions
           FROM messages
           WHERE ${baseFilter}
           ORDER BY ts DESC, id DESC LIMIT ?`
        )
        .all(accountId, canonicalJid, limit) as typeof rows;
    }

    // Return in chronological order (ts ASC, id ASC)
    const reversed = rows.reverse();
    const seenIds = new Set<string>();
    const result: WhatsAppMessage[] = [];

    for (const r of reversed) {
      if (seenIds.has(r.id)) continue;
      seenIds.add(r.id);

      let rawKey: unknown;
      if (r.raw_key) {
        try {
          rawKey = JSON.parse(r.raw_key);
        } catch {}
      }

      let parsedReactions: Array<{ text: string; sender?: string }> | undefined;
      if (r.reactions) {
        try {
          parsedReactions = JSON.parse(r.reactions);
          if (!Array.isArray(parsedReactions)) parsedReactions = undefined;
        } catch {}
      }

      result.push({
        id: r.id,
        chatJid: canonicalJid,
        fromMe: Boolean(r.from_me),
        sender: r.sender,
        text: r.text || "",
        type: (r.type as WhatsAppMessage["type"]) || "text",
        mediaMime: r.media_mime,
        fileSize: r.file_size != null ? Number(r.file_size) : null,
        duration: r.duration != null ? Number(r.duration) : null,
        fileName: r.file_name || null,
        thumbnail: r.thumbnail || null,
        mediaStatus: (r.media_status as "ready" | "unavailable" | null) || null,
        status: (r.status as WhatsAppMessage["status"]) || "sent",
        timestamp: r.ts,
        rawKey,
        reactions: parsedReactions,
      });
    }

    return result;
  } catch (err) {
    logger.error({ err, accountId, chatJid }, "Error getting messages from DB");
    return [];
  }
}

export function upsertMessage(
  accountId: string,
  msg: WhatsAppMessage,
  mediaInfoJson?: string | null
): { isNew: boolean; message: WhatsAppMessage } {
  try {
    const canonicalChatJid = resolveCanonicalJid(accountId, msg.chatJid);
    const keyJson = msg.rawKey ? JSON.stringify(msg.rawKey) : null;
    const reactionsJson = msg.reactions ? JSON.stringify(msg.reactions) : null;

    const existing = db
      .prepare("SELECT id, status, text, reactions FROM messages WHERE account_id = ? AND id = ?")
      .get(accountId, msg.id) as { id?: string; status?: string; text?: string; reactions?: string } | undefined;

    const isNew = !existing;

    db.prepare(
      `INSERT INTO messages (
        account_id, chat_jid, id, from_me, sender, text, type, media_mime, file_size, duration, file_name, thumbnail, media_info, media_status, status, ts, raw_key, reactions
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(account_id, id) DO UPDATE SET
        chat_jid = excluded.chat_jid,
        status = CASE
          WHEN messages.status = 'deleted' OR excluded.status = 'deleted' THEN 'deleted'
          WHEN messages.status = 'read' OR excluded.status = 'read' THEN 'read'
          WHEN messages.status = 'delivered' AND excluded.status = 'sent' THEN 'delivered'
          ELSE excluded.status
        END,
        media_mime = COALESCE(excluded.media_mime, messages.media_mime),
        file_size = COALESCE(excluded.file_size, messages.file_size),
        duration = COALESCE(excluded.duration, messages.duration),
        file_name = COALESCE(excluded.file_name, messages.file_name),
        thumbnail = COALESCE(excluded.thumbnail, messages.thumbnail),
        media_info = COALESCE(excluded.media_info, messages.media_info),
        media_status = COALESCE(excluded.media_status, messages.media_status),
        text = CASE
          WHEN excluded.text IS NOT NULL AND trim(excluded.text) != '' THEN excluded.text
          ELSE messages.text
        END,
        reactions = COALESCE(excluded.reactions, messages.reactions),
        raw_key = COALESCE(excluded.raw_key, messages.raw_key)`
    ).run(
      accountId,
      canonicalChatJid,
      msg.id,
      msg.fromMe ? 1 : 0,
      msg.sender,
      msg.text || "",
      msg.type || "text",
      msg.mediaMime || null,
      msg.fileSize ?? null,
      msg.duration ?? null,
      msg.fileName || null,
      msg.thumbnail || null,
      mediaInfoJson || null,
      msg.mediaStatus || null,
      msg.status || "sent",
      msg.timestamp,
      keyJson,
      reactionsJson
    );

    return { isNew, message: { ...msg, chatJid: canonicalChatJid } };
  } catch (err) {
    logger.error({ err, accountId, msg }, "Error upserting message in DB");
    return { isNew: false, message: msg };
  }
}

export interface RawMessageRecord {
  id: string;
  chat_jid: string;
  from_me: number;
  sender: string;
  text: string | null;
  type: string;
  media_mime: string | null;
  file_size: number | null;
  duration: number | null;
  file_name: string | null;
  thumbnail: string | null;
  media_info: string | null;
  media_status: string | null;
  status: string;
  ts: number;
  raw_key: string | null;
}

export function getMessageById(accountId: string, messageId: string): RawMessageRecord | undefined {
  try {
    return db
      .prepare(
        `SELECT id, chat_jid, from_me, sender, text, type, media_mime, file_size, duration, file_name, thumbnail, media_info, media_status, status, ts, raw_key
         FROM messages
         WHERE account_id = ? AND id = ?`
      )
      .get(accountId, messageId) as RawMessageRecord | undefined;
  } catch (err) {
    logger.error({ err, accountId, messageId }, "Error getting message by id from DB");
    return undefined;
  }
}

export function updateMessageMediaStatus(
  accountId: string,
  messageId: string,
  status: "ready" | "unavailable" | null
): void {
  try {
    db.prepare(
      `UPDATE messages SET media_status = ? WHERE account_id = ? AND id = ?`
    ).run(status, accountId, messageId);
  } catch (err) {
    logger.error({ err, accountId, messageId, status }, "Error updating message media status");
  }
}

export function updateMessageMediaInfo(
  accountId: string,
  messageId: string,
  mediaInfoJson: string
): void {
  try {
    db.prepare(
      `UPDATE messages SET media_info = ? WHERE account_id = ? AND id = ?`
    ).run(mediaInfoJson, accountId, messageId);
  } catch (err) {
    logger.error({ err, accountId, messageId }, "Error updating message media info");
  }
}

export function markMessageDeleted(accountId: string, chatJid: string, messageId: string) {
  try {
    const canonical = resolveCanonicalJid(accountId, chatJid);
    db.prepare(`
      UPDATE messages
      SET status = 'deleted', text = 'This message was deleted'
      WHERE account_id = ? AND (chat_jid = ? OR chat_jid = ?) AND id = ?
    `).run(accountId, chatJid, canonical, messageId);
  } catch (err) {
    logger.error({ err, accountId, chatJid, messageId }, "Failed to mark message as deleted");
  }
}

export function updateMessageText(accountId: string, chatJid: string, messageId: string, newText: string) {
  try {
    const canonical = resolveCanonicalJid(accountId, chatJid);
    db.prepare(`
      UPDATE messages
      SET text = ?
      WHERE account_id = ? AND (chat_jid = ? OR chat_jid = ?) AND id = ?
    `).run(newText, accountId, chatJid, canonical, messageId);

    // If this was the latest message preview, update chats
    const latest = db.prepare(`
      SELECT id FROM messages
      WHERE account_id = ? AND (chat_jid = ? OR chat_jid = ?)
      ORDER BY ts DESC LIMIT 1
    `).get(accountId, chatJid, canonical) as { id: string } | undefined;

    if (latest && latest.id === messageId) {
      db.prepare(`
        UPDATE chats SET last_message_preview = ?
        WHERE account_id = ? AND (jid = ? OR jid = ?)
      `).run(newText, accountId, chatJid, canonical);
    }
  } catch (err) {
    logger.error({ err, accountId, chatJid, messageId }, "Failed to update message text");
  }
}

export function addMessageReaction(
  accountId: string,
  chatJid: string,
  messageId: string,
  emoji: string,
  sender: string
): Array<{ text: string; sender?: string }> {
  try {
    const canonical = resolveCanonicalJid(accountId, chatJid);
    const row = db.prepare(`
      SELECT reactions FROM messages
      WHERE account_id = ? AND (chat_jid = ? OR chat_jid = ?) AND id = ?
    `).get(accountId, chatJid, canonical, messageId) as { reactions?: string | null } | undefined;

    let reactions: Array<{ text: string; sender?: string }> = [];
    if (row?.reactions) {
      try {
        reactions = JSON.parse(row.reactions);
        if (!Array.isArray(reactions)) reactions = [];
      } catch {}
    }

    // Remove previous reaction by same sender
    reactions = reactions.filter((r) => r.sender !== sender);
    if (emoji && emoji.trim()) {
      reactions.push({ text: emoji.trim(), sender });
    }

    const json = reactions.length > 0 ? JSON.stringify(reactions) : null;
    db.prepare(`
      UPDATE messages
      SET reactions = ?
      WHERE account_id = ? AND (chat_jid = ? OR chat_jid = ?) AND id = ?
    `).run(json, accountId, chatJid, canonical, messageId);

    return reactions;
  } catch (err) {
    logger.error({ err, accountId, chatJid, messageId }, "Failed to add message reaction");
    return [];
  }
}

export function updateMessageStatus(
  accountId: string,
  chatJid: string,
  msgId: string,
  status: WhatsAppMessage["status"]
) {
  try {
    const canonicalChatJid = resolveCanonicalJid(accountId, chatJid);
    db.prepare(
      `UPDATE messages SET status = ?
       WHERE account_id = ? AND (chat_jid = ? OR chat_jid = ?) AND id = ?`
    ).run(status, accountId, chatJid, canonicalChatJid, msgId);
  } catch (err) {
    logger.error({ err, accountId, msgId, status }, "Error updating message status in DB");
  }
}

// Contacts Repository
export function getContacts(accountId: string): WhatsAppContact[] {
  try {
    const rows = db
      .prepare("SELECT * FROM contacts WHERE account_id = ? ORDER BY name COLLATE NOCASE ASC")
      .all(accountId) as Array<{
      account_id: string;
      jid: string;
      name: string | null;
      phone: string | null;
      name_priority?: number | null;
    }>;

    const result: WhatsAppContact[] = [];
    const seenJids = new Set<string>();

    for (const r of rows) {
      if (r.jid === "status@broadcast" || r.jid.endsWith("@broadcast") || r.jid.endsWith("@newsletter")) {
        continue;
      }

      // Hide groups in Contacts tab (Contacts is for real people)
      if (r.jid.endsWith("@g.us")) {
        continue;
      }

      let canonicalJid = r.jid;
      if (r.jid.endsWith("@lid")) {
        canonicalJid = resolveCanonicalJid(accountId, r.jid);
        if (canonicalJid !== r.jid) {
          mergeLidChatIntoCanonical(accountId, r.jid, canonicalJid);
        }
      }

      if (seenJids.has(canonicalJid)) {
        continue;
      }

      const isCanonicalLid = canonicalJid.endsWith("@lid");
      // Hide raw unmapped LIDs
      if (isCanonicalLid) {
        continue;
      }

      // Hide WhatsApp system accounts ("0@s.whatsapp.net" or < 7 digits)
      const cleanNum = cleanJidNumber(canonicalJid);
      if (cleanNum === "0" || cleanNum.length < 7 || canonicalJid === "0@s.whatsapp.net") {
        continue;
      }

      // Hide unnamed numbers (must have a saved real name: name, notify, verifiedName)
      if (!r.name || !isRealName(r.name)) {
        continue;
      }

      const phone = r.phone && !r.phone.includes("@lid") ? r.phone : `+${cleanNum}`;
      const hasChat = hasRealMessages(accountId, canonicalJid);

      seenJids.add(canonicalJid);
      result.push({
        jid: canonicalJid,
        name: r.name,
        phoneNumber: phone,
        isGroup: false,
        hasChat,
        namePriority: r.name_priority ?? 0,
      });
    }

    // Sort alphabetically by name (case-insensitive)
    result.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
    return result;
  } catch (err) {
    logger.error({ err, accountId }, "Error getting contacts from DB");
    return [];
  }
}

export function getContact(accountId: string, jid: string): { name: string | null; phone: string | null; namePriority?: number } | null {
  try {
    const canonical = resolveCanonicalJid(accountId, jid);
    const row = db.prepare(`
      SELECT name, phone, name_priority FROM contacts
      WHERE account_id = ? AND (jid = ? OR jid = ?)
    `).get(accountId, canonical, jid) as { name: string | null; phone: string | null; name_priority?: number } | undefined;
    if (!row) return null;
    return {
      name: (row.name && isRealName(row.name)) ? row.name : null,
      phone: row.phone,
      namePriority: row.name_priority ?? 0,
    };
  } catch {
    return null;
  }
}

export function upsertContacts(accountId: string, contacts: WhatsAppContact[]) {
  try {
    const insert = db.prepare(
      `INSERT INTO contacts (account_id, jid, name, phone, name_priority)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(account_id, jid) DO UPDATE SET
         name = CASE
           WHEN excluded.name IS NOT NULL AND excluded.name != '' AND (excluded.name_priority >= contacts.name_priority OR contacts.name IS NULL OR contacts.name = '')
             THEN excluded.name
           ELSE contacts.name
         END,
         name_priority = CASE
           WHEN excluded.name IS NOT NULL AND excluded.name != '' AND (excluded.name_priority >= contacts.name_priority OR contacts.name IS NULL OR contacts.name = '')
             THEN excluded.name_priority
           ELSE contacts.name_priority
         END,
         phone = CASE
           WHEN excluded.phone IS NOT NULL AND excluded.phone != '' THEN excluded.phone
           ELSE contacts.phone
         END`
    );

    const updateChat = db.prepare(`
      UPDATE chats
      SET name = ?, name_priority = ?
      WHERE account_id = ? AND (jid = ? OR jid = ?)
        AND (? >= name_priority OR name IS NULL OR name = '')
    `);

    const trans = db.transaction((list: WhatsAppContact[]) => {
      for (const c of list) {
        const canonical = resolveCanonicalJid(accountId, c.jid);
        const cleanNum = cleanJidNumber(canonical);
        const isGroup = canonical.endsWith("@g.us");
        const isLid = canonical.endsWith("@lid");

        // Never store LID digits as phone number
        const phone = isGroup ? "Group" : isLid ? null : `+${cleanNum}`;
        const realName = cleanNameString(c.name);
        const priority = c.namePriority ?? (realName ? NamePriority.CONTACT_NAME : NamePriority.UNKNOWN);

        insert.run(accountId, canonical, realName, phone, priority);

        if (realName && priority >= NamePriority.PUSH_NAME) {
          updateChat.run(realName, priority, accountId, c.jid, canonical, priority);
        }
      }
    });

    trans(contacts);
  } catch (err) {
    logger.error({ err, accountId }, "Error upserting contacts in DB");
  }
}

export function runStartupDatabaseCleanup(accountId?: string) {
  try {
    logger.info({ accountId }, "Starting database cleanup for technical messages and LID duplicates");
    db.transaction(() => {
      // 0. Deduplicate any existing duplicate (account_id, id) rows, keeping highest status and real text
      if (accountId) {
        db.prepare(`
          DELETE FROM messages
          WHERE account_id = ? AND rowid NOT IN (
            SELECT rowid FROM (
              SELECT rowid,
                ROW_NUMBER() OVER (
                  PARTITION BY account_id, id
                  ORDER BY
                    CASE status
                      WHEN 'deleted' THEN 5
                      WHEN 'read' THEN 4
                      WHEN 'delivered' THEN 3
                      WHEN 'sent' THEN 2
                      ELSE 1
                    END DESC,
                    CASE WHEN text IS NOT NULL AND trim(text) != '' THEN 1 ELSE 0 END DESC,
                    ts DESC
                ) as rn
              FROM messages
              WHERE account_id = ?
            ) WHERE rn = 1
          )
        `).run(accountId, accountId);
      } else {
        db.prepare(`
          DELETE FROM messages
          WHERE rowid NOT IN (
            SELECT rowid FROM (
              SELECT rowid,
                ROW_NUMBER() OVER (
                  PARTITION BY account_id, id
                  ORDER BY
                    CASE status
                      WHEN 'deleted' THEN 5
                      WHEN 'read' THEN 4
                      WHEN 'delivered' THEN 3
                      WHEN 'sent' THEN 2
                      ELSE 1
                    END DESC,
                    CASE WHEN text IS NOT NULL AND trim(text) != '' THEN 1 ELSE 0 END DESC,
                    ts DESC
                ) as rn
              FROM messages
            ) WHERE rn = 1
          )
        `).run();
      }

      // 1. Delete blank / empty / technical messages
      if (accountId) {
        db.prepare(`
          DELETE FROM messages
          WHERE account_id = ?
            AND (text IS NULL OR trim(text) = '')
            AND type NOT IN ('image', 'video', 'audio', 'document', 'sticker')
        `).run(accountId);

        db.prepare(`
          DELETE FROM messages
          WHERE account_id = ?
            AND type = 'system'
            AND text NOT LIKE '%Missed%call%'
            AND text NOT LIKE '%Conversation started%'
        `).run(accountId);
      } else {
        db.prepare(`
          DELETE FROM messages
          WHERE (text IS NULL OR trim(text) = '')
            AND type NOT IN ('image', 'video', 'audio', 'document', 'sticker')
        `).run();

        db.prepare(`
          DELETE FROM messages
          WHERE type = 'system'
            AND text NOT LIKE '%Missed%call%'
            AND text NOT LIKE '%Conversation started%'
        `).run();
      }

      // 2. Re-merge all LID duplicates from lid_map
      const lidRows = (accountId
        ? db.prepare("SELECT account_id, lid, pn FROM lid_map WHERE account_id = ?").all(accountId)
        : db.prepare("SELECT account_id, lid, pn FROM lid_map").all()) as Array<{ account_id: string; lid: string; pn: string }>;

      for (const row of lidRows) {
        if (row.lid && row.pn) {
          mergeLidChatIntoCanonical(row.account_id, row.lid, row.pn);
        }
      }

      // 3. For any remaining @lid chats, check if lid_map has mapping
      const remainingLidChats = (accountId
        ? db.prepare("SELECT account_id, jid FROM chats WHERE account_id = ? AND jid LIKE '%@lid'").all(accountId)
        : db.prepare("SELECT account_id, jid FROM chats WHERE jid LIKE '%@lid'").all()) as Array<{ account_id: string; jid: string }>;

      for (const c of remainingLidChats) {
        const canonical = resolveCanonicalJid(c.account_id, c.jid);
        if (canonical !== c.jid) {
          mergeLidChatIntoCanonical(c.account_id, c.jid, canonical);
        }
      }

      // 4. Remove broadcast, newsletter or system accounts from chats table if any leaked in
      db.prepare(`
        DELETE FROM chats
        WHERE jid = 'status@broadcast'
           OR jid LIKE '%@broadcast'
           OR jid LIKE '%@newsletter'
           OR jid = '0@s.whatsapp.net'
      `).run();
    })();
    logger.info("Database cleanup completed successfully");
  } catch (err) {
    logger.error({ err }, "Error running database cleanup");
  }
}

// Purge all data safely
export function purgeAllData() {
  try {
    const trans = db.transaction(() => {
      db.prepare("DELETE FROM messages").run();
      db.prepare("DELETE FROM chats").run();
      db.prepare("DELETE FROM contacts").run();
      db.prepare("DELETE FROM lid_map").run();
      db.prepare("DELETE FROM accounts").run();
    });
    trans();
    logger.info("Purged all WhatsApp data from SQLite");
  } catch (err) {
    logger.error({ err }, "Error purging all data from DB");
  }
}
