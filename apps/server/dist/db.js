import { NamePriority, } from "./types.js";
import { logger } from "./logger.js";
import { query, withTransaction } from "./pg.js";
import { deleteAuthState } from "./auth-store.js";
import { bufferPendingContact, clearAllAccountCaches, ensureKnownChatJids, getCachedChatsResponse, getCachedContactsResponse, invalidateAccountResponseCache, popPendingContact, registerKnownChatJid, setCachedChatsResponse, setCachedContactsResponse, unregisterKnownChatJid, } from "./account-cache.js";
export function isRealName(name) {
    if (!name)
        return false;
    const trimmed = name.trim();
    if (!trimmed)
        return false;
    if (trimmed.includes("@lid") || trimmed.includes("@s.whatsapp.net"))
        return false;
    if (trimmed === "Unknown contact" || trimmed === "Group Chat")
        return false;
    if (/^\+?\d{7,}$/.test(trimmed))
        return false;
    return true;
}
export function cleanNameString(name) {
    if (!name)
        return null;
    const trimmed = name.trim();
    if (!isRealName(trimmed))
        return null;
    return trimmed;
}
export function mapAccountStatusToUI(status) {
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
export async function resetAccountStatusesOnStartup() {
    try {
        await query(`
      UPDATE accounts
      SET status = 'idle', qr = NULL
      WHERE status != 'unlinked'
    `);
        logger.info("Reset all active account statuses in DB to idle on startup");
    }
    catch (err) {
        logger.error({ err }, "Error resetting account statuses on startup");
    }
}
export function cleanJidNumber(jid) {
    if (!jid)
        return "";
    const part = jid.split("@")[0] || "";
    return part.split(":")[0] || "";
}
// Canonical JID resolver using lid_map
export async function resolveCanonicalJid(accountId, jid) {
    if (!jid ||
        jid.endsWith("@g.us") ||
        jid === "status@broadcast" ||
        jid.endsWith("@broadcast") ||
        jid.endsWith("@newsletter")) {
        return jid;
    }
    try {
        if (jid.endsWith("@lid")) {
            const res = await query("SELECT pn FROM lid_map WHERE account_id = $1 AND lid = $2 LIMIT 1", [accountId, jid]);
            if (res.rows[0]?.pn) {
                const pn = res.rows[0].pn;
                return pn.endsWith("@s.whatsapp.net") ? pn : `${cleanJidNumber(pn)}@s.whatsapp.net`;
            }
            const num = cleanJidNumber(jid);
            const resNum = await query("SELECT pn FROM lid_map WHERE account_id = $1 AND lid LIKE $2 LIMIT 1", [accountId, `${num}%`]);
            if (resNum.rows[0]?.pn) {
                const pn = resNum.rows[0].pn;
                return pn.endsWith("@s.whatsapp.net") ? pn : `${cleanJidNumber(pn)}@s.whatsapp.net`;
            }
        }
    }
    catch (err) {
        logger.error({ err, accountId, jid }, "Error resolving canonical JID");
    }
    return jid;
}
async function mergeLidChatInternal(client, accountId, cleanLidJid, cleanPnJid) {
    // 1. Move messages: deduplicate first
    await client.query(`DELETE FROM messages
     WHERE account_id = $1 AND chat_jid = $2 AND id IN (
       SELECT id FROM messages WHERE account_id = $1 AND chat_jid = $3
     )`, [accountId, cleanLidJid, cleanPnJid]);
    await client.query(`UPDATE messages
     SET chat_jid = $1
     WHERE account_id = $2 AND chat_jid = $3`, [cleanPnJid, accountId, cleanLidJid]);
    const lidChatRes = await client.query("SELECT name, last_message_preview, last_message_ts, unread_count, last_message_key, pinned, name_priority FROM chats WHERE account_id = $1 AND jid = $2", [accountId, cleanLidJid]);
    const pnChatRes = await client.query("SELECT name, last_message_preview, last_message_ts, unread_count, last_message_key, pinned, name_priority FROM chats WHERE account_id = $1 AND jid = $2", [accountId, cleanPnJid]);
    const lidChat = lidChatRes.rows[0];
    const pnChat = pnChatRes.rows[0];
    if (lidChat) {
        if (pnChat) {
            const tsLid = lidChat.last_message_ts != null ? Number(lidChat.last_message_ts) : 0;
            const tsPn = pnChat.last_message_ts != null ? Number(pnChat.last_message_ts) : 0;
            const newerTs = Math.max(tsLid, tsPn) ||
                (lidChat.last_message_ts != null
                    ? Number(lidChat.last_message_ts)
                    : pnChat.last_message_ts != null
                        ? Number(pnChat.last_message_ts)
                        : null);
            const preview = tsLid > tsPn
                ? lidChat.last_message_preview || pnChat.last_message_preview
                : pnChat.last_message_preview || lidChat.last_message_preview;
            const lastKey = tsLid > tsPn
                ? lidChat.last_message_key || pnChat.last_message_key
                : pnChat.last_message_key || lidChat.last_message_key;
            const unread = Math.max(pnChat.unread_count || 0, lidChat.unread_count || 0);
            const pinned = Math.max(Number(pnChat.pinned || 0), Number(lidChat.pinned || 0));
            let name = null;
            let priority = 0;
            if (pnChat.name && isRealName(pnChat.name) && (pnChat.name_priority ?? 0) >= (lidChat.name_priority ?? 0)) {
                name = pnChat.name;
                priority = pnChat.name_priority ?? NamePriority.CHAT_NAME;
            }
            else if (lidChat.name && isRealName(lidChat.name)) {
                name = lidChat.name;
                priority = lidChat.name_priority ?? NamePriority.CHAT_NAME;
            }
            else if (pnChat.name && isRealName(pnChat.name)) {
                name = pnChat.name;
                priority = pnChat.name_priority ?? NamePriority.CHAT_NAME;
            }
            await client.query(`UPDATE chats
         SET name = COALESCE($1, chats.name),
             name_priority = GREATEST(chats.name_priority, $2),
             last_message_preview = $3,
             last_message_ts = $4,
             unread_count = $5,
             last_message_key = $6,
             pinned = $7
         WHERE account_id = $8 AND jid = $9`, [name, priority, preview, newerTs, unread, lastKey, pinned, accountId, cleanPnJid]);
            await client.query("DELETE FROM chats WHERE account_id = $1 AND jid = $2", [accountId, cleanLidJid]);
        }
        else {
            const name = lidChat.name && isRealName(lidChat.name) ? lidChat.name : null;
            const priority = name ? lidChat.name_priority || NamePriority.CHAT_NAME : 0;
            await client.query(`UPDATE chats
         SET jid = $1, name = $2, name_priority = $3
         WHERE account_id = $4 AND jid = $5`, [cleanPnJid, name, priority, accountId, cleanLidJid]);
        }
    }
    const lidContactRes = await client.query("SELECT name, phone, name_priority FROM contacts WHERE account_id = $1 AND jid = $2", [accountId, cleanLidJid]);
    const pnContactRes = await client.query("SELECT name, phone, name_priority FROM contacts WHERE account_id = $1 AND jid = $2", [accountId, cleanPnJid]);
    const lidContact = lidContactRes.rows[0];
    const pnContact = pnContactRes.rows[0];
    const cleanNum = cleanJidNumber(cleanPnJid);
    if (lidContact) {
        let bestName = null;
        let priority = 0;
        if (pnContact?.name &&
            isRealName(pnContact.name) &&
            (pnContact.name_priority ?? 0) >= (lidContact.name_priority ?? 0)) {
            bestName = pnContact.name;
            priority = pnContact.name_priority ?? NamePriority.CONTACT_NAME;
        }
        else if (lidContact.name && isRealName(lidContact.name)) {
            bestName = lidContact.name;
            priority = lidContact.name_priority ?? NamePriority.CONTACT_NAME;
        }
        else if (pnContact?.name && isRealName(pnContact.name)) {
            bestName = pnContact.name;
            priority = pnContact.name_priority ?? NamePriority.CONTACT_NAME;
        }
        if (pnContact) {
            await client.query("UPDATE contacts SET name = COALESCE($1, name), name_priority = GREATEST(name_priority, $2), phone = $3 WHERE account_id = $4 AND jid = $5", [bestName, priority, `+${cleanNum}`, accountId, cleanPnJid]);
            await client.query("DELETE FROM contacts WHERE account_id = $1 AND jid = $2", [accountId, cleanLidJid]);
        }
        else {
            await client.query("UPDATE contacts SET jid = $1, name = $2, name_priority = $3, phone = $4 WHERE account_id = $5 AND jid = $6", [cleanPnJid, bestName, priority, `+${cleanNum}`, accountId, cleanLidJid]);
        }
    }
}
export async function mergeLidChatIntoCanonical(accountId, lid, pn) {
    try {
        const cleanLidJid = lid.endsWith("@lid") ? lid : `${cleanJidNumber(lid)}@lid`;
        const cleanPnJid = pn.endsWith("@s.whatsapp.net") ? pn : `${cleanJidNumber(pn)}@s.whatsapp.net`;
        if (cleanLidJid === cleanPnJid)
            return;
        await withTransaction(async (client) => {
            await mergeLidChatInternal(client, accountId, cleanLidJid, cleanPnJid);
        });
    }
    catch (err) {
        logger.error({ err, accountId, lid, pn }, "Failed to merge LID chat into canonical");
    }
}
export async function setLidPnMapping(accountId, lid, pn) {
    await batchSetLidPnMappings(accountId, [{ lid, pn }]);
}
export async function batchSetLidPnMappings(accountId, mappings, existingClient, extraChatJids) {
    if (mappings.length === 0)
        return 0;
    let queryCount = 0;
    try {
        const knownChats = await ensureKnownChatJids(accountId, existingClient);
        const dedup = new Map();
        for (const m of mappings) {
            if (!m.lid || !m.pn)
                continue;
            const cleanLid = m.lid.endsWith("@lid") ? m.lid : `${cleanJidNumber(m.lid)}@lid`;
            const cleanPn = m.pn.endsWith("@s.whatsapp.net") ? m.pn : `${cleanJidNumber(m.pn)}@s.whatsapp.net`;
            if (cleanLid === cleanPn)
                continue;
            // Only store LID/PN mapping if either side belongs to an existing or incoming chat
            const hasChat = knownChats.has(cleanLid) ||
                knownChats.has(cleanPn) ||
                Boolean(extraChatJids?.has(cleanLid)) ||
                Boolean(extraChatJids?.has(cleanPn));
            if (!hasChat)
                continue;
            dedup.set(cleanLid, cleanPn);
            registerKnownChatJid(accountId, cleanLid, cleanPn);
        }
        if (dedup.size === 0)
            return 0;
        const entries = Array.from(dedup.entries());
        const run = async (client) => {
            const CHUNK = 500;
            for (let i = 0; i < entries.length; i += CHUNK) {
                const slice = entries.slice(i, i + CHUNK);
                const lids = slice.map(([l]) => l);
                const pns = slice.map(([, p]) => p);
                await client.query(`INSERT INTO lid_map (account_id, lid, pn)
           SELECT $1, l, p
           FROM unnest($2::text[], $3::text[]) AS x(l, p)
           ON CONFLICT(account_id, lid) DO UPDATE SET pn = EXCLUDED.pn`, [accountId, lids, pns]);
                queryCount++;
                // Only merge LIDs that actually have existing rows in chats/messages/contacts
                const existingRes = await client.query(`SELECT DISTINCT jid AS lid FROM chats WHERE account_id = $1 AND jid = ANY($2::text[])
           UNION
           SELECT DISTINCT chat_jid AS lid FROM messages WHERE account_id = $1 AND chat_jid = ANY($2::text[])
           UNION
           SELECT DISTINCT jid AS lid FROM contacts WHERE account_id = $1 AND jid = ANY($2::text[])`, [accountId, lids]);
                queryCount++;
                for (const row of existingRes.rows) {
                    const pn = dedup.get(row.lid);
                    if (pn) {
                        await mergeLidChatInternal(client, accountId, row.lid, pn);
                        queryCount += 8;
                    }
                }
                await client.query(`UPDATE chats ch
           SET name = ct.name,
               name_priority = GREATEST(ch.name_priority, ct.name_priority)
           FROM contacts ct, unnest($2::text[], $3::text[]) AS m(lid, pn)
           WHERE ch.account_id = $1
             AND ct.account_id = $1
             AND ct.jid = m.pn
             AND (ch.jid = m.lid OR ch.jid = m.pn)
             AND ct.name IS NOT NULL AND ct.name != ''
             AND (ct.name_priority >= ch.name_priority OR ch.name IS NULL OR ch.name = '')`, [accountId, lids, pns]);
                queryCount++;
            }
        };
        if (existingClient) {
            await run(existingClient);
        }
        else {
            await withTransaction(run);
        }
        invalidateAccountResponseCache(accountId);
    }
    catch (err) {
        logger.error({ err, accountId }, "Failed to batch save LID/PN mappings");
    }
    return queryCount;
}
export async function getAccountLookupSnapshot(accountId, existingClient) {
    const runQuery = (text, params) => existingClient ? existingClient.query(text, params) : query(text, params);
    const [lidRes, contactRes] = await Promise.all([
        runQuery("SELECT lid, pn FROM lid_map WHERE account_id = $1", [accountId]),
        runQuery("SELECT jid, name, name_priority FROM contacts WHERE account_id = $1", [accountId]),
    ]);
    const lidToPn = new Map();
    for (const row of lidRes.rows) {
        lidToPn.set(row.lid, row.pn.endsWith("@s.whatsapp.net") ? row.pn : `${cleanJidNumber(row.pn)}@s.whatsapp.net`);
    }
    const contactMap = new Map();
    for (const row of contactRes.rows) {
        contactMap.set(row.jid, {
            name: row.name && isRealName(row.name) ? row.name : null,
            namePriority: row.name_priority ?? 0,
        });
    }
    return { lidToPn, contactMap };
}
// Accounts Repository
export async function getAccounts() {
    try {
        const res = await query(`SELECT a.*,
        (SELECT COUNT(*) FROM chats c WHERE c.account_id = a.id) AS chats_count,
        (SELECT COUNT(*) FROM messages m WHERE m.account_id = a.id) AS messages_count
       FROM accounts a
       ORDER BY a.created_at ASC`);
        return res.rows.map((r) => {
            const status = (r.status || "idle");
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
                createdAt: Number(r.created_at),
                updatedAt: Number(r.updated_at),
                chatsCount: Number(r.chats_count || 0),
                messagesCount: Number(r.messages_count || 0),
            };
        });
    }
    catch (err) {
        logger.error({ err }, "Error getting accounts from DB");
        return [];
    }
}
export async function getAccount(id) {
    try {
        const res = await query(`SELECT a.*,
        (SELECT COUNT(*) FROM chats c WHERE c.account_id = a.id) AS chats_count,
        (SELECT COUNT(*) FROM messages m WHERE m.account_id = a.id) AS messages_count
       FROM accounts a
       WHERE a.id = $1`, [id]);
        const r = res.rows[0];
        if (!r)
            return null;
        const status = (r.status || "idle");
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
            createdAt: Number(r.created_at),
            updatedAt: Number(r.updated_at),
            chatsCount: Number(r.chats_count || 0),
            messagesCount: Number(r.messages_count || 0),
        };
    }
    catch (err) {
        logger.error({ err, id }, "Error getting account from DB");
        return null;
    }
}
export async function upsertAccount(account) {
    try {
        const existingRes = await query("SELECT * FROM accounts WHERE id = $1", [account.id]);
        const existing = existingRes.rows[0];
        const now = Date.now();
        const name = account.name ?? existing?.name ?? "WhatsApp";
        const status = account.status ?? existing?.status ?? "idle";
        const phoneNumber = account.phoneNumber !== undefined ? account.phoneNumber : (existing?.phone_number ?? null);
        const profileName = account.profileName !== undefined ? account.profileName : (existing?.profile_name ?? null);
        const qr = account.qr !== undefined ? account.qr : (existing?.qr ?? null);
        const browserDesc = account.browserDesc !== undefined ? account.browserDesc : (existing?.browser_desc ?? null);
        const showOnline = account.showOnline !== undefined ? Boolean(account.showOnline) : Boolean(existing?.show_online);
        const createdAt = existing?.created_at != null ? Number(existing.created_at) : now;
        await query(`INSERT INTO accounts (id, name, status, phone_number, profile_name, qr, browser_desc, show_online, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT(id) DO UPDATE SET
         name = EXCLUDED.name,
         status = EXCLUDED.status,
         phone_number = EXCLUDED.phone_number,
         profile_name = EXCLUDED.profile_name,
         qr = EXCLUDED.qr,
         browser_desc = EXCLUDED.browser_desc,
         show_online = EXCLUDED.show_online,
         updated_at = EXCLUDED.updated_at`, [account.id, name, status, phoneNumber, profileName, qr, browserDesc, showOnline, createdAt, now]);
    }
    catch (err) {
        logger.error({ err, account }, "Error upserting account in DB");
    }
}
export async function updateAccountShowOnline(id, showOnline) {
    try {
        await query("UPDATE accounts SET show_online = $1, updated_at = $2 WHERE id = $3", [
            Boolean(showOnline),
            Date.now(),
            id,
        ]);
    }
    catch (err) {
        logger.error({ err, id, showOnline }, "Error updating show_online in DB");
    }
}
export async function deleteAccount(id) {
    try {
        await deleteAuthState(id);
        await withTransaction(async (client) => {
            await client.query("DELETE FROM messages WHERE account_id = $1", [id]);
            await client.query("DELETE FROM chats WHERE account_id = $1", [id]);
            await client.query("DELETE FROM contacts WHERE account_id = $1", [id]);
            await client.query("DELETE FROM lid_map WHERE account_id = $1", [id]);
            await client.query("DELETE FROM wa_auth_keys WHERE account_id = $1", [id]);
            await client.query("DELETE FROM accounts WHERE id = $1", [id]);
        });
        clearAllAccountCaches(id);
    }
    catch (err) {
        logger.error({ err, id }, "Error deleting account from DB");
    }
}
// Helper to check if a chat has at least 1 real, readable message
export async function hasRealMessages(accountId, chatJid) {
    try {
        const canonical = await resolveCanonicalJid(accountId, chatJid);
        const res = await query(`SELECT 1 FROM messages
       WHERE account_id = $1 AND (chat_jid = $2 OR chat_jid = $3)
         AND (
           (text IS NOT NULL AND trim(text) != '' AND type != 'system')
           OR type IN ('image', 'video', 'audio', 'document', 'sticker', 'unsupported')
         )
       LIMIT 1`, [accountId, chatJid, canonical]);
        return res.rows.length > 0;
    }
    catch {
        return false;
    }
}
export async function countRealMessages(accountId, chatJid) {
    try {
        const canonical = await resolveCanonicalJid(accountId, chatJid);
        const res = await query(`SELECT count(*) as cnt FROM messages
       WHERE account_id = $1 AND (chat_jid = $2 OR chat_jid = $3)
         AND (
           (text IS NOT NULL AND trim(text) != '' AND type != 'system')
           OR type IN ('image', 'video', 'audio', 'document', 'sticker', 'unsupported')
         )`, [accountId, chatJid, canonical]);
        return Number(res.rows[0]?.cnt || 0);
    }
    catch {
        return 0;
    }
}
export async function updateChatNameIfUnset(accountId, chatJid, newName, priority = NamePriority.PUSH_NAME) {
    try {
        const canonical = await resolveCanonicalJid(accountId, chatJid);
        const cleanName = cleanNameString(newName);
        if (!cleanName)
            return;
        await query(`UPDATE chats
       SET name = $1, name_priority = $2
       WHERE account_id = $3 AND (jid = $4 OR jid = $5)
         AND (name IS NULL OR name = '' OR $2 >= name_priority)`, [cleanName, priority, accountId, chatJid, canonical]);
        invalidateAccountResponseCache(accountId);
    }
    catch (err) {
        logger.error({ err, accountId, chatJid, newName }, "Failed to update chat name");
    }
}
// Chats Repository (strictly read-only, 2s in-memory cache)
export async function getChats(accountId) {
    const cached = getCachedChatsResponse(accountId);
    if (cached)
        return cached;
    try {
        const [chatsRes, contactsRes, latestMsgsRes, realChatJidsRes, lidRes] = await Promise.all([
            query(`SELECT * FROM chats
         WHERE account_id = $1
         ORDER BY
           CASE WHEN pinned > 0 THEN 1 ELSE 0 END DESC,
           pinned DESC,
           last_message_ts DESC NULLS LAST`, [accountId]),
            query("SELECT jid, name, phone FROM contacts WHERE account_id = $1", [accountId]),
            query(`SELECT DISTINCT ON (chat_jid) chat_jid, text, type, ts
         FROM messages
         WHERE account_id = $1
           AND ((text IS NOT NULL AND trim(text) != '') OR type IN ('image', 'video', 'audio', 'document', 'sticker', 'system', 'unsupported'))
         ORDER BY chat_jid, ts DESC`, [accountId]),
            query(`SELECT DISTINCT chat_jid
         FROM messages
         WHERE account_id = $1
           AND (
             (text IS NOT NULL AND trim(text) != '' AND type != 'system')
             OR type IN ('image', 'video', 'audio', 'document', 'sticker', 'unsupported')
           )`, [accountId]),
            query("SELECT lid, pn FROM lid_map WHERE account_id = $1", [accountId]),
        ]);
        const lidToPn = new Map();
        for (const row of lidRes.rows) {
            lidToPn.set(row.lid, row.pn.endsWith("@s.whatsapp.net") ? row.pn : `${cleanJidNumber(row.pn)}@s.whatsapp.net`);
        }
        const contactMap = new Map();
        for (const c of contactsRes.rows) {
            contactMap.set(c.jid, { name: c.name, phone: c.phone });
        }
        const latestMsgMap = new Map();
        for (const m of latestMsgsRes.rows) {
            latestMsgMap.set(m.chat_jid, { text: m.text, type: m.type, ts: Number(m.ts) });
        }
        const realMsgJids = new Set(realChatJidsRes.rows.map((r) => r.chat_jid));
        const result = [];
        const seenJids = new Set();
        for (const r of chatsRes.rows) {
            if (r.jid === "status@broadcast" || r.jid.endsWith("@broadcast") || r.jid.endsWith("@newsletter")) {
                continue;
            }
            const cleanNum = cleanJidNumber(r.jid);
            const isGroup = r.jid.endsWith("@g.us");
            if (!isGroup && (cleanNum === "0" || cleanNum.length < 7 || r.jid === "0@s.whatsapp.net")) {
                continue;
            }
            let canonicalJid = r.jid;
            if (r.jid.endsWith("@lid")) {
                canonicalJid = lidToPn.get(r.jid) || r.jid;
            }
            if (seenJids.has(canonicalJid)) {
                continue;
            }
            const isCanonicalLid = canonicalJid.endsWith("@lid");
            const canonicalCleanNum = cleanJidNumber(canonicalJid);
            const realMsgsExist = realMsgJids.has(canonicalJid) || realMsgJids.has(r.jid);
            const contactRow = contactMap.get(canonicalJid) || contactMap.get(r.jid);
            const hasSavedContactName = Boolean(contactRow?.name && isRealName(contactRow.name));
            let displayName;
            if (isGroup) {
                displayName = isRealName(r.name) ? r.name : "Group Chat";
            }
            else if (hasSavedContactName && contactRow?.name) {
                displayName = contactRow.name;
            }
            else if (r.name && isRealName(r.name)) {
                displayName = r.name;
            }
            else if (!isCanonicalLid && canonicalCleanNum.length >= 7) {
                displayName = `+${canonicalCleanNum}`;
            }
            else {
                displayName = "Unknown contact";
            }
            const phoneNumber = isGroup ? "Group" : isCanonicalLid ? undefined : `+${canonicalCleanNum}`;
            const rowTs = r.last_message_ts != null ? Number(r.last_message_ts) : null;
            if (!isGroup && isCanonicalLid) {
                const hasTimestamp = Boolean(rowTs && rowTs > 0);
                if (displayName === "Unknown contact" && !realMsgsExist && !hasTimestamp) {
                    continue;
                }
            }
            let preview = r.last_message_preview || "";
            let lastTs = rowTs;
            const latestMsg = latestMsgMap.get(canonicalJid) || latestMsgMap.get(r.jid);
            if (latestMsg) {
                preview = latestMsg.text || (latestMsg.type && latestMsg.type !== "text" ? `[${latestMsg.type}]` : "");
                if (latestMsg.ts) {
                    lastTs = lastTs !== null ? Math.max(lastTs, latestMsg.ts) : latestMsg.ts;
                }
            }
            let parsedKey;
            if (r.last_message_key) {
                try {
                    parsedKey = JSON.parse(r.last_message_key);
                }
                catch { }
            }
            seenJids.add(canonicalJid);
            result.push({
                jid: canonicalJid,
                name: displayName,
                phoneNumber,
                lastMessage: preview,
                timestamp: lastTs,
                pinned: Number(r.pinned || 0),
                unreadCount: r.unread_count,
                lastMessageKey: parsedKey,
                historyComplete: Boolean(r.history_complete),
                namePriority: r.name_priority ?? 0,
            });
        }
        result.sort((a, b) => {
            const pinA = a.pinned || 0;
            const pinB = b.pinned || 0;
            if (pinA > 0 || pinB > 0) {
                if (pinA > 0 && pinB > 0)
                    return pinB - pinA;
                return pinA > 0 ? -1 : 1;
            }
            const tsA = a.timestamp;
            const tsB = b.timestamp;
            if (tsA !== null && tsB !== null)
                return tsB - tsA;
            if (tsA !== null && tsB === null)
                return -1;
            if (tsA === null && tsB !== null)
                return 1;
            return 0;
        });
        setCachedChatsResponse(accountId, result);
        return result;
    }
    catch (err) {
        logger.error({ err, accountId }, "Error getting chats from DB");
        return [];
    }
}
export async function getChat(accountId, jid) {
    try {
        const canonical = await resolveCanonicalJid(accountId, jid);
        const cleanNum = cleanJidNumber(canonical);
        const isGroup = canonical.endsWith("@g.us");
        if (!isGroup && (cleanNum === "0" || cleanNum.length < 7 || canonical === "0@s.whatsapp.net")) {
            return null;
        }
        if (canonical === "status@broadcast" || canonical.endsWith("@broadcast") || canonical.endsWith("@newsletter")) {
            return null;
        }
        const res = await query("SELECT * FROM chats WHERE account_id = $1 AND (jid = $2 OR jid = $3) LIMIT 1", [
            accountId,
            jid,
            canonical,
        ]);
        const r = res.rows[0];
        if (!r)
            return null;
        const isLid = canonical.endsWith("@lid");
        const contactRes = await query("SELECT name FROM contacts WHERE account_id = $1 AND (jid = $2 OR jid = $3) LIMIT 1", [accountId, canonical, jid]);
        const contactRow = contactRes.rows[0];
        const hasSavedName = Boolean(contactRow?.name && isRealName(contactRow.name));
        const displayName = isGroup
            ? isRealName(r.name)
                ? r.name
                : "Group Chat"
            : hasSavedName && contactRow?.name
                ? contactRow.name
                : r.name && isRealName(r.name)
                    ? r.name
                    : !isLid && cleanNum.length >= 7
                        ? `+${cleanNum}`
                        : "Unknown contact";
        const phoneNumber = isGroup ? "Group" : isLid ? undefined : `+${cleanNum}`;
        let parsedKey;
        if (r.last_message_key) {
            try {
                parsedKey = JSON.parse(r.last_message_key);
            }
            catch { }
        }
        let preview = r.last_message_preview || "";
        let lastTs = r.last_message_ts != null ? Number(r.last_message_ts) : null;
        const latestMsgRes = await query(`SELECT text, type, ts FROM messages
       WHERE account_id = $1 AND (chat_jid = $2 OR chat_jid = $3)
         AND ((text IS NOT NULL AND trim(text) != '') OR type IN ('image', 'video', 'audio', 'document', 'sticker', 'system', 'unsupported'))
       ORDER BY ts DESC LIMIT 1`, [accountId, canonical, jid]);
        const latestMsg = latestMsgRes.rows[0];
        if (latestMsg) {
            preview = latestMsg.text || (latestMsg.type && latestMsg.type !== "text" ? `[${latestMsg.type}]` : "");
            const msgTs = Number(latestMsg.ts);
            if (msgTs) {
                lastTs = lastTs !== null ? Math.max(lastTs, msgTs) : msgTs;
            }
        }
        return {
            jid: canonical,
            name: displayName,
            phoneNumber,
            lastMessage: preview,
            timestamp: lastTs,
            pinned: Number(r.pinned || 0),
            unreadCount: r.unread_count,
            lastMessageKey: parsedKey,
            historyComplete: Boolean(r.history_complete),
            namePriority: r.name_priority ?? 0,
        };
    }
    catch (err) {
        logger.error({ err, accountId, jid }, "Error getting chat from DB");
        return null;
    }
}
export async function upsertChat(accountId, chat, defaultPriority = NamePriority.UNKNOWN) {
    try {
        const canonicalJid = await resolveCanonicalJid(accountId, chat.jid);
        registerKnownChatJid(accountId, canonicalJid, chat.jid !== canonicalJid ? chat.jid : undefined);
        const buffered = popPendingContact(accountId, canonicalJid, chat.jid);
        const keyJson = chat.lastMessageKey ? JSON.stringify(chat.lastMessageKey) : null;
        const historyComplete = Boolean(chat.historyComplete);
        let cleanName = cleanNameString(chat.name);
        let priority = chat.namePriority ??
            (cleanName
                ? chat.jid.endsWith("@g.us")
                    ? NamePriority.CHAT_NAME
                    : defaultPriority || NamePriority.CHAT_NAME
                : NamePriority.UNKNOWN);
        if (buffered?.name && isRealName(buffered.name)) {
            const bufPrio = buffered.namePriority ?? NamePriority.CONTACT_NAME;
            if (!cleanName || bufPrio >= priority) {
                cleanName = buffered.name;
                priority = bufPrio;
            }
        }
        const pinnedVal = chat.pinned || 0;
        await query(`INSERT INTO chats (account_id, jid, name, last_message_preview, last_message_ts, unread_count, last_message_key, history_complete, pinned, name_priority)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT(account_id, jid) DO UPDATE SET
         name = CASE
           WHEN EXCLUDED.name IS NOT NULL AND EXCLUDED.name != '' AND (EXCLUDED.name_priority >= chats.name_priority OR chats.name IS NULL OR chats.name = '')
             THEN EXCLUDED.name
           ELSE chats.name
         END,
         name_priority = CASE
           WHEN EXCLUDED.name IS NOT NULL AND EXCLUDED.name != '' AND (EXCLUDED.name_priority >= chats.name_priority OR chats.name IS NULL OR chats.name = '')
             THEN EXCLUDED.name_priority
           ELSE chats.name_priority
         END,
         last_message_preview = CASE
           WHEN EXCLUDED.last_message_preview IS NOT NULL THEN EXCLUDED.last_message_preview
           ELSE chats.last_message_preview
         END,
         last_message_ts = CASE
           WHEN EXCLUDED.last_message_ts IS NOT NULL AND (chats.last_message_ts IS NULL OR EXCLUDED.last_message_ts > chats.last_message_ts)
             THEN EXCLUDED.last_message_ts
           ELSE chats.last_message_ts
         END,
         unread_count = EXCLUDED.unread_count,
         last_message_key = CASE
           WHEN EXCLUDED.last_message_key IS NOT NULL THEN EXCLUDED.last_message_key
           ELSE chats.last_message_key
         END,
         history_complete = CASE
           WHEN EXCLUDED.history_complete = TRUE THEN TRUE
           ELSE chats.history_complete
         END,
         pinned = CASE
           WHEN EXCLUDED.pinned > 0 THEN EXCLUDED.pinned
           ELSE chats.pinned
         END`, [
            accountId,
            canonicalJid,
            cleanName,
            chat.lastMessage || null,
            chat.timestamp ?? null,
            chat.unreadCount || 0,
            keyJson,
            historyComplete,
            pinnedVal,
            priority,
        ]);
        if (buffered) {
            await upsertContacts(accountId, [{ ...buffered, jid: canonicalJid }]);
        }
        invalidateAccountResponseCache(accountId);
    }
    catch (err) {
        logger.error({ err, accountId, chat }, "Error upserting chat in DB");
    }
}
export async function batchUpsertChats(accountId, chats, defaultPriority = NamePriority.UNKNOWN, existingClient, providedLidToPn) {
    if (chats.length === 0)
        return 0;
    let queryCount = 0;
    try {
        let lidToPn = providedLidToPn;
        if (!lidToPn) {
            const lidRows = existingClient
                ? await existingClient.query("SELECT lid, pn FROM lid_map WHERE account_id = $1", [accountId])
                : await query("SELECT lid, pn FROM lid_map WHERE account_id = $1", [accountId]);
            queryCount++;
            lidToPn = new Map();
            for (const row of lidRows.rows) {
                lidToPn.set(row.lid, row.pn.endsWith("@s.whatsapp.net") ? row.pn : `${cleanJidNumber(row.pn)}@s.whatsapp.net`);
            }
        }
        const dedup = new Map();
        const bufferedContactsToSave = [];
        for (const chat of chats) {
            const canonicalJid = chat.jid.endsWith("@lid") ? lidToPn.get(chat.jid) || chat.jid : chat.jid;
            registerKnownChatJid(accountId, canonicalJid, chat.jid !== canonicalJid ? chat.jid : undefined);
            const buffered = popPendingContact(accountId, canonicalJid, chat.jid);
            if (buffered) {
                bufferedContactsToSave.push({ ...buffered, jid: canonicalJid });
            }
            let cleanName = cleanNameString(chat.name);
            let priority = chat.namePriority ??
                (cleanName
                    ? chat.jid.endsWith("@g.us")
                        ? NamePriority.CHAT_NAME
                        : defaultPriority || NamePriority.CHAT_NAME
                    : NamePriority.UNKNOWN);
            if (buffered?.name && isRealName(buffered.name)) {
                const bufPrio = buffered.namePriority ?? NamePriority.CONTACT_NAME;
                if (!cleanName || bufPrio >= priority) {
                    cleanName = buffered.name;
                    priority = bufPrio;
                }
            }
            const keyJson = chat.lastMessageKey ? JSON.stringify(chat.lastMessageKey) : null;
            const existing = dedup.get(canonicalJid);
            if (!existing) {
                dedup.set(canonicalJid, {
                    jid: canonicalJid,
                    name: cleanName,
                    preview: chat.lastMessage || null,
                    ts: chat.timestamp ?? null,
                    unread: chat.unreadCount || 0,
                    keyJson,
                    historyComplete: Boolean(chat.historyComplete),
                    pinned: chat.pinned || 0,
                    priority,
                });
            }
            else {
                if (cleanName && priority >= existing.priority) {
                    existing.name = cleanName;
                    existing.priority = priority;
                }
                if (chat.timestamp != null && (existing.ts == null || chat.timestamp > existing.ts)) {
                    existing.ts = chat.timestamp;
                    if (chat.lastMessage)
                        existing.preview = chat.lastMessage;
                    if (keyJson)
                        existing.keyJson = keyJson;
                }
                existing.unread = Math.max(existing.unread, chat.unreadCount || 0);
                existing.pinned = Math.max(existing.pinned, chat.pinned || 0);
                existing.historyComplete = existing.historyComplete || Boolean(chat.historyComplete);
            }
        }
        const rows = Array.from(dedup.values());
        const CHUNK = 500;
        const run = async (client) => {
            for (let i = 0; i < rows.length; i += CHUNK) {
                const slice = rows.slice(i, i + CHUNK);
                await client.query(`INSERT INTO chats (account_id, jid, name, last_message_preview, last_message_ts, unread_count, last_message_key, history_complete, pinned, name_priority)
           SELECT $1, j, n, p, t, u, k, h, pin, prio
           FROM unnest($2::text[], $3::text[], $4::text[], $5::bigint[], $6::int[], $7::text[], $8::boolean[], $9::bigint[], $10::int[])
             AS x(j, n, p, t, u, k, h, pin, prio)
           ON CONFLICT(account_id, jid) DO UPDATE SET
             name = CASE
               WHEN EXCLUDED.name IS NOT NULL AND EXCLUDED.name != '' AND (EXCLUDED.name_priority >= chats.name_priority OR chats.name IS NULL OR chats.name = '')
                 THEN EXCLUDED.name
               ELSE chats.name
             END,
             name_priority = CASE
               WHEN EXCLUDED.name IS NOT NULL AND EXCLUDED.name != '' AND (EXCLUDED.name_priority >= chats.name_priority OR chats.name IS NULL OR chats.name = '')
                 THEN EXCLUDED.name_priority
               ELSE chats.name_priority
             END,
             last_message_preview = COALESCE(EXCLUDED.last_message_preview, chats.last_message_preview),
             last_message_ts = CASE
               WHEN EXCLUDED.last_message_ts IS NOT NULL AND (chats.last_message_ts IS NULL OR EXCLUDED.last_message_ts > chats.last_message_ts)
                 THEN EXCLUDED.last_message_ts
               ELSE chats.last_message_ts
             END,
             unread_count = EXCLUDED.unread_count,
             last_message_key = COALESCE(EXCLUDED.last_message_key, chats.last_message_key),
             history_complete = chats.history_complete OR EXCLUDED.history_complete,
             pinned = CASE WHEN EXCLUDED.pinned > 0 THEN EXCLUDED.pinned ELSE chats.pinned END`, [
                    accountId,
                    slice.map((r) => r.jid),
                    slice.map((r) => r.name),
                    slice.map((r) => r.preview),
                    slice.map((r) => r.ts),
                    slice.map((r) => r.unread),
                    slice.map((r) => r.keyJson),
                    slice.map((r) => r.historyComplete),
                    slice.map((r) => r.pinned),
                    slice.map((r) => r.priority),
                ]);
                queryCount++;
            }
        };
        if (existingClient) {
            await run(existingClient);
            if (bufferedContactsToSave.length > 0) {
                queryCount += await upsertContacts(accountId, bufferedContactsToSave, existingClient, lidToPn);
            }
        }
        else {
            await withTransaction(async (c) => {
                await run(c);
                if (bufferedContactsToSave.length > 0) {
                    queryCount += await upsertContacts(accountId, bufferedContactsToSave, c, lidToPn);
                }
            });
        }
        invalidateAccountResponseCache(accountId);
    }
    catch (err) {
        logger.error({ err, accountId }, "Error batch upserting chats in DB");
    }
    return queryCount;
}
export async function updateChatRead(accountId, jid) {
    try {
        const canonicalJid = await resolveCanonicalJid(accountId, jid);
        await query("UPDATE chats SET unread_count = 0 WHERE account_id = $1 AND (jid = $2 OR jid = $3)", [
            accountId,
            jid,
            canonicalJid,
        ]);
        invalidateAccountResponseCache(accountId);
    }
    catch (err) {
        logger.error({ err, accountId, jid }, "Error updating chat read status in DB");
    }
}
export async function deleteChat(accountId, jid) {
    try {
        const canonicalJid = await resolveCanonicalJid(accountId, jid);
        await query("DELETE FROM chats WHERE account_id = $1 AND (jid = $2 OR jid = $3)", [
            accountId,
            jid,
            canonicalJid,
        ]);
        unregisterKnownChatJid(accountId, canonicalJid, jid);
        invalidateAccountResponseCache(accountId);
    }
    catch (err) {
        logger.error({ err, accountId, jid }, "Error deleting chat in DB");
    }
}
export async function markChatHistoryComplete(accountId, jid) {
    try {
        const canonical = await resolveCanonicalJid(accountId, jid);
        await query(`UPDATE chats
       SET history_complete = TRUE
       WHERE account_id = $1 AND (jid = $2 OR jid = $3)`, [accountId, jid, canonical]);
        logger.info({ accountId, jid: canonical }, "Marked chat history as complete");
    }
    catch (err) {
        logger.error({ err, accountId, jid }, "Failed to mark chat history complete");
    }
}
export async function isChatHistoryComplete(accountId, jid) {
    try {
        const canonical = await resolveCanonicalJid(accountId, jid);
        const res = await query(`SELECT history_complete FROM chats
       WHERE account_id = $1 AND (jid = $2 OR jid = $3) LIMIT 1`, [accountId, jid, canonical]);
        return Boolean(res.rows[0]?.history_complete);
    }
    catch {
        return false;
    }
}
export async function resetAllChatHistoryComplete(accountId) {
    try {
        await query(`UPDATE chats
       SET history_complete = FALSE
       WHERE account_id = $1`, [accountId]);
        logger.info({ accountId }, "Reset chat history complete flags for account");
    }
    catch (err) {
        logger.error({ err, accountId }, "Failed to reset chat history complete flags");
    }
}
// Messages Repository
export async function getMessages(accountId, chatJid, beforeTs, limit = 50, beforeSeq) {
    try {
        const canonicalJid = await resolveCanonicalJid(accountId, chatJid);
        const cleanNum = cleanJidNumber(canonicalJid);
        const isGroup = canonicalJid.endsWith("@g.us");
        if (!isGroup && (cleanNum === "0" || cleanNum.length < 7 || canonicalJid === "0@s.whatsapp.net")) {
            return [];
        }
        const baseFilter = `
      account_id = $1 AND chat_jid = $2
      AND (
        (text IS NOT NULL AND trim(text) != '')
        OR type IN ('image', 'video', 'audio', 'document', 'sticker', 'system', 'unsupported')
      )
    `;
        let rows;
        if (beforeTs && beforeTs > 0) {
            if (beforeSeq !== undefined && Number.isFinite(beforeSeq)) {
                const res = await query(`SELECT id, chat_jid, from_me, sender, text, type, media_mime, file_size, duration, file_name, thumbnail, media_status, status, ts, seq, raw_key, reactions
           FROM messages
           WHERE ${baseFilter} AND ts IS NOT NULL AND (ts < $3 OR (ts = $3 AND seq < $4))
           ORDER BY ts DESC, seq DESC LIMIT $5`, [accountId, canonicalJid, beforeTs, beforeSeq, limit]);
                rows = res.rows;
            }
            else {
                const res = await query(`SELECT id, chat_jid, from_me, sender, text, type, media_mime, file_size, duration, file_name, thumbnail, media_status, status, ts, seq, raw_key, reactions
           FROM messages
           WHERE ${baseFilter} AND ts IS NOT NULL AND ts < $3
           ORDER BY ts DESC, seq DESC LIMIT $4`, [accountId, canonicalJid, beforeTs, limit]);
                rows = res.rows;
            }
        }
        else {
            const res = await query(`SELECT id, chat_jid, from_me, sender, text, type, media_mime, file_size, duration, file_name, thumbnail, media_status, status, ts, seq, raw_key, reactions
         FROM messages
         WHERE ${baseFilter}
         ORDER BY ts DESC NULLS LAST, seq DESC LIMIT $3`, [accountId, canonicalJid, limit]);
            rows = res.rows;
        }
        const reversed = rows.reverse();
        const seenIds = new Set();
        const result = [];
        for (const r of reversed) {
            if (seenIds.has(r.id))
                continue;
            seenIds.add(r.id);
            let rawKey;
            if (r.raw_key) {
                try {
                    rawKey = JSON.parse(r.raw_key);
                }
                catch { }
            }
            let parsedReactions;
            if (r.reactions) {
                try {
                    parsedReactions = JSON.parse(r.reactions);
                    if (!Array.isArray(parsedReactions))
                        parsedReactions = undefined;
                }
                catch { }
            }
            result.push({
                id: r.id,
                chatJid: canonicalJid,
                fromMe: Boolean(r.from_me),
                sender: r.sender,
                text: r.text || "",
                type: r.type || "text",
                mediaMime: r.media_mime,
                fileSize: r.file_size != null ? Number(r.file_size) : null,
                duration: r.duration != null ? Number(r.duration) : null,
                fileName: r.file_name || null,
                thumbnail: r.thumbnail || null,
                mediaStatus: r.media_status || null,
                status: r.status || "sent",
                timestamp: r.ts != null ? Number(r.ts) : null,
                seq: r.seq ?? 0,
                rawKey,
                reactions: parsedReactions,
            });
        }
        result.sort((a, b) => {
            if (a.timestamp === null && b.timestamp !== null)
                return -1;
            if (a.timestamp !== null && b.timestamp === null)
                return 1;
            if (a.timestamp !== null && b.timestamp !== null && a.timestamp !== b.timestamp) {
                return a.timestamp - b.timestamp;
            }
            return (a.seq ?? 0) - (b.seq ?? 0);
        });
        return result;
    }
    catch (err) {
        logger.error({ err, accountId, chatJid }, "Error getting messages from DB");
        return [];
    }
}
export async function upsertMessage(accountId, msg, mediaInfoJson) {
    try {
        const canonicalChatJid = await resolveCanonicalJid(accountId, msg.chatJid);
        const keyJson = msg.rawKey ? JSON.stringify(msg.rawKey) : null;
        const reactionsJson = msg.reactions ? JSON.stringify(msg.reactions) : null;
        const existingRes = await query("SELECT id FROM messages WHERE account_id = $1 AND id = $2 LIMIT 1", [accountId, msg.id]);
        const isNew = existingRes.rows.length === 0;
        await query(`INSERT INTO messages (
        account_id, chat_jid, id, from_me, sender, text, type, media_mime, file_size, duration, file_name, thumbnail, media_info, media_status, status, ts, seq, created_at, raw_key, reactions
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
      ON CONFLICT(account_id, id) DO UPDATE SET
        chat_jid = EXCLUDED.chat_jid,
        status = CASE
          WHEN messages.status = 'deleted' OR EXCLUDED.status = 'deleted' THEN 'deleted'
          WHEN messages.status = 'read' OR EXCLUDED.status = 'read' THEN 'read'
          WHEN messages.status = 'delivered' AND EXCLUDED.status = 'sent' THEN 'delivered'
          ELSE EXCLUDED.status
        END,
        media_mime = COALESCE(EXCLUDED.media_mime, messages.media_mime),
        file_size = COALESCE(EXCLUDED.file_size, messages.file_size),
        duration = COALESCE(EXCLUDED.duration, messages.duration),
        file_name = COALESCE(EXCLUDED.file_name, messages.file_name),
        thumbnail = COALESCE(EXCLUDED.thumbnail, messages.thumbnail),
        media_info = COALESCE(EXCLUDED.media_info, messages.media_info),
        media_status = COALESCE(EXCLUDED.media_status, messages.media_status),
        text = CASE
          WHEN EXCLUDED.text IS NOT NULL AND trim(EXCLUDED.text) != '' THEN EXCLUDED.text
          ELSE messages.text
        END,
        reactions = COALESCE(EXCLUDED.reactions, messages.reactions),
        raw_key = COALESCE(EXCLUDED.raw_key, messages.raw_key)`, [
            accountId,
            canonicalChatJid,
            msg.id,
            Boolean(msg.fromMe),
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
            msg.timestamp ?? null,
            msg.seq ?? 0,
            Date.now(),
            keyJson,
            reactionsJson,
        ]);
        return { isNew, message: { ...msg, chatJid: canonicalChatJid } };
    }
    catch (err) {
        logger.error({ err, accountId, msg }, "Error upserting message in DB");
        return { isNew: false, message: msg };
    }
}
export async function batchUpsertMessages(accountId, items, existingClient, providedLidToPn) {
    if (items.length === 0)
        return 0;
    let queryCount = 0;
    try {
        let lidToPn = providedLidToPn;
        if (!lidToPn) {
            const lidRows = existingClient
                ? await existingClient.query("SELECT lid, pn FROM lid_map WHERE account_id = $1", [accountId])
                : await query("SELECT lid, pn FROM lid_map WHERE account_id = $1", [accountId]);
            queryCount++;
            lidToPn = new Map();
            for (const row of lidRows.rows) {
                lidToPn.set(row.lid, row.pn.endsWith("@s.whatsapp.net") ? row.pn : `${cleanJidNumber(row.pn)}@s.whatsapp.net`);
            }
        }
        const dedup = new Map();
        for (const item of items) {
            const chatJid = item.msg.chatJid.endsWith("@lid")
                ? lidToPn.get(item.msg.chatJid) || item.msg.chatJid
                : item.msg.chatJid;
            dedup.set(item.msg.id, {
                msg: item.msg,
                chatJid,
                mediaInfoJson: item.mediaInfoJson || null,
            });
        }
        const now = Date.now();
        const rows = Array.from(dedup.values());
        const CHUNK = 500;
        const run = async (client) => {
            for (let i = 0; i < rows.length; i += CHUNK) {
                const slice = rows.slice(i, i + CHUNK);
                await client.query(`INSERT INTO messages (
             account_id, chat_jid, id, from_me, sender, text, type, media_mime, file_size, duration, file_name, thumbnail, media_info, media_status, status, ts, seq, created_at, raw_key, reactions
           )
           SELECT $1, cj, id, fm, snd, txt, tp, mm, fs, dur, fn, th, mi, ms, st, ts, sq, $20, rk, rx
           FROM unnest(
             $2::text[], $3::text[], $4::boolean[], $5::text[], $6::text[], $7::text[],
             $8::text[], $9::bigint[], $10::int[], $11::text[], $12::text[], $13::text[],
             $14::text[], $15::text[], $16::bigint[], $17::int[], $18::text[], $19::text[]
           ) AS x(cj, id, fm, snd, txt, tp, mm, fs, dur, fn, th, mi, ms, st, ts, sq, rk, rx)
           ON CONFLICT(account_id, id) DO UPDATE SET
             chat_jid = EXCLUDED.chat_jid,
             status = CASE
               WHEN messages.status = 'deleted' OR EXCLUDED.status = 'deleted' THEN 'deleted'
               WHEN messages.status = 'read' OR EXCLUDED.status = 'read' THEN 'read'
               WHEN messages.status = 'delivered' AND EXCLUDED.status = 'sent' THEN 'delivered'
               ELSE EXCLUDED.status
             END,
             media_mime = COALESCE(EXCLUDED.media_mime, messages.media_mime),
             file_size = COALESCE(EXCLUDED.file_size, messages.file_size),
             duration = COALESCE(EXCLUDED.duration, messages.duration),
             file_name = COALESCE(EXCLUDED.file_name, messages.file_name),
             thumbnail = COALESCE(EXCLUDED.thumbnail, messages.thumbnail),
             media_info = COALESCE(EXCLUDED.media_info, messages.media_info),
             media_status = COALESCE(EXCLUDED.media_status, messages.media_status),
             text = CASE
               WHEN EXCLUDED.text IS NOT NULL AND trim(EXCLUDED.text) != '' THEN EXCLUDED.text
               ELSE messages.text
             END,
             reactions = COALESCE(EXCLUDED.reactions, messages.reactions),
             raw_key = COALESCE(EXCLUDED.raw_key, messages.raw_key)`, [
                    accountId,
                    slice.map((r) => r.chatJid),
                    slice.map((r) => r.msg.id),
                    slice.map((r) => Boolean(r.msg.fromMe)),
                    slice.map((r) => r.msg.sender),
                    slice.map((r) => r.msg.text || ""),
                    slice.map((r) => r.msg.type || "text"),
                    slice.map((r) => r.msg.mediaMime || null),
                    slice.map((r) => r.msg.fileSize ?? null),
                    slice.map((r) => r.msg.duration ?? null),
                    slice.map((r) => r.msg.fileName || null),
                    slice.map((r) => r.msg.thumbnail || null),
                    slice.map((r) => r.mediaInfoJson),
                    slice.map((r) => r.msg.mediaStatus || null),
                    slice.map((r) => r.msg.status || "sent"),
                    slice.map((r) => r.msg.timestamp ?? null),
                    slice.map((r) => r.msg.seq ?? 0),
                    slice.map((r) => (r.msg.rawKey ? JSON.stringify(r.msg.rawKey) : null)),
                    slice.map((r) => (r.msg.reactions ? JSON.stringify(r.msg.reactions) : null)),
                    now,
                ]);
                queryCount++;
            }
        };
        if (existingClient) {
            await run(existingClient);
        }
        else {
            await withTransaction(run);
        }
        invalidateAccountResponseCache(accountId);
    }
    catch (err) {
        logger.error({ err, accountId }, "Error batch upserting messages in DB");
    }
    return queryCount;
}
export async function getMessageById(accountId, messageId) {
    try {
        const res = await query(`SELECT id, chat_jid, from_me, sender, text, type, media_mime, file_size, duration, file_name, thumbnail, media_info, media_status, status, ts, raw_key
       FROM messages
       WHERE account_id = $1 AND id = $2 LIMIT 1`, [accountId, messageId]);
        const r = res.rows[0];
        if (!r)
            return undefined;
        return {
            ...r,
            file_size: r.file_size != null ? Number(r.file_size) : null,
            ts: Number(r.ts),
        };
    }
    catch (err) {
        logger.error({ err, accountId, messageId }, "Error getting message by id from DB");
        return undefined;
    }
}
export async function updateMessageMediaStatus(accountId, messageId, status) {
    try {
        await query("UPDATE messages SET media_status = $1 WHERE account_id = $2 AND id = $3", [
            status,
            accountId,
            messageId,
        ]);
    }
    catch (err) {
        logger.error({ err, accountId, messageId, status }, "Error updating message media status");
    }
}
export async function updateMessageMediaInfo(accountId, messageId, mediaInfoJson) {
    try {
        await query("UPDATE messages SET media_info = $1 WHERE account_id = $2 AND id = $3", [
            mediaInfoJson,
            accountId,
            messageId,
        ]);
    }
    catch (err) {
        logger.error({ err, accountId, messageId }, "Error updating message media info");
    }
}
export async function markMessageDeleted(accountId, chatJid, messageId) {
    try {
        const canonical = await resolveCanonicalJid(accountId, chatJid);
        await query(`UPDATE messages
       SET status = 'deleted', text = 'This message was deleted'
       WHERE account_id = $1 AND (chat_jid = $2 OR chat_jid = $3) AND id = $4`, [accountId, chatJid, canonical, messageId]);
    }
    catch (err) {
        logger.error({ err, accountId, chatJid, messageId }, "Failed to mark message as deleted");
    }
}
export async function updateMessageText(accountId, chatJid, messageId, newText) {
    try {
        const canonical = await resolveCanonicalJid(accountId, chatJid);
        await query(`UPDATE messages
       SET text = $1
       WHERE account_id = $2 AND (chat_jid = $3 OR chat_jid = $4) AND id = $5`, [newText, accountId, chatJid, canonical, messageId]);
        const latestRes = await query(`SELECT id FROM messages
       WHERE account_id = $1 AND (chat_jid = $2 OR chat_jid = $3)
       ORDER BY ts DESC LIMIT 1`, [accountId, chatJid, canonical]);
        if (latestRes.rows[0]?.id === messageId) {
            await query(`UPDATE chats SET last_message_preview = $1
         WHERE account_id = $2 AND (jid = $3 OR jid = $4)`, [newText, accountId, chatJid, canonical]);
        }
    }
    catch (err) {
        logger.error({ err, accountId, chatJid, messageId }, "Failed to update message text");
    }
}
export async function addMessageReaction(accountId, chatJid, messageId, emoji, sender) {
    try {
        const canonical = await resolveCanonicalJid(accountId, chatJid);
        const res = await query(`SELECT reactions FROM messages
       WHERE account_id = $1 AND (chat_jid = $2 OR chat_jid = $3) AND id = $4 LIMIT 1`, [accountId, chatJid, canonical, messageId]);
        let reactions = [];
        if (res.rows[0]?.reactions) {
            try {
                reactions = JSON.parse(res.rows[0].reactions);
                if (!Array.isArray(reactions))
                    reactions = [];
            }
            catch { }
        }
        reactions = reactions.filter((r) => r.sender !== sender);
        if (emoji && emoji.trim()) {
            reactions.push({ text: emoji.trim(), sender });
        }
        const json = reactions.length > 0 ? JSON.stringify(reactions) : null;
        await query(`UPDATE messages
       SET reactions = $1
       WHERE account_id = $2 AND (chat_jid = $3 OR chat_jid = $4) AND id = $5`, [json, accountId, chatJid, canonical, messageId]);
        return reactions;
    }
    catch (err) {
        logger.error({ err, accountId, chatJid, messageId }, "Failed to add message reaction");
        return [];
    }
}
export async function updateMessageStatus(accountId, chatJid, msgId, status) {
    try {
        const canonicalChatJid = await resolveCanonicalJid(accountId, chatJid);
        await query(`UPDATE messages SET status = $1
       WHERE account_id = $2 AND (chat_jid = $3 OR chat_jid = $4) AND id = $5`, [status, accountId, chatJid, canonicalChatJid, msgId]);
    }
    catch (err) {
        logger.error({ err, accountId, msgId, status }, "Error updating message status in DB");
    }
}
// Contacts Repository (strictly read-only, 2s cache, only contacts with an existing chat)
export async function getContacts(accountId) {
    const cached = getCachedContactsResponse(accountId);
    if (cached)
        return cached;
    try {
        const [contactsRes, realChatJidsRes, chatsRes, lidRes] = await Promise.all([
            query("SELECT * FROM contacts WHERE account_id = $1 ORDER BY LOWER(name) ASC NULLS LAST", [accountId]),
            query(`SELECT DISTINCT chat_jid
         FROM messages
         WHERE account_id = $1
           AND (
             (text IS NOT NULL AND trim(text) != '' AND type != 'system')
             OR type IN ('image', 'video', 'audio', 'document', 'sticker', 'unsupported')
           )`, [accountId]),
            query("SELECT jid FROM chats WHERE account_id = $1", [accountId]),
            query("SELECT lid, pn FROM lid_map WHERE account_id = $1", [accountId]),
        ]);
        const lidToPn = new Map();
        for (const row of lidRes.rows) {
            lidToPn.set(row.lid, row.pn.endsWith("@s.whatsapp.net") ? row.pn : `${cleanJidNumber(row.pn)}@s.whatsapp.net`);
        }
        const existingChatJids = new Set(chatsRes.rows.map((c) => c.jid));
        for (const [lid, pn] of lidToPn.entries()) {
            if (existingChatJids.has(lid) || existingChatJids.has(pn)) {
                existingChatJids.add(lid);
                existingChatJids.add(pn);
            }
        }
        const realMsgJids = new Set(realChatJidsRes.rows.map((r) => r.chat_jid));
        const result = [];
        const seenJids = new Set();
        for (const r of contactsRes.rows) {
            if (r.jid === "status@broadcast" || r.jid.endsWith("@broadcast") || r.jid.endsWith("@newsletter")) {
                continue;
            }
            if (r.jid.endsWith("@g.us")) {
                continue;
            }
            const canonicalJid = r.jid.endsWith("@lid") ? lidToPn.get(r.jid) || r.jid : r.jid;
            if (seenJids.has(canonicalJid)) {
                continue;
            }
            if (canonicalJid.endsWith("@lid")) {
                continue;
            }
            if (!existingChatJids.has(canonicalJid) && !existingChatJids.has(r.jid)) {
                continue;
            }
            const cleanNum = cleanJidNumber(canonicalJid);
            if (cleanNum === "0" || cleanNum.length < 7 || canonicalJid === "0@s.whatsapp.net") {
                continue;
            }
            if (!r.name || !isRealName(r.name)) {
                continue;
            }
            const phone = r.phone && !r.phone.includes("@lid") ? r.phone : `+${cleanNum}`;
            const hasChat = realMsgJids.has(canonicalJid) || realMsgJids.has(r.jid);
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
        result.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
        setCachedContactsResponse(accountId, result);
        return result;
    }
    catch (err) {
        logger.error({ err, accountId }, "Error getting contacts from DB");
        return [];
    }
}
export async function getContact(accountId, jid) {
    try {
        const canonical = await resolveCanonicalJid(accountId, jid);
        const res = await query(`SELECT name, phone, name_priority FROM contacts
       WHERE account_id = $1 AND (jid = $2 OR jid = $3) LIMIT 1`, [accountId, canonical, jid]);
        const row = res.rows[0];
        if (!row)
            return null;
        return {
            name: row.name && isRealName(row.name) ? row.name : null,
            phone: row.phone,
            namePriority: row.name_priority ?? 0,
        };
    }
    catch {
        return null;
    }
}
export async function upsertContacts(accountId, contacts, existingClient, providedLidToPn, extraChatJids) {
    if (contacts.length === 0)
        return 0;
    let queryCount = 0;
    try {
        const knownChats = await ensureKnownChatJids(accountId, existingClient);
        let lidToPn = providedLidToPn;
        if (!lidToPn) {
            const lidRows = existingClient
                ? await existingClient.query("SELECT lid, pn FROM lid_map WHERE account_id = $1", [accountId])
                : await query("SELECT lid, pn FROM lid_map WHERE account_id = $1", [accountId]);
            queryCount++;
            lidToPn = new Map();
            for (const row of lidRows.rows) {
                lidToPn.set(row.lid, row.pn.endsWith("@s.whatsapp.net") ? row.pn : `${cleanJidNumber(row.pn)}@s.whatsapp.net`);
            }
        }
        const dedup = new Map();
        for (const c of contacts) {
            const canonical = c.jid.endsWith("@lid") ? lidToPn.get(c.jid) || c.jid : c.jid;
            const cleanNum = cleanJidNumber(canonical);
            const isGroup = canonical.endsWith("@g.us");
            const isLid = canonical.endsWith("@lid");
            const phone = isGroup ? "Group" : isLid ? null : `+${cleanNum}`;
            const realName = cleanNameString(c.name);
            const priority = c.namePriority ?? (realName ? NamePriority.CONTACT_NAME : NamePriority.UNKNOWN);
            // Check in memory if this contact belongs to an existing or incoming chat
            const hasChat = knownChats.has(canonical) ||
                knownChats.has(c.jid) ||
                Boolean(extraChatJids?.has(canonical)) ||
                Boolean(extraChatJids?.has(c.jid));
            if (!hasChat) {
                if (realName) {
                    bufferPendingContact(accountId, canonical, {
                        jid: canonical,
                        name: realName,
                        namePriority: priority,
                        phoneNumber: phone ?? undefined,
                        isGroup,
                    });
                }
                continue;
            }
            const existing = dedup.get(canonical);
            if (!existing || (realName && priority >= existing.priority)) {
                dedup.set(canonical, { rawJid: c.jid, canonical, name: realName, phone, priority });
            }
        }
        const rows = Array.from(dedup.values());
        if (rows.length === 0)
            return queryCount;
        const CHUNK = 500;
        const run = async (client) => {
            for (let i = 0; i < rows.length; i += CHUNK) {
                const slice = rows.slice(i, i + CHUNK);
                await client.query(`INSERT INTO contacts (account_id, jid, name, phone, name_priority)
           SELECT $1, j, n, p, prio
           FROM unnest($2::text[], $3::text[], $4::text[], $5::int[]) AS x(j, n, p, prio)
           ON CONFLICT(account_id, jid) DO UPDATE SET
             name = CASE
               WHEN EXCLUDED.name IS NOT NULL AND EXCLUDED.name != '' AND (EXCLUDED.name_priority >= contacts.name_priority OR contacts.name IS NULL OR contacts.name = '')
                 THEN EXCLUDED.name
               ELSE contacts.name
             END,
             name_priority = CASE
               WHEN EXCLUDED.name IS NOT NULL AND EXCLUDED.name != '' AND (EXCLUDED.name_priority >= contacts.name_priority OR contacts.name IS NULL OR contacts.name = '')
                 THEN EXCLUDED.name_priority
               ELSE contacts.name_priority
             END,
             phone = CASE
               WHEN EXCLUDED.phone IS NOT NULL AND EXCLUDED.phone != '' THEN EXCLUDED.phone
               ELSE contacts.phone
             END`, [
                    accountId,
                    slice.map((r) => r.canonical),
                    slice.map((r) => r.name),
                    slice.map((r) => r.phone),
                    slice.map((r) => r.priority),
                ]);
                queryCount++;
                const namedChats = slice.filter((r) => r.name && r.priority >= NamePriority.PUSH_NAME);
                if (namedChats.length > 0) {
                    await client.query(`UPDATE chats ch
             SET name = v.n, name_priority = v.prio
             FROM unnest($2::text[], $3::text[], $4::text[], $5::int[]) AS v(raw_j, can_j, n, prio)
             WHERE ch.account_id = $1
               AND (ch.jid = v.raw_j OR ch.jid = v.can_j)
               AND (v.prio >= ch.name_priority OR ch.name IS NULL OR ch.name = '')`, [
                        accountId,
                        namedChats.map((r) => r.rawJid),
                        namedChats.map((r) => r.canonical),
                        namedChats.map((r) => r.name),
                        namedChats.map((r) => r.priority),
                    ]);
                    queryCount++;
                }
            }
        };
        if (existingClient) {
            await run(existingClient);
        }
        else {
            await withTransaction(run);
        }
        invalidateAccountResponseCache(accountId);
    }
    catch (err) {
        logger.error({ err, accountId }, "Error upserting contacts in DB");
    }
    return queryCount;
}
export async function runStartupDatabaseCleanup(accountId) {
    const cutoffTs = Date.now();
    try {
        const accountIds = accountId
            ? [accountId]
            : (await query("SELECT id FROM accounts")).rows.map((r) => r.id);
        logger.info({ accountIds }, "Starting startup database cleanup for technical messages and LID duplicates");
        for (const accId of accountIds) {
            await withTransaction(async (client) => {
                await client.query(`DELETE FROM messages
           WHERE account_id = $1
             AND ts < $2
             AND (text IS NULL OR trim(text) = '')
             AND type NOT IN ('image', 'video', 'audio', 'document', 'sticker')`, [accId, cutoffTs]);
                await client.query(`DELETE FROM messages
           WHERE account_id = $1
             AND ts < $2
             AND type = 'system'
             AND text NOT LIKE '%Missed%call%'
             AND text NOT LIKE '%Conversation started%'`, [accId, cutoffTs]);
                const lidRes = await client.query("SELECT account_id, lid, pn FROM lid_map WHERE account_id = $1", [accId]);
                for (const row of lidRes.rows) {
                    if (row.lid && row.pn) {
                        const cleanLid = row.lid.endsWith("@lid") ? row.lid : `${cleanJidNumber(row.lid)}@lid`;
                        const cleanPn = row.pn.endsWith("@s.whatsapp.net")
                            ? row.pn
                            : `${cleanJidNumber(row.pn)}@s.whatsapp.net`;
                        if (cleanLid !== cleanPn) {
                            await mergeLidChatInternal(client, row.account_id, cleanLid, cleanPn);
                        }
                    }
                }
                await client.query(`DELETE FROM chats
           WHERE account_id = $1
             AND (
               jid = 'status@broadcast'
               OR jid LIKE '%@broadcast'
               OR jid LIKE '%@newsletter'
               OR jid = '0@s.whatsapp.net'
             )`, [accId]);
            });
        }
        logger.info("Startup database cleanup completed successfully");
    }
    catch (err) {
        logger.error({ err }, "Error running database cleanup");
    }
}
// Purge all data safely
export async function purgeAllData() {
    try {
        await withTransaction(async (client) => {
            await client.query("DELETE FROM messages");
            await client.query("DELETE FROM chats");
            await client.query("DELETE FROM contacts");
            await client.query("DELETE FROM lid_map");
            await client.query("DELETE FROM wa_auth_keys");
            await client.query("DELETE FROM accounts");
        });
        clearAllAccountCaches();
        logger.info("Purged all WhatsApp data from PostgreSQL");
    }
    catch (err) {
        logger.error({ err }, "Error purging all data from DB");
    }
}
