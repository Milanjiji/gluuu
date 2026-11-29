import type { PoolClient } from "pg";
import { query } from "../../pg.js";
import type { WhatsAppChat, WhatsAppContact } from "./types.js";

const PENDING_MAX = 2000;
const PENDING_TTL_MS = 10 * 60 * 1000;
const RESPONSE_CACHE_TTL_MS = 2000;

interface PendingEntry {
  contact: WhatsAppContact;
  ts: number;
}

// Per-account set of JIDs (and mapped counterparts) that have an existing chat
const knownChatJids = new Map<string, Set<string>>();
const chatJidsLoaded = new Set<string>();

// Per-account in-memory buffer for contacts that arrive before their chat
const pendingContacts = new Map<string, Map<string, PendingEntry>>();

// Per-account 2-second response cache for GET /chats and GET /contacts
const chatsResponseCache = new Map<string, { data: WhatsAppChat[]; expiresAt: number }>();
const contactsResponseCache = new Map<string, { data: WhatsAppContact[]; expiresAt: number }>();

export function getCachedChatsResponse(accountId: string): WhatsAppChat[] | null {
  const entry = chatsResponseCache.get(accountId);
  if (entry && entry.expiresAt > Date.now()) {
    return entry.data;
  }
  if (entry) chatsResponseCache.delete(accountId);
  return null;
}

export function setCachedChatsResponse(accountId: string, data: WhatsAppChat[]): void {
  chatsResponseCache.set(accountId, { data, expiresAt: Date.now() + RESPONSE_CACHE_TTL_MS });
}

export function getCachedContactsResponse(accountId: string): WhatsAppContact[] | null {
  const entry = contactsResponseCache.get(accountId);
  if (entry && entry.expiresAt > Date.now()) {
    return entry.data;
  }
  if (entry) contactsResponseCache.delete(accountId);
  return null;
}

export function setCachedContactsResponse(accountId: string, data: WhatsAppContact[]): void {
  contactsResponseCache.set(accountId, { data, expiresAt: Date.now() + RESPONSE_CACHE_TTL_MS });
}

export function invalidateAccountResponseCache(accountId: string): void {
  chatsResponseCache.delete(accountId);
  contactsResponseCache.delete(accountId);
}

export function clearAllAccountCaches(accountId?: string): void {
  if (accountId) {
    knownChatJids.delete(accountId);
    chatJidsLoaded.delete(accountId);
    pendingContacts.delete(accountId);
    invalidateAccountResponseCache(accountId);
  } else {
    knownChatJids.clear();
    chatJidsLoaded.clear();
    pendingContacts.clear();
    chatsResponseCache.clear();
    contactsResponseCache.clear();
  }
}

export async function ensureKnownChatJids(accountId: string, client?: PoolClient): Promise<Set<string>> {
  if (chatJidsLoaded.has(accountId)) {
    return knownChatJids.get(accountId)!;
  }

  const run = async <T extends import("pg").QueryResultRow>(text: string, params: unknown[]) =>
    client ? client.query<T>(text, params) : query<T>(text, params);

  const [chatsRes, lidRes] = await Promise.all([
    run<{ jid: string }>("SELECT jid FROM chats WHERE account_id = $1", [accountId]),
    run<{ lid: string; pn: string }>("SELECT lid, pn FROM lid_map WHERE account_id = $1", [accountId]),
  ]);

  const set = new Set<string>();
  for (const r of chatsRes.rows) {
    set.add(r.jid);
  }
  for (const lm of lidRes.rows) {
    if (set.has(lm.lid) || set.has(lm.pn)) {
      set.add(lm.lid);
      set.add(lm.pn);
    }
  }

  knownChatJids.set(accountId, set);
  chatJidsLoaded.add(accountId);
  return set;
}

export function registerKnownChatJid(accountId: string, jid: string, mappedJid?: string): void {
  let set = knownChatJids.get(accountId);
  if (!set) {
    set = new Set<string>();
    knownChatJids.set(accountId, set);
  }
  set.add(jid);
  if (mappedJid) set.add(mappedJid);
}

export function unregisterKnownChatJid(accountId: string, jid: string, mappedJid?: string): void {
  const set = knownChatJids.get(accountId);
  if (!set) return;
  set.delete(jid);
  if (mappedJid) set.delete(mappedJid);
}

export function bufferPendingContact(accountId: string, jid: string, contact: WhatsAppContact): void {
  let buf = pendingContacts.get(accountId);
  if (!buf) {
    buf = new Map<string, PendingEntry>();
    pendingContacts.set(accountId, buf);
  }

  const now = Date.now();
  // Prune expired entries opportunistically if near capacity
  if (buf.size >= PENDING_MAX) {
    for (const [k, v] of buf.entries()) {
      if (now - v.ts > PENDING_TTL_MS) {
        buf.delete(k);
      }
    }
    // Drop oldest if still at/above max
    while (buf.size >= PENDING_MAX) {
      const oldestKey = buf.keys().next().value;
      if (!oldestKey) break;
      buf.delete(oldestKey);
    }
  }

  const existing = buf.get(jid);
  if (existing) {
    buf.delete(jid); // refresh insertion order (LRU/FIFO)
  }
  const bestContact =
    existing && (existing.contact.namePriority ?? 0) > (contact.namePriority ?? 0) && existing.contact.name
      ? existing.contact
      : contact;
  buf.set(jid, { contact: bestContact, ts: now });
}

export function popPendingContact(accountId: string, jid: string, altJid?: string): WhatsAppContact | null {
  const buf = pendingContacts.get(accountId);
  if (!buf) return null;

  const now = Date.now();
  const candidates = [jid, ...(altJid && altJid !== jid ? [altJid] : [])];
  let best: WhatsAppContact | null = null;

  for (const key of candidates) {
    const entry = buf.get(key);
    if (!entry) continue;
    buf.delete(key);
    if (now - entry.ts > PENDING_TTL_MS) continue;
    if (!best || (entry.contact.namePriority ?? 0) > (best.namePriority ?? 0)) {
      best = entry.contact;
    }
  }

  return best;
}
