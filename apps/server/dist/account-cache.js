import { query } from "./pg.js";
const PENDING_MAX = 2000;
const PENDING_TTL_MS = 10 * 60 * 1000;
const RESPONSE_CACHE_TTL_MS = 2000;
// Per-account set of JIDs (and mapped counterparts) that have an existing chat
const knownChatJids = new Map();
const chatJidsLoaded = new Set();
// Per-account in-memory buffer for contacts that arrive before their chat
const pendingContacts = new Map();
// Per-account 2-second response cache for GET /chats and GET /contacts
const chatsResponseCache = new Map();
const contactsResponseCache = new Map();
export function getCachedChatsResponse(accountId) {
    const entry = chatsResponseCache.get(accountId);
    if (entry && entry.expiresAt > Date.now()) {
        return entry.data;
    }
    if (entry)
        chatsResponseCache.delete(accountId);
    return null;
}
export function setCachedChatsResponse(accountId, data) {
    chatsResponseCache.set(accountId, { data, expiresAt: Date.now() + RESPONSE_CACHE_TTL_MS });
}
export function getCachedContactsResponse(accountId) {
    const entry = contactsResponseCache.get(accountId);
    if (entry && entry.expiresAt > Date.now()) {
        return entry.data;
    }
    if (entry)
        contactsResponseCache.delete(accountId);
    return null;
}
export function setCachedContactsResponse(accountId, data) {
    contactsResponseCache.set(accountId, { data, expiresAt: Date.now() + RESPONSE_CACHE_TTL_MS });
}
export function invalidateAccountResponseCache(accountId) {
    chatsResponseCache.delete(accountId);
    contactsResponseCache.delete(accountId);
}
export function clearAllAccountCaches(accountId) {
    if (accountId) {
        knownChatJids.delete(accountId);
        chatJidsLoaded.delete(accountId);
        pendingContacts.delete(accountId);
        invalidateAccountResponseCache(accountId);
    }
    else {
        knownChatJids.clear();
        chatJidsLoaded.clear();
        pendingContacts.clear();
        chatsResponseCache.clear();
        contactsResponseCache.clear();
    }
}
export async function ensureKnownChatJids(accountId, client) {
    if (chatJidsLoaded.has(accountId)) {
        return knownChatJids.get(accountId);
    }
    const run = async (text, params) => client ? client.query(text, params) : query(text, params);
    const [chatsRes, lidRes] = await Promise.all([
        run("SELECT jid FROM chats WHERE account_id = $1", [accountId]),
        run("SELECT lid, pn FROM lid_map WHERE account_id = $1", [accountId]),
    ]);
    const set = new Set();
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
export function registerKnownChatJid(accountId, jid, mappedJid) {
    let set = knownChatJids.get(accountId);
    if (!set) {
        set = new Set();
        knownChatJids.set(accountId, set);
    }
    set.add(jid);
    if (mappedJid)
        set.add(mappedJid);
}
export function unregisterKnownChatJid(accountId, jid, mappedJid) {
    const set = knownChatJids.get(accountId);
    if (!set)
        return;
    set.delete(jid);
    if (mappedJid)
        set.delete(mappedJid);
}
export function bufferPendingContact(accountId, jid, contact) {
    let buf = pendingContacts.get(accountId);
    if (!buf) {
        buf = new Map();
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
            if (!oldestKey)
                break;
            buf.delete(oldestKey);
        }
    }
    const existing = buf.get(jid);
    if (existing) {
        buf.delete(jid); // refresh insertion order (LRU/FIFO)
    }
    const bestContact = existing && (existing.contact.namePriority ?? 0) > (contact.namePriority ?? 0) && existing.contact.name
        ? existing.contact
        : contact;
    buf.set(jid, { contact: bestContact, ts: now });
}
export function popPendingContact(accountId, jid, altJid) {
    const buf = pendingContacts.get(accountId);
    if (!buf)
        return null;
    const now = Date.now();
    const candidates = [jid, ...(altJid && altJid !== jid ? [altJid] : [])];
    let best = null;
    for (const key of candidates) {
        const entry = buf.get(key);
        if (!entry)
            continue;
        buf.delete(key);
        if (now - entry.ts > PENDING_TTL_MS)
            continue;
        if (!best || (entry.contact.namePriority ?? 0) > (best.namePriority ?? 0)) {
            best = entry.contact;
        }
    }
    return best;
}
