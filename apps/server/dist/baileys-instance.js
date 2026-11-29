import { Boom } from "@hapi/boom";
import makeWASocket, { DisconnectReason, fetchLatestBaileysVersion, normalizeMessageContent, WAMessageStubType, proto, downloadMediaMessage, assertMediaContent, } from "@whiskeysockets/baileys";
import QRCode from "qrcode";
import { NamePriority, } from "./types.js";
import { cleanJidNumber, deleteAccount, getAccount, getAccountLookupSnapshot, getChat, getMessages, getMessageById, updateMessageMediaStatus, updateMessageMediaInfo, resolveCanonicalJid, batchSetLidPnMappings, updateChatNameIfUnset, markMessageDeleted, updateMessageText, addMessageReaction, updateChatRead, upsertAccount, updateAccountShowOnline, upsertChat, batchUpsertChats, batchUpsertMessages, upsertContacts, upsertMessage, updateMessageStatus, isChatHistoryComplete, markChatHistoryComplete, resetAllChatHistoryComplete, isRealName, } from "./db.js";
import { withTransaction } from "./pg.js";
import { discardAccountWrites, enqueueAccountWrite, markAccountClosing } from "./write-queue.js";
import { deleteAuthState, hasAuthCreds, usePostgresAuthState } from "./auth-store.js";
import { toMillis } from "./timestamp.js";
import { createBaileysLogger, logger } from "./logger.js";
import { sseManager } from "./sse.js";
function resolveFromLidMap(lidToPn, jid) {
    if (!jid || !jid.endsWith("@lid"))
        return jid;
    const direct = lidToPn.get(jid);
    if (direct)
        return direct;
    const num = cleanJidNumber(jid);
    for (const [k, v] of lidToPn.entries()) {
        if (k.startsWith(num))
            return v;
    }
    return jid;
}
function extractThumbnail(rawThumb) {
    if (!rawThumb)
        return null;
    try {
        const buf = Buffer.isBuffer(rawThumb)
            ? rawThumb
            : rawThumb instanceof Uint8Array
                ? Buffer.from(rawThumb)
                : typeof rawThumb === "string"
                    ? Buffer.from(rawThumb.replace(/^data:image\/[^;]+;base64,/, ""), "base64")
                    : null;
        if (buf && buf.length > 0 && buf.length <= 20 * 1024) {
            return `data:image/jpeg;base64,${buf.toString("base64")}`;
        }
    }
    catch { }
    return null;
}
function bufferToBase64(val) {
    if (!val)
        return undefined;
    if (Buffer.isBuffer(val))
        return val.toString("base64");
    if (val instanceof Uint8Array)
        return Buffer.from(val).toString("base64");
    if (typeof val === "string")
        return val;
    return undefined;
}
function extractMessageInfo(msg, rawKey) {
    if (!msg) {
        return { text: "", type: "text", isMedia: false, isUnsupported: false };
    }
    const content = normalizeMessageContent(msg);
    if (!content) {
        return { text: "", type: "text", isMedia: false, isUnsupported: false };
    }
    // 1. Plain text conversation
    if (content.conversation) {
        return { text: content.conversation, type: "text", isMedia: false, isUnsupported: false };
    }
    // 2. Extended text message (with links, mentions, quotes)
    if (content.extendedTextMessage?.text) {
        return { text: content.extendedTextMessage.text, type: "text", isMedia: false, isUnsupported: false };
    }
    // 3. Image
    if (content.imageMessage) {
        const img = content.imageMessage;
        const caption = img.caption?.trim();
        const mediaInfoJson = JSON.stringify({
            key: rawKey,
            type: "imageMessage",
            raw: {
                url: img.url,
                mimetype: img.mimetype,
                fileSha256: bufferToBase64(img.fileSha256),
                fileLength: img.fileLength ? Number(img.fileLength) : undefined,
                height: img.height,
                width: img.width,
                mediaKey: bufferToBase64(img.mediaKey),
                fileEncSha256: bufferToBase64(img.fileEncSha256),
                directPath: img.directPath,
                caption: img.caption,
            },
        });
        return {
            text: caption || "📷 Photo",
            type: "image",
            isMedia: true,
            isUnsupported: false,
            mediaMime: img.mimetype || "image/jpeg",
            fileSize: img.fileLength ? Number(img.fileLength) : null,
            thumbnail: extractThumbnail(img.jpegThumbnail),
            mediaInfoJson,
        };
    }
    // 4. Video
    if (content.videoMessage) {
        const vid = content.videoMessage;
        const caption = vid.caption?.trim();
        const mediaInfoJson = JSON.stringify({
            key: rawKey,
            type: "videoMessage",
            raw: {
                url: vid.url,
                mimetype: vid.mimetype,
                fileSha256: bufferToBase64(vid.fileSha256),
                fileLength: vid.fileLength ? Number(vid.fileLength) : undefined,
                seconds: vid.seconds,
                mediaKey: bufferToBase64(vid.mediaKey),
                fileEncSha256: bufferToBase64(vid.fileEncSha256),
                directPath: vid.directPath,
                caption: vid.caption,
            },
        });
        return {
            text: caption || "🎥 Video",
            type: "video",
            isMedia: true,
            isUnsupported: false,
            mediaMime: vid.mimetype || "video/mp4",
            fileSize: vid.fileLength ? Number(vid.fileLength) : null,
            duration: vid.seconds ? Number(vid.seconds) : null,
            thumbnail: extractThumbnail(vid.jpegThumbnail),
            mediaInfoJson,
        };
    }
    // 5. Audio / Voice message
    if (content.audioMessage) {
        const aud = content.audioMessage;
        const isPtt = Boolean(aud.ptt);
        const mediaInfoJson = JSON.stringify({
            key: rawKey,
            type: "audioMessage",
            raw: {
                url: aud.url,
                mimetype: aud.mimetype,
                fileSha256: bufferToBase64(aud.fileSha256),
                fileLength: aud.fileLength ? Number(aud.fileLength) : undefined,
                seconds: aud.seconds,
                ptt: aud.ptt,
                mediaKey: bufferToBase64(aud.mediaKey),
                fileEncSha256: bufferToBase64(aud.fileEncSha256),
                directPath: aud.directPath,
            },
        });
        return {
            text: isPtt ? "🎤 Voice message" : "🎵 Audio",
            type: "audio",
            isMedia: true,
            isUnsupported: false,
            mediaMime: aud.mimetype || (isPtt ? "audio/ogg; codecs=opus" : "audio/mpeg"),
            fileSize: aud.fileLength ? Number(aud.fileLength) : null,
            duration: aud.seconds ? Number(aud.seconds) : null,
            mediaInfoJson,
        };
    }
    // 6. Document
    if (content.documentMessage) {
        const doc = content.documentMessage;
        const caption = doc.caption?.trim();
        const fileName = doc.fileName?.trim() || "document";
        const text = caption || (fileName ? `📄 ${fileName}` : "📄 Document");
        const mediaInfoJson = JSON.stringify({
            key: rawKey,
            type: "documentMessage",
            raw: {
                url: doc.url,
                mimetype: doc.mimetype,
                title: doc.title,
                fileSha256: bufferToBase64(doc.fileSha256),
                fileLength: doc.fileLength ? Number(doc.fileLength) : undefined,
                fileName: doc.fileName,
                mediaKey: bufferToBase64(doc.mediaKey),
                fileEncSha256: bufferToBase64(doc.fileEncSha256),
                directPath: doc.directPath,
                caption: doc.caption,
            },
        });
        return {
            text,
            type: "document",
            isMedia: true,
            isUnsupported: false,
            mediaMime: doc.mimetype || "application/octet-stream",
            fileSize: doc.fileLength ? Number(doc.fileLength) : null,
            fileName,
            thumbnail: extractThumbnail(doc.jpegThumbnail),
            mediaInfoJson,
        };
    }
    // 7. Sticker
    if (content.stickerMessage) {
        const stk = content.stickerMessage;
        const mediaInfoJson = JSON.stringify({
            key: rawKey,
            type: "stickerMessage",
            raw: {
                url: stk.url,
                mimetype: stk.mimetype,
                fileSha256: bufferToBase64(stk.fileSha256),
                fileLength: stk.fileLength ? Number(stk.fileLength) : undefined,
                mediaKey: bufferToBase64(stk.mediaKey),
                fileEncSha256: bufferToBase64(stk.fileEncSha256),
                directPath: stk.directPath,
            },
        });
        return {
            text: "Sticker",
            type: "sticker",
            isMedia: true,
            isUnsupported: false,
            mediaMime: stk.mimetype || "image/webp",
            fileSize: stk.fileLength ? Number(stk.fileLength) : null,
            mediaInfoJson,
        };
    }
    // 8. Contact card
    if (content.contactMessage?.displayName) {
        return {
            text: `👤 ${content.contactMessage.displayName}`,
            type: "text",
            isMedia: false,
            isUnsupported: false,
        };
    }
    // 9. Contacts array
    if (content.contactsArrayMessage) {
        return {
            text: "👥 Contacts",
            type: "text",
            isMedia: false,
            isUnsupported: false,
        };
    }
    // 10. Location
    if (content.locationMessage) {
        return {
            text: "📍 Location",
            type: "text",
            isMedia: false,
            isUnsupported: false,
        };
    }
    // 11. Check for unsupported messages vs purely technical wrapper keys
    const technicalKeys = new Set([
        "messageContextInfo",
        "senderKeyDistributionMessage",
        "protocolMessage",
        "reactionMessage",
        "clientCheckMessage",
        "emptyMessage",
        "deviceSentMessage",
    ]);
    const realKeys = Object.keys(content).filter((k) => !technicalKeys.has(k));
    if (realKeys.length > 0) {
        return {
            text: "Unsupported message",
            type: "unsupported",
            isMedia: false,
            isUnsupported: true,
        };
    }
    return { text: "", type: "text", isMedia: false, isUnsupported: false };
}
export class BaileysInstance {
    id;
    status = "idle";
    sock = null;
    // Track active QR Data URL
    currentQR = null;
    // Single in-flight connect promise (lock)
    connectPromise = null;
    // Single reconnect timer
    reconnectTimer = null;
    // Exponential backoff attempt counter
    retryCount = 0;
    // Active pending sync timeouts per chat
    pendingSyncTimers = new Map();
    // In-flight sync chat JIDs
    inFlightSyncs = new Set();
    // Per-chat cooldown timestamp (30s)
    lastSyncTime = new Map();
    // Map of peerDataRequestSessionId -> { chatJid: string, timer: NodeJS.Timeout, trigger: "auto_open" | "user" }
    pendingHistoryRequests = new Map();
    // In-flight sync triggers
    syncTriggers = new Map();
    // History chunk order counter
    historyChunkOrder = 0;
    // Active chat tracked per client tab (clientId -> canonicalJid)
    activeChatsByClient = new Map();
    // Visible browser tabs for this account
    visibleClients = new Set();
    // Debounced timer for sending "unavailable" when all visible tabs hide/close
    unavailableTimer = null;
    // Current presence state sent to WhatsApp ("available" | "unavailable" | null)
    currentOnlineState = null;
    // Message IDs received live via messages.upsert(type="notify") so we never send read receipts for history/append
    liveNotifyMsgIds = new Set();
    // Closing flag to stop all new work and ghost writes during unlink/delete/purge
    isClosing = false;
    // Timestamp when account was linked (used for 60s post-link avatar/background sync grace)
    linkedAt = 0;
    constructor(id, initialStatus = "idle") {
        this.id = id;
        this.status = initialStatus === "unlinked" ? "unlinked" : "idle";
    }
    async hasCreds() {
        try {
            return await hasAuthCreds(this.id);
        }
        catch {
            return false;
        }
    }
    isOpen() {
        return Boolean(this.sock && this.status === "open");
    }
    getCurrentQR() {
        return this.currentQR;
    }
    async waitForOpen(timeoutMs = 10000) {
        if (this.sock && this.status === "open")
            return true;
        const startTime = Date.now();
        return new Promise((resolve) => {
            const interval = setInterval(() => {
                if (this.sock && this.status === "open") {
                    clearInterval(interval);
                    resolve(true);
                }
                else if (Date.now() - startTime >= timeoutMs) {
                    clearInterval(interval);
                    resolve(false);
                }
            }, 150);
        });
    }
    clearReconnectTimer() {
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
    }
    async setStatus(status, qr) {
        this.status = status;
        this.currentQR = qr !== undefined ? qr : null;
        await upsertAccount({
            id: this.id,
            status,
            qr: this.currentQR,
        });
        const updated = await getAccount(this.id);
        if (updated) {
            sseManager.broadcast({
                type: "account:update",
                accountId: this.id,
                data: updated,
            });
        }
    }
    // Teardown the existing socket completely before making a new one
    cleanupSocket() {
        this.clearReconnectTimer();
        if (this.unavailableTimer) {
            clearTimeout(this.unavailableTimer);
            this.unavailableTimer = null;
        }
        if (this.sock) {
            if (this.currentOnlineState === "available" && this.status === "open") {
                this.sock.sendPresenceUpdate("unavailable").catch(() => { });
            }
            this.currentOnlineState = null;
            try {
                this.sock.ev.removeAllListeners("connection.update");
                this.sock.ev.removeAllListeners("creds.update");
                this.sock.ev.removeAllListeners("messages.upsert");
                this.sock.ev.removeAllListeners("messages.update");
                this.sock.ev.removeAllListeners("messages.delete");
                this.sock.ev.removeAllListeners("messaging-history.set");
                this.sock.ev.removeAllListeners("chats.upsert");
                this.sock.ev.removeAllListeners("chats.update");
                this.sock.ev.removeAllListeners("contacts.upsert");
                this.sock.ev.removeAllListeners("contacts.update");
                this.sock.ev.removeAllListeners("lid-mapping.update");
                this.sock.ev.removeAllListeners("presence.update");
                this.sock.ev.removeAllListeners("call");
                void this.sock.end(undefined);
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Error ending Baileys socket");
            }
            this.sock = null;
        }
    }
    markClosingAndTeardown() {
        this.isClosing = true;
        markAccountClosing(this.id, true);
        this.clearReconnectTimer();
        for (const timer of this.pendingSyncTimers.values())
            clearTimeout(timer);
        this.pendingSyncTimers.clear();
        this.inFlightSyncs.clear();
        this.lastSyncTime.clear();
        this.pendingHistoryRequests.clear();
        this.syncTriggers.clear();
        this.cleanupSocket();
    }
    // Connect action: Never deletes data on connect; default forceNewQR=false
    async connect(options = {}) {
        if (this.isClosing) {
            return (await getAccount(this.id)) || {
                id: this.id,
                name: "WhatsApp",
                status: "unlinked",
                uiStatus: "disconnected",
                createdAt: Date.now(),
                updatedAt: Date.now(),
            };
        }
        const reason = options.reason || "manual";
        logger.info({ accountId: this.id, reason, forceNewQR: Boolean(options.forceNewQR) }, `connect attempt account=${this.id} reason=${reason}`);
        if (!options.forceNewQR && this.sock && this.status === "open") {
            logger.info({ accountId: this.id, reason }, `connect skipped: socket already open account=${this.id} reason=${reason}`);
            const acc = await getAccount(this.id);
            if (acc)
                return acc;
        }
        if (this.connectPromise) {
            logger.info({ accountId: this.id, reason }, `connect call coalesced onto in-flight promise account=${this.id} reason=${reason}`);
            return this.connectPromise;
        }
        this.clearReconnectTimer();
        if (options.forceNewQR) {
            this.retryCount = 0;
        }
        this.connectPromise = this.doConnect(Boolean(options.forceNewQR)).finally(() => {
            this.connectPromise = null;
        });
        return this.connectPromise;
    }
    async doConnect(forceNewQR) {
        const credsExist = await hasAuthCreds(this.id);
        if (forceNewQR && credsExist) {
            try {
                await deleteAuthState(this.id);
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Failed to clear credentials for forceNewQR");
            }
        }
        // Fully end old socket
        this.cleanupSocket();
        await this.setStatus("connecting", null);
        // Get or initialize stable browser identity
        const account = await getAccount(this.id);
        let browserTuple = ["Gluuu", "Chrome", "1.0.0"];
        if (account?.browserDesc) {
            try {
                const parsed = JSON.parse(account.browserDesc);
                if (Array.isArray(parsed) && parsed.length === 3) {
                    browserTuple = parsed;
                }
            }
            catch { }
        }
        else {
            await upsertAccount({
                id: this.id,
                browserDesc: JSON.stringify(browserTuple),
            });
        }
        const { state, saveCreds } = await usePostgresAuthState(this.id);
        const { version } = await fetchLatestBaileysVersion();
        const sock = makeWASocket({
            version,
            logger: createBaileysLogger(this.id),
            printQRInTerminal: false,
            auth: state,
            browser: browserTuple,
            markOnlineOnConnect: false, // Phase 5: do not mark online on connect
            syncFullHistory: false, // Lazy per-chat history
            connectTimeoutMs: 60000,
            defaultQueryTimeoutMs: 60000,
            keepAliveIntervalMs: 25000,
            emitOwnEvents: true,
            generateHighQualityLinkPreview: false,
        });
        this.sock = sock;
        sock.ev.on("creds.update", async () => {
            try {
                await saveCreds();
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Unhandled error in creds.update");
            }
        });
        sock.ev.on("connection.update", async (update) => {
            try {
                const { connection, lastDisconnect, qr } = update;
                if (qr) {
                    try {
                        const qrDataUrl = await QRCode.toDataURL(qr, { margin: 1, width: 256 });
                        await this.setStatus("qr", qrDataUrl);
                        logger.info({ accountId: this.id }, "WhatsApp QR code generated");
                    }
                    catch (err) {
                        logger.error({ err, accountId: this.id }, "Failed to generate QR data URL");
                    }
                }
                if (connection === "open") {
                    this.retryCount = 0;
                    this.clearReconnectTimer();
                    // If this was a new link via QR code scan, reset history_complete flags and set 60s grace window
                    if (this.currentQR !== null) {
                        this.linkedAt = Date.now();
                        await resetAllChatHistoryComplete(this.id);
                        this.inFlightSyncs.clear();
                        this.lastSyncTime.clear();
                        this.pendingHistoryRequests.clear();
                        for (const timer of this.pendingSyncTimers.values())
                            clearTimeout(timer);
                        this.pendingSyncTimers.clear();
                    }
                    const user = sock.user;
                    const phoneNum = user?.id ? cleanJidNumber(user.id) : undefined;
                    const profileName = user?.name || undefined;
                    await upsertAccount({
                        id: this.id,
                        status: "open",
                        phoneNumber: phoneNum,
                        profileName,
                        qr: null,
                    });
                    this.status = "open";
                    const updated = await getAccount(this.id);
                    if (updated) {
                        sseManager.broadcast({
                            type: "account:update",
                            accountId: this.id,
                            data: updated,
                        });
                    }
                    logger.info({ accountId: this.id, phone: phoneNum, name: profileName }, "WhatsApp connection opened successfully");
                }
                if (connection === "close") {
                    const error = lastDisconnect?.error;
                    const statusCode = error?.output?.statusCode;
                    const message = error?.message || "Unknown close reason";
                    const currentState = this.status;
                    logger.info({ accountId: this.id, statusCode, message, state: currentState }, `connection closed code=${statusCode || "unknown"} reason=${message} state=${currentState}`);
                    await this.handleConnectionClose(statusCode);
                }
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Unhandled error in connection.update");
            }
        });
        // Ingest and persist contacts in real-time
        sock.ev.on("contacts.upsert", async (newContacts) => {
            try {
                await enqueueAccountWrite(this.id, "high", () => this.processContacts(newContacts));
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Unhandled error in contacts.upsert");
            }
        });
        sock.ev.on("contacts.update", async (updates) => {
            try {
                const list = updates;
                await enqueueAccountWrite(this.id, "high", () => this.processContacts(list));
                const { lidToPn } = await getAccountLookupSnapshot(this.id);
                for (const u of list) {
                    if (u.id && "imgUrl" in u && u.imgUrl !== undefined) {
                        const canonicalJid = resolveFromLidMap(lidToPn, u.id);
                        sseManager.broadcast({
                            type: "avatar:update",
                            accountId: this.id,
                            data: { jid: canonicalJid },
                        });
                    }
                }
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Unhandled error in contacts.update");
            }
        });
        // Handle History Sync (messaging-history.set)
        sock.ev.on("messaging-history.set", async ({ chats, contacts, messages, lidPnMappings, syncType, peerDataRequestSessionId }) => {
            try {
                const chunkOrder = ++this.historyChunkOrder;
                const startMs = Date.now();
                logger.info({
                    accountId: this.id,
                    syncType,
                    chunkOrder,
                    chatsCount: chats?.length || 0,
                    contactsCount: contacts?.length || 0,
                    messagesCount: messages?.length || 0,
                    peerDataRequestSessionId,
                }, `[HistorySync Chunk #${chunkOrder}] (syncType=${syncType}, chunkOrder=${chunkOrder}, chatsCount=${chats?.length || 0}, contactsCount=${contacts?.length || 0}, messagesCount=${messages?.length || 0})`);
                const isHistorySyncOnDemand = syncType === proto.HistorySync.HistorySyncType.ON_DEMAND ||
                    Boolean(peerDataRequestSessionId) ||
                    this.inFlightSyncs.size > 0;
                // Collect all LID -> PN mappings from lidPnMappings and chat pnJid fields
                const allLidMappings = [];
                if (Array.isArray(lidPnMappings)) {
                    for (const m of lidPnMappings) {
                        if (m.lid && m.pn) {
                            allLidMappings.push({ lid: m.lid, pn: m.pn });
                        }
                    }
                }
                if (Array.isArray(chats)) {
                    for (const c of chats) {
                        const extC = c;
                        if (c.id?.endsWith("@lid") && extC.pnJid) {
                            allLidMappings.push({ lid: c.id, pn: extC.pnJid });
                        }
                    }
                }
                let targetChatJid = null;
                let requestTimer = null;
                let newMessagesForChat = 0;
                const queuePriority = isHistorySyncOnDemand ? "high" : "low";
                await enqueueAccountWrite(this.id, queuePriority, async () => {
                    let totalQueries = 0;
                    let chatsWrittenCount = 0;
                    let messagesWrittenCount = 0;
                    await withTransaction(async (client) => {
                        const chunkChatJids = new Set();
                        if (Array.isArray(chats)) {
                            for (const c of chats) {
                                if (c.id)
                                    chunkChatJids.add(c.id);
                                const extC = c;
                                if (extC.pnJid)
                                    chunkChatJids.add(extC.pnJid);
                            }
                        }
                        if (Array.isArray(messages)) {
                            for (const m of messages) {
                                if (m.key?.remoteJid)
                                    chunkChatJids.add(m.key.remoteJid);
                            }
                        }
                        // 1. Batch LID/PN mappings in one transaction (only for existing/chunk chats)
                        if (allLidMappings.length > 0) {
                            totalQueries += await batchSetLidPnMappings(this.id, allLidMappings, client, chunkChatJids);
                        }
                        // 2. Single snapshot of lid_map + contacts (2 queries)
                        const { lidToPn, contactMap } = await getAccountLookupSnapshot(this.id, client);
                        totalQueries += 2;
                        // Match ON_DEMAND target chat using in-memory lidToPn
                        if (peerDataRequestSessionId && this.pendingHistoryRequests.has(peerDataRequestSessionId)) {
                            const req = this.pendingHistoryRequests.get(peerDataRequestSessionId);
                            targetChatJid = req.chatJid;
                            requestTimer = req.timer;
                            this.pendingHistoryRequests.delete(peerDataRequestSessionId);
                        }
                        if (!targetChatJid && Array.isArray(messages) && messages.length > 0) {
                            for (const m of messages) {
                                if (m.key?.remoteJid) {
                                    const canonical = resolveFromLidMap(lidToPn, m.key.remoteJid);
                                    if (this.inFlightSyncs.has(canonical)) {
                                        targetChatJid = canonical;
                                        requestTimer = this.pendingSyncTimers.get(canonical) || null;
                                        break;
                                    }
                                }
                            }
                        }
                        if (!targetChatJid) {
                            if (this.pendingHistoryRequests.size === 1) {
                                const [soleReqId, soleReq] = this.pendingHistoryRequests.entries().next().value;
                                targetChatJid = soleReq.chatJid;
                                requestTimer = soleReq.timer;
                                this.pendingHistoryRequests.delete(soleReqId);
                            }
                            else if (this.inFlightSyncs.size === 1) {
                                targetChatJid = this.inFlightSyncs.values().next().value;
                                requestTimer = this.pendingSyncTimers.get(targetChatJid) || null;
                            }
                        }
                        // 3. Batch contacts upsert (only contacts belonging to existing/chunk chats; others buffered in memory)
                        if (Array.isArray(contacts) && contacts.length > 0) {
                            const parsedContacts = this.parseContactsList(contacts, lidToPn);
                            if (parsedContacts.length > 0) {
                                totalQueries += await upsertContacts(this.id, parsedContacts, client, lidToPn, chunkChatJids);
                                for (const pc of parsedContacts) {
                                    if (pc.name && isRealName(pc.name)) {
                                        const prev = contactMap.get(pc.jid);
                                        const prio = pc.namePriority ?? NamePriority.CONTACT_NAME;
                                        if (!prev || prio >= prev.namePriority) {
                                            contactMap.set(pc.jid, { name: pc.name, namePriority: prio });
                                        }
                                    }
                                }
                            }
                        }
                        // 4. Batch chats upsert
                        if (Array.isArray(chats) && chats.length > 0) {
                            const chatsToUpsert = [];
                            for (const c of chats) {
                                if (!c.id || c.id === "status@broadcast" || c.id.endsWith("@broadcast") || c.id.endsWith("@newsletter"))
                                    continue;
                                const rawClean = cleanJidNumber(c.id);
                                const isGroup = c.id.endsWith("@g.us");
                                if (!isGroup && (rawClean === "0" || rawClean.length < 7 || c.id === "0@s.whatsapp.net"))
                                    continue;
                                const extC = c;
                                const canonicalJid = resolveFromLidMap(lidToPn, c.id);
                                const cleanNum = cleanJidNumber(canonicalJid);
                                const isCanonicalLid = canonicalJid.endsWith("@lid");
                                const ts = toMillis(extC.conversationTimestamp ||
                                    extC.lastMsgTimestamp ||
                                    extC.lastMessageRecvTimestamp);
                                let preview = "";
                                let lastMsgKey = null;
                                if (Array.isArray(c.messages) && c.messages.length > 0) {
                                    const firstMsg = c.messages[0];
                                    const info = extractMessageInfo(firstMsg.message?.message);
                                    preview = info.text || "";
                                    lastMsgKey = firstMsg.message?.key;
                                }
                                const pinnedTs = toMillis(extC.pinned);
                                const isPinned = (pinnedTs && pinnedTs > 0) ? pinnedTs : (extC.pinned ? 1 : 0);
                                const contactRow = contactMap.get(canonicalJid);
                                let chosenName = null;
                                let namePriority = NamePriority.UNKNOWN;
                                if (contactRow?.name && isRealName(contactRow.name)) {
                                    chosenName = contactRow.name;
                                    namePriority = contactRow.namePriority || NamePriority.CONTACT_NAME;
                                }
                                else if (c.name && isRealName(c.name)) {
                                    chosenName = c.name.trim();
                                    namePriority = NamePriority.CHAT_NAME;
                                }
                                else if (extC.displayName && isRealName(extC.displayName)) {
                                    chosenName = extC.displayName.trim();
                                    namePriority = NamePriority.CHAT_NAME;
                                }
                                const phoneNumber = isGroup ? "Group" : isCanonicalLid ? undefined : `+${cleanNum}`;
                                chatsToUpsert.push({
                                    jid: canonicalJid,
                                    name: chosenName || (isGroup ? "Group Chat" : ""),
                                    namePriority,
                                    phoneNumber,
                                    lastMessage: preview,
                                    timestamp: ts,
                                    pinned: isPinned,
                                    unreadCount: typeof c.unreadCount === "number" ? c.unreadCount : 0,
                                    lastMessageKey: lastMsgKey,
                                });
                            }
                            if (chatsToUpsert.length > 0) {
                                totalQueries += await batchUpsertChats(this.id, chatsToUpsert, NamePriority.UNKNOWN, client, lidToPn);
                                chatsWrittenCount += chatsToUpsert.length;
                            }
                        }
                        // 5. Batch messages upsert (capped at latest 50 per chat for initial sync)
                        if (Array.isArray(messages) && messages.length > 0) {
                            let selectedMsgs;
                            if (!isHistorySyncOnDemand) {
                                const msgsByChat = new Map();
                                for (const m of messages) {
                                    if (!m.key?.remoteJid)
                                        continue;
                                    const canonical = resolveFromLidMap(lidToPn, m.key.remoteJid);
                                    let list = msgsByChat.get(canonical);
                                    if (!list) {
                                        list = [];
                                        msgsByChat.set(canonical, list);
                                    }
                                    list.push(m);
                                }
                                selectedMsgs = [];
                                for (const chatMsgs of msgsByChat.values()) {
                                    chatMsgs.sort((a, b) => {
                                        const tsA = toMillis(a.messageTimestamp) ?? 0;
                                        const tsB = toMillis(b.messageTimestamp) ?? 0;
                                        return tsB - tsA;
                                    });
                                    selectedMsgs.push(...chatMsgs.slice(0, 50));
                                }
                            }
                            else {
                                selectedMsgs = messages;
                                for (const m of messages) {
                                    if (targetChatJid && m.key?.remoteJid) {
                                        const msgChat = resolveFromLidMap(lidToPn, m.key.remoteJid);
                                        if (msgChat === targetChatJid)
                                            newMessagesForChat++;
                                    }
                                    else if (!targetChatJid) {
                                        newMessagesForChat++;
                                    }
                                }
                            }
                            const batchResult = await this.buildMessageBatch(selectedMsgs, lidToPn);
                            if (batchResult.missingTsCount > 0) {
                                logger.warn({ accountId: this.id, chunkOrder, missingTsCount: batchResult.missingTsCount }, `[HistorySync Chunk #${chunkOrder}] ${batchResult.missingTsCount} history messages lacked messageTimestamp (stored with ts=null)`);
                            }
                            if (batchResult.msgsToUpsert.length > 0) {
                                totalQueries += await batchUpsertMessages(this.id, batchResult.msgsToUpsert, client, lidToPn);
                                messagesWrittenCount += batchResult.msgsToUpsert.length;
                            }
                            if (batchResult.chatsToUpdate.length > 0) {
                                totalQueries += await batchUpsertChats(this.id, batchResult.chatsToUpdate, NamePriority.UNKNOWN, client, lidToPn);
                            }
                            for (const op of batchResult.sideOps) {
                                await op();
                                totalQueries++;
                            }
                        }
                    });
                    const elapsedMs = Date.now() - startMs;
                    const chatsReceived = chats?.length || 0;
                    const messagesReceived = messages?.length || 0;
                    logger.info({
                        accountId: this.id,
                        chunkOrder,
                        queries: totalQueries,
                        elapsedMs,
                        lidMappings: allLidMappings.length,
                        contactsCount: contacts?.length || 0,
                        chatsReceived,
                        chatsWritten: chatsWrittenCount,
                        messagesReceived,
                        messagesWritten: messagesWrittenCount,
                    }, `[HistorySync Chunk #${chunkOrder}] Batch ingest complete: chatsReceived=${chatsReceived}, chatsWritten=${chatsWrittenCount}, messagesReceived=${messagesReceived}, messagesWritten=${messagesWrittenCount}, queries=${totalQueries}, elapsedMs=${elapsedMs}`);
                });
                if (Array.isArray(contacts) && contacts.length > 0) {
                    sseManager.broadcast({
                        type: "contacts:update",
                        accountId: this.id,
                        data: { timestamp: Date.now() },
                    });
                }
                if ((Array.isArray(chats) && chats.length > 0) || (Array.isArray(contacts) && contacts.length > 0)) {
                    sseManager.broadcast({
                        type: "chats:update",
                        accountId: this.id,
                        data: { timestamp: Date.now(), isHistorySync: !isHistorySyncOnDemand },
                    });
                }
                // Resolve ON_DEMAND history sync for the specific target chat
                if (isHistorySyncOnDemand && targetChatJid) {
                    if (requestTimer) {
                        clearTimeout(requestTimer);
                    }
                    this.pendingSyncTimers.delete(targetChatJid);
                    this.inFlightSyncs.delete(targetChatJid);
                    this.syncTriggers.delete(targetChatJid);
                    let historyComplete = false;
                    if (newMessagesForChat < 50) {
                        await markChatHistoryComplete(this.id, targetChatJid);
                        historyComplete = true;
                    }
                    else {
                        historyComplete = await isChatHistoryComplete(this.id, targetChatJid);
                    }
                    logger.info({
                        accountId: this.id,
                        targetChatJid,
                        newMessages: newMessagesForChat,
                        historyComplete,
                    }, "ON_DEMAND history sync resolved");
                    sseManager.broadcast({
                        type: "sync:done",
                        accountId: this.id,
                        data: {
                            chatJid: targetChatJid,
                            newMessages: newMessagesForChat,
                            historyComplete,
                        },
                    });
                }
                else if (isHistorySyncOnDemand && !targetChatJid) {
                    logger.warn({ accountId: this.id, peerDataRequestSessionId, messagesCount: messages?.length || 0 }, "Received ON_DEMAND history sync but could not determine target chat with certainty; skipping completion marking");
                }
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Unhandled error in messaging-history.set");
            }
        });
        // Real-time chat modifications
        sock.ev.on("chats.upsert", async (newChats) => {
            try {
                await enqueueAccountWrite(this.id, "high", async () => {
                    const mappings = [];
                    for (const c of newChats) {
                        const extC = c;
                        if (c.id?.endsWith("@lid") && extC.pnJid) {
                            mappings.push({ lid: c.id, pn: extC.pnJid });
                        }
                    }
                    await withTransaction(async (client) => {
                        if (mappings.length > 0) {
                            await batchSetLidPnMappings(this.id, mappings, client);
                        }
                        const { lidToPn, contactMap } = await getAccountLookupSnapshot(this.id, client);
                        const chatsToUpsert = [];
                        for (const c of newChats) {
                            if (!c.id || c.id === "status@broadcast" || c.id.endsWith("@broadcast") || c.id.endsWith("@newsletter"))
                                continue;
                            const rawClean = cleanJidNumber(c.id);
                            const isGroup = c.id.endsWith("@g.us");
                            if (!isGroup && (rawClean === "0" || rawClean.length < 7 || c.id === "0@s.whatsapp.net"))
                                continue;
                            const extC = c;
                            const canonicalJid = resolveFromLidMap(lidToPn, c.id);
                            const cleanNum = cleanJidNumber(canonicalJid);
                            const isCanonicalLid = canonicalJid.endsWith("@lid");
                            const ts = toMillis(extC.conversationTimestamp ||
                                extC.lastMsgTimestamp ||
                                extC.lastMessageRecvTimestamp);
                            let preview = "";
                            let lastMsgKey = null;
                            if (Array.isArray(c.messages) && c.messages.length > 0) {
                                const firstMsg = c.messages[0];
                                const info = extractMessageInfo(firstMsg.message?.message);
                                preview = info.text || "";
                                lastMsgKey = firstMsg.message?.key;
                            }
                            const pinnedTs = toMillis(extC.pinned);
                            const isPinned = (pinnedTs && pinnedTs > 0) ? pinnedTs : (extC.pinned ? 1 : 0);
                            const contactRow = contactMap.get(canonicalJid);
                            let chosenName = null;
                            let namePriority = NamePriority.UNKNOWN;
                            if (contactRow?.name && isRealName(contactRow.name)) {
                                chosenName = contactRow.name;
                                namePriority = contactRow.namePriority || NamePriority.CONTACT_NAME;
                            }
                            else if (c.name && isRealName(c.name)) {
                                chosenName = c.name.trim();
                                namePriority = NamePriority.CHAT_NAME;
                            }
                            else if (extC.displayName && isRealName(extC.displayName)) {
                                chosenName = extC.displayName.trim();
                                namePriority = NamePriority.CHAT_NAME;
                            }
                            const phoneNumber = isGroup ? "Group" : isCanonicalLid ? undefined : `+${cleanNum}`;
                            chatsToUpsert.push({
                                jid: canonicalJid,
                                name: chosenName || (isGroup ? "Group Chat" : ""),
                                namePriority,
                                phoneNumber,
                                lastMessage: preview,
                                timestamp: ts,
                                pinned: isPinned,
                                unreadCount: typeof c.unreadCount === "number" ? c.unreadCount : 0,
                                lastMessageKey: lastMsgKey,
                            });
                        }
                        if (chatsToUpsert.length > 0) {
                            await batchUpsertChats(this.id, chatsToUpsert, NamePriority.UNKNOWN, client, lidToPn);
                        }
                    });
                });
                sseManager.broadcast({
                    type: "chats:update",
                    accountId: this.id,
                    data: { timestamp: Date.now() },
                });
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Unhandled error in chats.upsert");
            }
        });
        sock.ev.on("chats.update", async (updates) => {
            try {
                await enqueueAccountWrite(this.id, "high", async () => {
                    for (const u of updates) {
                        if (!u.id || u.id === "status@broadcast" || u.id.endsWith("@broadcast") || u.id.endsWith("@newsletter"))
                            continue;
                        const canonicalJid = await resolveCanonicalJid(this.id, u.id);
                        const existing = await getChat(this.id, canonicalJid);
                        if (existing) {
                            if (typeof u.unreadCount === "number") {
                                existing.unreadCount = u.unreadCount;
                            }
                            if (u.conversationTimestamp) {
                                const rawTs = toMillis(u.conversationTimestamp);
                                if (rawTs !== null) {
                                    if (existing.timestamp === null || rawTs > existing.timestamp) {
                                        existing.timestamp = rawTs;
                                    }
                                }
                            }
                            const rawPin = u.pinned;
                            if (rawPin !== undefined) {
                                const pinTs = toMillis(rawPin);
                                existing.pinned = (pinTs && pinTs > 0) ? pinTs : (rawPin ? 1 : 0);
                            }
                            await upsertChat(this.id, existing);
                        }
                    }
                });
                sseManager.broadcast({
                    type: "chats:update",
                    accountId: this.id,
                    data: { timestamp: Date.now() },
                });
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Unhandled error in chats.update");
            }
        });
        // Real-time LID mappings (micro-batched on high-priority queue)
        let pendingLidBatch = [];
        let lidBatchTimer = null;
        sock.ev.on("lid-mapping.update", async (mapping) => {
            try {
                if (mapping?.lid && mapping?.pn) {
                    pendingLidBatch.push({ lid: mapping.lid, pn: mapping.pn });
                    if (!lidBatchTimer) {
                        lidBatchTimer = setTimeout(() => {
                            const batch = pendingLidBatch;
                            pendingLidBatch = [];
                            lidBatchTimer = null;
                            void enqueueAccountWrite(this.id, "high", () => batchSetLidPnMappings(this.id, batch)).catch((err) => {
                                logger.error({ err, accountId: this.id }, "Failed flushing lid-mapping.update batch");
                            });
                        }, 50);
                    }
                }
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Unhandled error in lid-mapping.update");
            }
        });
        // Real-time & incoming messages (high-priority serialized write)
        sock.ev.on("messages.upsert", async ({ messages, type }) => {
            try {
                await enqueueAccountWrite(this.id, "high", async () => {
                    for (const m of messages) {
                        await this.processMessage(m, "upsert", type);
                    }
                });
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Unhandled error in messages.upsert");
            }
        });
        // Message deletions (delete for everyone / deleted)
        sock.ev.on("messages.delete", async (item) => {
            try {
                if ("keys" in item && Array.isArray(item.keys)) {
                    await enqueueAccountWrite(this.id, "high", async () => {
                        for (const k of item.keys) {
                            if (!k.remoteJid || !k.id)
                                continue;
                            const canonical = await resolveCanonicalJid(this.id, k.remoteJid);
                            await markMessageDeleted(this.id, canonical, k.id);
                            sseManager.broadcast({
                                type: "message:update",
                                accountId: this.id,
                                data: {
                                    chatJid: canonical,
                                    messageId: k.id,
                                    status: "deleted",
                                    text: "This message was deleted",
                                },
                            });
                        }
                    });
                }
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Unhandled error in messages.delete");
            }
        });
        // Message status receipt updates (sent -> delivered -> read)
        sock.ev.on("messages.update", async (updates) => {
            try {
                await enqueueAccountWrite(this.id, "high", async () => {
                    for (const u of updates) {
                        if (!u.key.remoteJid || !u.key.id)
                            continue;
                        const canonicalJid = await resolveCanonicalJid(this.id, u.key.remoteJid);
                        const rawStatus = u.update.status;
                        let mappedStatus = null;
                        if (rawStatus === 3)
                            mappedStatus = "delivered";
                        if (rawStatus === 4)
                            mappedStatus = "read";
                        if (rawStatus === 5)
                            mappedStatus = "read";
                        if (mappedStatus) {
                            await updateMessageStatus(this.id, canonicalJid, u.key.id, mappedStatus);
                            sseManager.broadcast({
                                type: "message:update",
                                accountId: this.id,
                                data: {
                                    chatJid: canonicalJid,
                                    messageId: u.key.id,
                                    status: mappedStatus,
                                },
                            });
                        }
                    }
                });
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Unhandled error in messages.update");
            }
        });
        // Real-time contact presence updates
        sock.ev.on("presence.update", async ({ id: fromJid, presences }) => {
            try {
                if (!presences)
                    return;
                const canonicalJid = await resolveCanonicalJid(this.id, fromJid);
                for (const [, presenceInfo] of Object.entries(presences)) {
                    const isComposing = presenceInfo?.lastKnownPresence === "composing";
                    sseManager.broadcast({
                        type: "presence:update",
                        accountId: this.id,
                        data: {
                            chatJid: canonicalJid,
                            isTyping: isComposing,
                        },
                    });
                }
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Unhandled error in presence.update");
            }
        });
        // Missed calls handling
        sock.ev.on("call", async (calls) => {
            try {
                for (const c of calls) {
                    if (c.status === "offer") {
                        const canonicalJid = await resolveCanonicalJid(this.id, c.from);
                        const isVideo = Boolean(c.isVideo);
                        const callText = isVideo ? "📹 Missed video call" : "📞 Missed voice call";
                        const sysMsg = {
                            id: `call_${c.id || Date.now()}`,
                            chatJid: canonicalJid,
                            fromMe: false,
                            sender: "WhatsApp",
                            text: callText,
                            type: "system",
                            status: "read",
                            timestamp: Date.now(),
                        };
                        const { isNew } = await enqueueAccountWrite(this.id, "high", () => upsertMessage(this.id, sysMsg));
                        if (isNew) {
                            sseManager.broadcast({
                                type: "message:new",
                                accountId: this.id,
                                data: {
                                    message: sysMsg,
                                    chatJid: canonicalJid,
                                },
                            });
                        }
                    }
                }
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Unhandled error in call event");
            }
        });
        return (await getAccount(this.id));
    }
    parseContactsList(contacts, lidToPn) {
        const parsedContacts = [];
        for (const c of contacts) {
            if (!c.id)
                continue;
            if (c.id === "status@broadcast" || c.id.endsWith("@broadcast") || c.id.endsWith("@newsletter")) {
                continue;
            }
            const rawClean = cleanJidNumber(c.id);
            const isGroup = c.id.endsWith("@g.us");
            if (!isGroup && (rawClean === "0" || rawClean.length < 7 || c.id === "0@s.whatsapp.net")) {
                continue;
            }
            const canonicalJid = resolveFromLidMap(lidToPn, c.id);
            const cleanNum = cleanJidNumber(canonicalJid);
            const isCanonicalLid = canonicalJid.endsWith("@lid");
            let chosenName = null;
            let namePriority = NamePriority.UNKNOWN;
            if (c.name && isRealName(c.name)) {
                chosenName = c.name.trim();
                namePriority = NamePriority.CONTACT_NAME;
            }
            else if (c.verifiedName && isRealName(c.verifiedName)) {
                chosenName = c.verifiedName.trim();
                namePriority = NamePriority.VERIFIED_NAME;
            }
            else if (c.notify && isRealName(c.notify)) {
                chosenName = c.notify.trim();
                namePriority = NamePriority.PUSH_NAME;
            }
            const phoneNumber = isGroup ? "Group" : isCanonicalLid ? undefined : `+${cleanNum}`;
            parsedContacts.push({
                jid: canonicalJid,
                name: chosenName || "",
                namePriority,
                phoneNumber,
                isGroup,
            });
        }
        return parsedContacts;
    }
    async processContacts(contacts) {
        if (!Array.isArray(contacts) || contacts.length === 0)
            return;
        const { lidToPn } = await getAccountLookupSnapshot(this.id);
        const parsedContacts = this.parseContactsList(contacts, lidToPn);
        if (parsedContacts.length > 0) {
            await upsertContacts(this.id, parsedContacts, undefined, lidToPn);
            sseManager.broadcast({
                type: "contacts:update",
                accountId: this.id,
                data: { timestamp: Date.now() },
            });
            sseManager.broadcast({
                type: "chats:update",
                accountId: this.id,
                data: { timestamp: Date.now() },
            });
        }
    }
    async buildMessageBatch(messages, lidToPn) {
        const msgsToUpsert = [];
        const chatLatestMap = new Map();
        const sideOps = [];
        let missingTsCount = 0;
        let seqCounter = 0;
        for (const m of messages) {
            if (!m.key)
                continue;
            const rawRemoteJid = m.key.remoteJid;
            if (!rawRemoteJid)
                continue;
            if (rawRemoteJid === "status@broadcast" ||
                rawRemoteJid.endsWith("@broadcast") ||
                rawRemoteJid.endsWith("@newsletter")) {
                continue;
            }
            const rawClean = cleanJidNumber(rawRemoteJid);
            const isGroup = rawRemoteJid.endsWith("@g.us");
            if (!isGroup && (rawClean === "0" || rawClean.length < 7 || rawRemoteJid === "0@s.whatsapp.net")) {
                continue;
            }
            const canonicalJid = resolveFromLidMap(lidToPn, rawRemoteJid);
            const cleanNum = cleanJidNumber(canonicalJid);
            const fromMe = Boolean(m.key.fromMe);
            const ts = toMillis(m.messageTimestamp);
            if (ts === null) {
                missingTsCount++;
            }
            const seq = seqCounter++;
            if (typeof m.messageStubType === "number" && m.messageStubType > 0) {
                let stubText = null;
                if (m.messageStubType === WAMessageStubType.CALL_MISSED_VOICE ||
                    m.messageStubType === WAMessageStubType.CALL_MISSED_GROUP_VOICE) {
                    stubText = "📞 Missed voice call";
                }
                else if (m.messageStubType === WAMessageStubType.CALL_MISSED_VIDEO ||
                    m.messageStubType === WAMessageStubType.CALL_MISSED_GROUP_VIDEO) {
                    stubText = "📹 Missed video call";
                }
                if (!stubText)
                    continue;
                const sysMsg = {
                    id: m.key.id || `stub_${seq}`,
                    chatJid: canonicalJid,
                    fromMe: false,
                    sender: "WhatsApp",
                    text: stubText,
                    type: "system",
                    status: "read",
                    timestamp: ts,
                    seq,
                    rawKey: m.key,
                };
                msgsToUpsert.push({ msg: sysMsg });
                if (ts !== null) {
                    const prevChat = chatLatestMap.get(canonicalJid);
                    if (!prevChat || (prevChat.timestamp ?? 0) <= ts) {
                        chatLatestMap.set(canonicalJid, {
                            jid: canonicalJid,
                            name: isGroup ? "Group Chat" : "",
                            namePriority: NamePriority.UNKNOWN,
                            phoneNumber: isGroup ? "Group" : canonicalJid.endsWith("@lid") ? undefined : `+${cleanNum}`,
                            lastMessage: stubText,
                            timestamp: ts,
                            unreadCount: 0,
                            lastMessageKey: m.key,
                        });
                    }
                }
                continue;
            }
            if (!m.message)
                continue;
            const content = normalizeMessageContent(m.message);
            if (!content)
                continue;
            if (content.protocolMessage) {
                const pm = content.protocolMessage;
                const targetKey = pm.key;
                const targetId = targetKey?.id;
                const targetJid = targetKey?.remoteJid ? resolveFromLidMap(lidToPn, targetKey.remoteJid) : canonicalJid;
                if (pm.type === proto.Message.ProtocolMessage.Type.REVOKE && targetId) {
                    sideOps.push(() => markMessageDeleted(this.id, targetJid, targetId));
                }
                else if ((pm.type === proto.Message.ProtocolMessage.Type.MESSAGE_EDIT || pm.editedMessage) && targetId) {
                    const info = extractMessageInfo(pm.editedMessage);
                    if (info.text) {
                        sideOps.push(() => updateMessageText(this.id, targetJid, targetId, info.text));
                    }
                }
                continue;
            }
            if (content.reactionMessage) {
                const rm = content.reactionMessage;
                const targetKey = rm.key;
                const targetId = targetKey?.id;
                const targetJid = targetKey?.remoteJid ? resolveFromLidMap(lidToPn, targetKey.remoteJid) : canonicalJid;
                const emoji = rm.text || "";
                const sender = fromMe ? "me" : m.key.participant ? cleanJidNumber(m.key.participant) : cleanNum;
                if (targetId) {
                    sideOps.push(async () => {
                        await addMessageReaction(this.id, targetJid, targetId, emoji, sender);
                    });
                }
                continue;
            }
            const keys = Object.keys(content);
            if (keys.length === 0 ||
                (keys.length === 1 && (keys[0] === "messageContextInfo" || keys[0] === "senderKeyDistributionMessage"))) {
                continue;
            }
            const info = extractMessageInfo(content, m.key);
            if (!info.text.trim() && !info.isMedia && !info.isUnsupported) {
                continue;
            }
            const msgId = m.key.id || String(Date.now());
            const msgStatus = fromMe
                ? m.status === 3
                    ? "delivered"
                    : m.status === 4
                        ? "read"
                        : "sent"
                : "sent";
            const senderName = fromMe
                ? "me"
                : m.pushName || (canonicalJid.endsWith("@lid") ? "Unknown contact" : `+${cleanNum}`);
            const domainMsg = {
                id: msgId,
                chatJid: canonicalJid,
                fromMe,
                sender: senderName,
                text: info.text,
                type: info.type,
                mediaMime: info.mediaMime || null,
                fileSize: info.fileSize ?? null,
                duration: info.duration ?? null,
                fileName: info.fileName || null,
                thumbnail: info.thumbnail || null,
                mediaStatus: null,
                status: msgStatus,
                timestamp: ts,
                seq,
                rawKey: m.key,
            };
            msgsToUpsert.push({ msg: domainMsg, mediaInfoJson: info.mediaInfoJson });
            if (ts !== null) {
                const prevChat = chatLatestMap.get(canonicalJid);
                const pushName = m.pushName && !fromMe && !isGroup && isRealName(m.pushName) ? m.pushName.trim() : "";
                if (!prevChat || (prevChat.timestamp ?? 0) <= ts) {
                    chatLatestMap.set(canonicalJid, {
                        jid: canonicalJid,
                        name: pushName || (isGroup ? "Group Chat" : ""),
                        namePriority: pushName ? NamePriority.PUSH_NAME : NamePriority.UNKNOWN,
                        phoneNumber: isGroup ? "Group" : canonicalJid.endsWith("@lid") ? undefined : `+${cleanNum}`,
                        lastMessage: info.text || `[${info.type}]`,
                        timestamp: ts,
                        unreadCount: 0,
                        lastMessageKey: m.key,
                    });
                }
            }
        }
        return {
            msgsToUpsert,
            chatsToUpdate: Array.from(chatLatestMap.values()),
            sideOps,
            missingTsCount,
        };
    }
    async processMessage(m, source = "upsert", upsertType) {
        if (!m.key)
            return;
        const rawRemoteJid = m.key.remoteJid;
        if (!rawRemoteJid)
            return;
        // Filter broadcast / status / newsletter
        if (rawRemoteJid === "status@broadcast" ||
            rawRemoteJid.endsWith("@broadcast") ||
            rawRemoteJid.endsWith("@newsletter")) {
            return;
        }
        // Filter WhatsApp system accounts (0@s.whatsapp.net or < 7 digits for direct chats)
        const rawClean = cleanJidNumber(rawRemoteJid);
        const isGroup = rawRemoteJid.endsWith("@g.us");
        if (!isGroup && (rawClean === "0" || rawClean.length < 7 || rawRemoteJid === "0@s.whatsapp.net")) {
            return;
        }
        const canonicalJid = await resolveCanonicalJid(this.id, rawRemoteJid);
        const cleanNum = cleanJidNumber(canonicalJid);
        const fromMe = Boolean(m.key.fromMe);
        let ts = toMillis(m.messageTimestamp);
        if (ts === null && source === "upsert" && upsertType === "notify") {
            ts = Date.now();
            logger.warn({ accountId: this.id, msgId: m.key.id, chatJid: canonicalJid }, "Live notify message missing messageTimestamp; falling back to receive time");
        }
        // 1. Handle messageStubType
        if (typeof m.messageStubType === "number" && m.messageStubType > 0) {
            let stubText = null;
            if (m.messageStubType === WAMessageStubType.CALL_MISSED_VOICE ||
                m.messageStubType === WAMessageStubType.CALL_MISSED_GROUP_VOICE) {
                stubText = "📞 Missed voice call";
            }
            else if (m.messageStubType === WAMessageStubType.CALL_MISSED_VIDEO ||
                m.messageStubType === WAMessageStubType.CALL_MISSED_GROUP_VIDEO) {
                stubText = "📹 Missed video call";
            }
            // Drop all other technical stub types (e2e encrypted, ephemeral settings, etc.)
            if (!stubText) {
                return;
            }
            const sysMsg = {
                id: m.key.id || `stub_${Date.now()}`,
                chatJid: canonicalJid,
                fromMe: false,
                sender: "WhatsApp",
                text: stubText,
                type: "system",
                status: "read",
                timestamp: ts,
                rawKey: m.key,
            };
            const { isNew } = await upsertMessage(this.id, sysMsg);
            const existingChat = await getChat(this.id, canonicalJid);
            await upsertChat(this.id, {
                jid: canonicalJid,
                name: existingChat?.name || (isGroup ? "Group Chat" : ""),
                namePriority: existingChat?.namePriority ?? NamePriority.UNKNOWN,
                phoneNumber: isGroup ? "Group" : (canonicalJid.endsWith("@lid") ? undefined : `+${cleanNum}`),
                lastMessage: stubText,
                timestamp: ts,
                unreadCount: (existingChat?.unreadCount || 0) + (source === "upsert" && isNew ? 1 : 0),
                lastMessageKey: m.key,
            });
            if (source === "upsert" && isNew) {
                sseManager.broadcast({
                    type: "message:new",
                    accountId: this.id,
                    data: { message: sysMsg, chatJid: canonicalJid },
                });
            }
            return;
        }
        if (!m.message)
            return;
        // Normalize unwrapped message content
        const content = normalizeMessageContent(m.message);
        if (!content)
            return;
        // 2. Handle protocolMessage (revocation / edit)
        if (content.protocolMessage) {
            const pm = content.protocolMessage;
            const targetKey = pm.key;
            const targetId = targetKey?.id;
            const targetJid = targetKey?.remoteJid ? await resolveCanonicalJid(this.id, targetKey.remoteJid) : canonicalJid;
            // REVOKE (delete for everyone): type 0
            if (pm.type === proto.Message.ProtocolMessage.Type.REVOKE) {
                if (targetId) {
                    await markMessageDeleted(this.id, targetJid, targetId);
                    sseManager.broadcast({
                        type: "message:update",
                        accountId: this.id,
                        data: {
                            chatJid: targetJid,
                            messageId: targetId,
                            status: "deleted",
                            text: "This message was deleted",
                        },
                    });
                }
                return;
            }
            // MESSAGE_EDIT: type 14 or editedMessage
            if (pm.type === proto.Message.ProtocolMessage.Type.MESSAGE_EDIT || pm.editedMessage) {
                const editedContent = pm.editedMessage;
                const info = extractMessageInfo(editedContent);
                if (targetId && info.text) {
                    await updateMessageText(this.id, targetJid, targetId, info.text);
                    sseManager.broadcast({
                        type: "message:update",
                        accountId: this.id,
                        data: {
                            chatJid: targetJid,
                            messageId: targetId,
                            text: info.text,
                        },
                    });
                }
                return;
            }
            // Other protocol messages (keys, ephemeral, cipher sync): drop
            return;
        }
        // Direct editedMessage wrapper
        if (content.editedMessage) {
            const editedWrapper = content.editedMessage;
            const targetKey = editedWrapper.key;
            const targetId = targetKey?.id;
            const targetJid = targetKey?.remoteJid ? await resolveCanonicalJid(this.id, targetKey.remoteJid) : canonicalJid;
            const info = extractMessageInfo(editedWrapper.message);
            if (targetId && info.text) {
                await updateMessageText(this.id, targetJid, targetId, info.text);
                sseManager.broadcast({
                    type: "message:update",
                    accountId: this.id,
                    data: {
                        chatJid: targetJid,
                        messageId: targetId,
                        text: info.text,
                    },
                });
            }
            return;
        }
        // 3. Handle reactionMessage
        if (content.reactionMessage) {
            const rm = content.reactionMessage;
            const targetKey = rm.key;
            const targetId = targetKey?.id;
            const targetJid = targetKey?.remoteJid ? await resolveCanonicalJid(this.id, targetKey.remoteJid) : canonicalJid;
            const emoji = rm.text || "";
            const sender = fromMe
                ? "me"
                : (m.key.participant ? cleanJidNumber(m.key.participant) : cleanNum);
            if (targetId) {
                const updatedReactions = await addMessageReaction(this.id, targetJid, targetId, emoji, sender);
                sseManager.broadcast({
                    type: "message:update",
                    accountId: this.id,
                    data: {
                        chatJid: targetJid,
                        messageId: targetId,
                        reactions: updatedReactions,
                    },
                });
            }
            return;
        }
        // 4. Ignore senderKeyDistributionMessage or messageContextInfo-only messages
        const keys = Object.keys(content);
        if (keys.length === 0 ||
            (keys.length === 1 && (keys[0] === "messageContextInfo" || keys[0] === "senderKeyDistributionMessage"))) {
            return;
        }
        // 5. Extract message text, media & unsupported fallback
        const info = extractMessageInfo(content, m.key);
        // If empty text AND not media AND not unsupported: do NOT save it, do NOT show it
        if (!info.text.trim() && !info.isMedia && !info.isUnsupported) {
            return;
        }
        const msgId = m.key.id || String(Date.now());
        const msgStatus = fromMe
            ? (m.status === 3 ? "delivered" : m.status === 4 ? "read" : "sent")
            : "sent";
        // Update chat name if pushName exists and no real contact name is set
        if (m.pushName && !fromMe && !isGroup && isRealName(m.pushName)) {
            await updateChatNameIfUnset(this.id, canonicalJid, m.pushName, NamePriority.PUSH_NAME);
        }
        const senderName = fromMe
            ? "me"
            : (m.pushName || (canonicalJid.endsWith("@lid") ? "Unknown contact" : `+${cleanNum}`));
        const domainMsg = {
            id: msgId,
            chatJid: canonicalJid,
            fromMe,
            sender: senderName,
            text: info.text,
            type: info.type,
            mediaMime: info.mediaMime || null,
            fileSize: info.fileSize ?? null,
            duration: info.duration ?? null,
            fileName: info.fileName || null,
            thumbnail: info.thumbnail || null,
            mediaStatus: null,
            status: msgStatus,
            timestamp: ts,
            rawKey: m.key,
        };
        const { isNew, message: savedMsg } = await upsertMessage(this.id, domainMsg, info.mediaInfoJson);
        const existingChat = await getChat(this.id, canonicalJid);
        const newUnread = (fromMe || source === "history")
            ? (existingChat?.unreadCount || 0)
            : (existingChat?.unreadCount || 0) + (isNew ? 1 : 0);
        await upsertChat(this.id, {
            jid: canonicalJid,
            name: existingChat?.name || (isGroup ? "Group Chat" : ""),
            namePriority: existingChat?.namePriority ?? NamePriority.UNKNOWN,
            phoneNumber: isGroup ? "Group" : (canonicalJid.endsWith("@lid") ? undefined : `+${cleanNum}`),
            lastMessage: info.text || `[${info.type}]`,
            timestamp: ts,
            unreadCount: newUnread,
            lastMessageKey: m.key,
        });
        if (source === "upsert" && isNew) {
            const isLiveNotify = upsertType === "notify";
            if (isLiveNotify && !fromMe) {
                this.liveNotifyMsgIds.add(savedMsg.id);
                if (this.liveNotifyMsgIds.size > 2000) {
                    const first = this.liveNotifyMsgIds.values().next().value;
                    if (first)
                        this.liveNotifyMsgIds.delete(first);
                }
            }
            sseManager.broadcast({
                type: "message:new",
                accountId: this.id,
                data: {
                    message: savedMsg,
                    chatJid: canonicalJid,
                    isLiveNotify,
                    isHistorySync: false,
                },
            });
        }
        else if (!isNew) {
            sseManager.broadcast({
                type: "message:update",
                accountId: this.id,
                data: {
                    chatJid: canonicalJid,
                    messageId: savedMsg.id,
                    status: savedMsg.status,
                    text: savedMsg.text,
                    reactions: savedMsg.reactions,
                },
            });
        }
    }
    // Handle connection close explicitly per specification
    async handleConnectionClose(statusCode) {
        this.cleanupSocket();
        if (this.isClosing)
            return;
        // 1. loggedOut (401): mark account "unlinked", keep the row, wipe creds, do not auto-reconnect
        if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
            logger.info({ accountId: this.id }, "Account was logged out from WhatsApp. Wiping credentials.");
            try {
                await deleteAuthState(this.id);
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Error wiping credentials on 401");
            }
            await this.setStatus("unlinked", null);
            return;
        }
        // 2. connectionReplaced (440): do NOT auto-reconnect in a loop; mark "replaced" and tell the UI
        if (statusCode === DisconnectReason.connectionReplaced || statusCode === 440) {
            logger.warn({ accountId: this.id }, "Connection replaced by another session. Halting reconnect.");
            await this.setStatus("replaced", null);
            return;
        }
        // 3. restartRequired (515): reconnect immediately once
        if (statusCode === DisconnectReason.restartRequired || statusCode === 515) {
            logger.info({ accountId: this.id }, "Restart required (515). Reconnecting immediately.");
            this.connect({ forceNewQR: false, reason: "reconnect" }).catch((err) => {
                logger.error({ err, accountId: this.id }, "Immediate reconnect after 515 failed");
            });
            return;
        }
        // 4. Everything else: capped exponential backoff + jitter, max attempts then status "error"
        this.retryCount += 1;
        if (this.retryCount > 10) {
            logger.error({ accountId: this.id, retries: this.retryCount }, "Max reconnection attempts reached.");
            await this.setStatus("error", null);
            return;
        }
        // Backoff formula: min(30s, 1000 * 1.5^retry + jitter)
        const baseDelay = Math.min(30000, 1000 * Math.pow(1.5, Math.min(this.retryCount, 8)));
        const jitter = Math.random() * 1000;
        const delay = Math.round(baseDelay + jitter);
        logger.info({ accountId: this.id, attempt: this.retryCount, delayMs: delay }, `Scheduling reconnect in ${delay}ms`);
        await this.setStatus("connecting", null);
        this.reconnectTimer = setTimeout(() => {
            this.connect({ forceNewQR: false, reason: "reconnect" }).catch((err) => {
                logger.error({ err, accountId: this.id }, "Scheduled reconnect attempt failed");
            });
        }, delay);
    }
    // Disconnect action: sock.end() only; keep creds and all data
    async disconnect() {
        this.clearReconnectTimer();
        this.cleanupSocket();
        await this.setStatus("idle", null);
        logger.info({ accountId: this.id }, "Instance disconnected manually; credentials preserved.");
        return true;
    }
    // Unlink action: 1) mark closing, 2) cancel timers, 3) remove listeners & end socket, 4) discard queued writes, 5) delete DB rows
    async unlink() {
        // 1. Mark account as closing so no new work starts
        this.isClosing = true;
        markAccountClosing(this.id, true);
        // 2. Cancel timers, reconnect attempts and pending retries
        this.clearReconnectTimer();
        for (const timer of this.pendingSyncTimers.values())
            clearTimeout(timer);
        this.pendingSyncTimers.clear();
        this.inFlightSyncs.clear();
        this.lastSyncTime.clear();
        this.pendingHistoryRequests.clear();
        this.syncTriggers.clear();
        // 3. Remove all socket listeners and end the socket (try brief logout with 3s cap)
        const sock = this.sock;
        if (sock) {
            try {
                sock.ev.removeAllListeners("creds.update");
                sock.ev.removeAllListeners("connection.update");
                await Promise.race([
                    sock.logout().catch(() => { }),
                    new Promise((r) => setTimeout(r, 3000)),
                ]);
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Error during sock.logout");
            }
        }
        this.cleanupSocket();
        // 4. Stop and discard queued key/DB writes
        discardAccountWrites(this.id);
        // 5. Delete DB rows
        await deleteAuthState(this.id);
        await deleteAccount(this.id);
        sseManager.broadcast({
            type: "account:delete",
            accountId: this.id,
            data: { id: this.id },
        });
        logger.info({ accountId: this.id }, "Account unlinked and completely purged.");
        return true;
    }
    // Phase 3: Lazy per-chat history fetch with guards, configurable timeout and SSE events
    async fetchChatHistory(chatJid, trigger = "auto_open") {
        if (this.isClosing || !this.sock || this.status !== "open") {
            return { success: false, reason: "not_connected" };
        }
        const canonicalJid = await resolveCanonicalJid(this.id, chatJid);
        // Guard 1: Never call fetchMessageHistory for a chat with history_complete = 1 unless user explicitly clicked Retry
        if (trigger !== "user" && (await isChatHistoryComplete(this.id, canonicalJid))) {
            logger.info({ accountId: this.id, chatJid: canonicalJid }, "History already complete, skipping sync");
            return { success: false, reason: "already_complete" };
        }
        // Guard 2: At most one in-flight request per chat
        if (this.inFlightSyncs.has(canonicalJid)) {
            logger.info({ accountId: this.id, chatJid: canonicalJid }, "History sync already in flight, skipping");
            return { success: false, reason: "in_flight" };
        }
        // Guard 3: Minimum 30 second cooldown between requests for the same chat (bypassed on explicit user Retry)
        const lastSync = this.lastSyncTime.get(canonicalJid) || 0;
        const now = Date.now();
        if (trigger !== "user" && now - lastSync < 30000) {
            logger.info({ accountId: this.id, chatJid: canonicalJid, waitMs: 30000 - (now - lastSync) }, "History sync in cooldown, skipping");
            return { success: false, reason: "cooldown" };
        }
        const existingMessages = await getMessages(this.id, canonicalJid, undefined, 50);
        let anchorKey;
        let anchorTs;
        if (existingMessages.length > 0) {
            const oldest = existingMessages[0];
            anchorKey = oldest.rawKey;
            anchorTs = oldest.timestamp != null ? Math.floor(oldest.timestamp / 1000) : undefined;
        }
        else {
            const chat = await getChat(this.id, canonicalJid);
            anchorKey = chat?.lastMessageKey;
            anchorTs = chat?.timestamp ? Math.floor(chat.timestamp / 1000) : undefined;
        }
        if (!anchorKey) {
            anchorKey = {
                remoteJid: canonicalJid,
                id: "anchor_" + Date.now(),
                fromMe: false,
            };
        }
        this.inFlightSyncs.add(canonicalJid);
        this.lastSyncTime.set(canonicalJid, now);
        this.syncTriggers.set(canonicalJid, trigger);
        // Emit sync:start with trigger
        sseManager.broadcast({
            type: "sync:start",
            accountId: this.id,
            data: { chatJid: canonicalJid, trigger },
        });
        let reqId = null;
        const timeoutMs = trigger === "auto_open" ? 10000 : 20000;
        // Timeout guard: 10s for auto_open (persist history_complete = true), 20s for user-initiated
        const timer = setTimeout(() => {
            this.inFlightSyncs.delete(canonicalJid);
            this.pendingSyncTimers.delete(canonicalJid);
            this.syncTriggers.delete(canonicalJid);
            if (reqId) {
                this.pendingHistoryRequests.delete(reqId);
            }
            if (trigger === "auto_open" && !this.isClosing) {
                void markChatHistoryComplete(this.id, canonicalJid).catch(() => { });
            }
            sseManager.broadcast({
                type: "sync:timeout",
                accountId: this.id,
                data: {
                    chatJid: canonicalJid,
                    trigger,
                    historyComplete: trigger === "auto_open",
                    message: "Couldn't load older messages, phone may be offline",
                },
            });
        }, timeoutMs);
        this.pendingSyncTimers.set(canonicalJid, timer);
        try {
            reqId = await this.sock.fetchMessageHistory(50, anchorKey, anchorTs || Math.floor(Date.now() / 1000));
            if (reqId) {
                this.pendingHistoryRequests.set(reqId, { chatJid: canonicalJid, timer, trigger });
            }
            return { success: true };
        }
        catch (err) {
            logger.error({ err, accountId: this.id, chatJid }, "Failed to fetchMessageHistory");
            clearTimeout(timer);
            this.inFlightSyncs.delete(canonicalJid);
            this.pendingSyncTimers.delete(canonicalJid);
            this.syncTriggers.delete(canonicalJid);
            if (reqId) {
                this.pendingHistoryRequests.delete(reqId);
            }
            sseManager.broadcast({
                type: "sync:timeout",
                accountId: this.id,
                data: { chatJid: canonicalJid, trigger, message: "History fetch error" },
            });
            return { success: false, reason: "fetch_error" };
        }
    }
    async cancelChatHistorySync(chatJid) {
        const canonicalJid = await resolveCanonicalJid(this.id, chatJid);
        const timer = this.pendingSyncTimers.get(canonicalJid);
        if (timer) {
            clearTimeout(timer);
            this.pendingSyncTimers.delete(canonicalJid);
        }
        this.inFlightSyncs.delete(canonicalJid);
        this.syncTriggers.delete(canonicalJid);
        for (const [reqId, req] of this.pendingHistoryRequests.entries()) {
            if (req.chatJid === canonicalJid) {
                this.pendingHistoryRequests.delete(reqId);
            }
        }
        sseManager.broadcast({
            type: "sync:timeout",
            accountId: this.id,
            data: {
                chatJid: canonicalJid,
                trigger: "closed",
                message: "Chat closed",
            },
        });
    }
    // Per-client active chat tracking (Part C)
    async setClientActiveChat(clientId, chatJid) {
        if (chatJid) {
            this.activeChatsByClient.set(clientId, await resolveCanonicalJid(this.id, chatJid));
        }
        else {
            this.activeChatsByClient.delete(clientId);
        }
    }
    getClientActiveChat(clientId) {
        return this.activeChatsByClient.get(clientId) || null;
    }
    async hasActiveChat(chatJid) {
        const canonical = await resolveCanonicalJid(this.id, chatJid);
        for (const jid of this.activeChatsByClient.values()) {
            if (jid === canonical)
                return true;
        }
        return false;
    }
    removeClient(clientId) {
        const prevJid = this.activeChatsByClient.get(clientId);
        this.activeChatsByClient.delete(clientId);
        if (prevJid) {
            void this.hasActiveChat(prevJid)
                .then((active) => {
                if (!active)
                    return this.cancelChatHistorySync(prevJid);
            })
                .catch(() => { });
        }
        if (this.visibleClients.delete(clientId)) {
            void this.scheduleUnavailableIfIdle();
        }
    }
    async scheduleUnavailableIfIdle() {
        const acc = await getAccount(this.id);
        if (!acc?.showOnline)
            return;
        if (this.visibleClients.size > 0 && sseManager.getClientCount() > 0)
            return;
        if (this.unavailableTimer) {
            clearTimeout(this.unavailableTimer);
        }
        this.unavailableTimer = setTimeout(async () => {
            this.unavailableTimer = null;
            const latestAcc = await getAccount(this.id);
            if (!latestAcc?.showOnline)
                return;
            if (this.visibleClients.size === 0 || sseManager.getClientCount() === 0) {
                if (this.sock && this.status === "open" && this.currentOnlineState === "available") {
                    try {
                        await this.sock.sendPresenceUpdate("unavailable");
                        this.currentOnlineState = "unavailable";
                    }
                    catch (err) {
                        logger.error({ err, accountId: this.id }, "Failed to send unavailable presence");
                    }
                }
            }
        }, 30000);
    }
    // Part B: Tab visibility updates for optional "show online" toggle
    async updateTabVisibility(clientId, visible) {
        if (visible) {
            this.visibleClients.add(clientId);
        }
        else {
            this.visibleClients.delete(clientId);
        }
        const acc = await getAccount(this.id);
        if (!acc?.showOnline) {
            if (this.unavailableTimer) {
                clearTimeout(this.unavailableTimer);
                this.unavailableTimer = null;
            }
            return;
        }
        if (this.visibleClients.size > 0) {
            if (this.unavailableTimer) {
                clearTimeout(this.unavailableTimer);
                this.unavailableTimer = null;
            }
            if (this.sock && this.status === "open" && this.currentOnlineState !== "available") {
                try {
                    await this.sock.sendPresenceUpdate("available");
                    this.currentOnlineState = "available";
                }
                catch (err) {
                    logger.error({ err, accountId: this.id }, "Failed to send available presence");
                }
            }
        }
        else {
            await this.scheduleUnavailableIfIdle();
        }
    }
    async setShowOnline(showOnline) {
        await updateAccountShowOnline(this.id, showOnline);
        const updated = await getAccount(this.id);
        if (updated) {
            sseManager.broadcast({
                type: "account:update",
                accountId: this.id,
                data: updated,
            });
        }
        if (this.unavailableTimer) {
            clearTimeout(this.unavailableTimer);
            this.unavailableTimer = null;
        }
        if (!showOnline) {
            if (this.sock && this.status === "open" && this.currentOnlineState === "available") {
                try {
                    await this.sock.sendPresenceUpdate("unavailable");
                    this.currentOnlineState = "unavailable";
                }
                catch (err) {
                    logger.error({ err, accountId: this.id }, "Failed to send unavailable presence on toggle OFF");
                }
            }
        }
        else if (this.visibleClients.size > 0 && this.sock && this.status === "open") {
            try {
                await this.sock.sendPresenceUpdate("available");
                this.currentOnlineState = "available";
            }
            catch (err) {
                logger.error({ err, accountId: this.id }, "Failed to send available presence on toggle ON");
            }
        }
        return updated;
    }
    // Part A: Fetch profile picture buffer without exposing CDN URL or storing on disk
    async getAvatarBuffer(jid, size = "preview") {
        if (!jid || jid === "status@broadcast" || jid.endsWith("@broadcast") || jid.endsWith("@newsletter")) {
            return null;
        }
        const rawClean = cleanJidNumber(jid);
        const isGroup = jid.endsWith("@g.us");
        if (!isGroup && (rawClean === "0" || rawClean.length < 7 || jid === "0@s.whatsapp.net")) {
            return null;
        }
        if (this.isClosing || !this.sock || this.status !== "open") {
            return null;
        }
        const canonicalJid = await resolveCanonicalJid(this.id, jid);
        // Do not fetch avatars during first 60s after linking except for an actively opened chat
        if (this.linkedAt > 0 && Date.now() - this.linkedAt < 60_000) {
            const isActive = await this.hasActiveChat(canonicalJid);
            if (!isActive)
                return null;
        }
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10_000);
        try {
            const url = await Promise.race([
                this.sock.profilePictureUrl(canonicalJid, size),
                new Promise((resolve) => setTimeout(() => resolve(undefined), 10_000)),
            ]);
            if (!url)
                return null;
            const resp = await fetch(url, { signal: controller.signal });
            if (!resp.ok)
                return null;
            const arrayBuf = await resp.arrayBuffer();
            const buffer = Buffer.from(arrayBuf);
            if (buffer.length === 0)
                return null;
            const contentType = resp.headers.get("content-type") || "image/jpeg";
            return { buffer, contentType };
        }
        catch {
            // Privacy-hidden, no photo, 401, 404, or 10s timeout -> return null so client caches "no photo"
            return null;
        }
        finally {
            clearTimeout(timeoutId);
        }
    }
    // Phase 3: Mark incoming messages in chat as read (only for live notify messages, never history/append)
    async markChatAsRead(chatJid, clientId) {
        if (this.isClosing)
            return;
        const canonicalJid = await resolveCanonicalJid(this.id, chatJid);
        const key = clientId || "default";
        const alreadyActive = this.activeChatsByClient.get(key) === canonicalJid;
        this.activeChatsByClient.set(key, canonicalJid);
        if (alreadyActive) {
            const chat = await getChat(this.id, canonicalJid);
            if (!chat || (chat.unreadCount || 0) === 0) {
                // Server-side dedup: same client already has this chat active and read -> no DB write, no SSE
                return;
            }
        }
        await updateChatRead(this.id, canonicalJid);
        if (this.sock && this.status === "open") {
            const unreadIncoming = (await getMessages(this.id, canonicalJid, undefined, 20)).filter((m) => !m.fromMe && m.rawKey && this.liveNotifyMsgIds.has(m.id));
            if (unreadIncoming.length > 0) {
                const keys = unreadIncoming.map((m) => m.rawKey);
                try {
                    await this.sock.readMessages(keys);
                    for (const m of unreadIncoming) {
                        this.liveNotifyMsgIds.delete(m.id);
                    }
                }
                catch (err) {
                    logger.error({ err, accountId: this.id, chatJid }, "Error sending read receipts");
                }
            }
        }
        sseManager.broadcast({
            type: "chats:update",
            accountId: this.id,
            data: { chatJid: canonicalJid },
        });
    }
    // Phase 5: Send presence composing / paused
    async sendPresence(chatJid, presence) {
        if (this.sock && this.status === "open") {
            const canonicalJid = await resolveCanonicalJid(this.id, chatJid);
            try {
                await this.sock.sendPresenceUpdate(presence, canonicalJid);
            }
            catch (err) {
                logger.error({ err, accountId: this.id, chatJid }, "Failed to send presence update");
            }
        }
    }
    // Phase 4: Send text or media message
    async sendMessage(recipient, content) {
        if (!this.sock || this.status !== "open") {
            if (!(await this.hasCreds())) {
                const err = new Error("Account is not linked, scan the QR");
                err.statusCode = 400;
                throw err;
            }
            logger.info({ accountId: this.id }, "sendMessage: socket is not open but creds exist, initiating send-recovery connect");
            this.connect({ reason: "send-recovery" }).catch((err) => {
                logger.error({ err, accountId: this.id }, "send-recovery connect threw an error");
            });
            const opened = await this.waitForOpen(10000);
            if (!opened || !this.sock || this.status !== "open") {
                const err = new Error("Connection is recovering, try again");
                err.statusCode = 503;
                throw err;
            }
        }
        const canonicalJid = await resolveCanonicalJid(this.id, recipient);
        let msgContent;
        if (content.mediaBuffer && content.mediaType && content.mediaType !== "text") {
            const buf = content.mediaBuffer;
            const mime = content.mediaMime || "application/octet-stream";
            if (content.mediaType === "image") {
                msgContent = { image: buf, caption: content.caption || content.text, mimetype: mime };
            }
            else if (content.mediaType === "video") {
                msgContent = { video: buf, caption: content.caption || content.text, mimetype: mime };
            }
            else if (content.mediaType === "audio") {
                msgContent = { audio: buf, mimetype: mime, ptt: true };
            }
            else {
                msgContent = {
                    document: buf,
                    mimetype: mime,
                    fileName: content.fileName || "document",
                    caption: content.caption || content.text,
                };
            }
        }
        else {
            msgContent = { text: content.text || "" };
        }
        const sent = await this.sock.sendMessage(canonicalJid, msgContent);
        const msgId = sent?.key?.id || String(Date.now());
        const sentTs = toMillis(sent?.messageTimestamp) ?? Date.now();
        const text = content.text || content.caption || "";
        const type = content.mediaType || "text";
        const fileSize = content.mediaBuffer ? content.mediaBuffer.length : null;
        let mediaInfoJson = null;
        let thumbnail = null;
        if (content.mediaBuffer && type !== "text") {
            const mediaField = type === "image"
                ? "imageMessage"
                : type === "video"
                    ? "videoMessage"
                    : type === "audio"
                        ? "audioMessage"
                        : "documentMessage";
            const sentMediaObj = sent?.message?.[mediaField];
            if (sentMediaObj) {
                thumbnail = extractThumbnail(sentMediaObj.jpegThumbnail);
                mediaInfoJson = JSON.stringify({
                    key: sent?.key,
                    type: mediaField,
                    raw: {
                        url: sentMediaObj.url,
                        mimetype: sentMediaObj.mimetype || content.mediaMime,
                        fileSha256: bufferToBase64(sentMediaObj.fileSha256),
                        fileLength: sentMediaObj.fileLength ? Number(sentMediaObj.fileLength) : fileSize,
                        fileName: content.fileName,
                        mediaKey: bufferToBase64(sentMediaObj.mediaKey),
                        fileEncSha256: bufferToBase64(sentMediaObj.fileEncSha256),
                        directPath: sentMediaObj.directPath,
                        caption: content.caption || content.text,
                    },
                });
            }
        }
        const newMsg = {
            id: msgId,
            chatJid: canonicalJid,
            fromMe: true,
            sender: "me",
            text,
            type,
            mediaMime: content.mediaMime || null,
            fileSize,
            duration: null,
            fileName: content.fileName || null,
            thumbnail,
            mediaStatus: "ready",
            status: "sent",
            timestamp: sentTs,
            rawKey: sent?.key,
        };
        const { isNew } = await upsertMessage(this.id, newMsg, mediaInfoJson);
        const existingChat = await getChat(this.id, canonicalJid);
        const cleanNum = cleanJidNumber(canonicalJid);
        const isGroup = canonicalJid.endsWith("@g.us");
        await upsertChat(this.id, {
            jid: canonicalJid,
            name: existingChat?.name || (isGroup ? "Group Chat" : ""),
            namePriority: existingChat?.namePriority ?? NamePriority.UNKNOWN,
            phoneNumber: isGroup ? "Group" : `+${cleanNum}`,
            lastMessage: text || `[${type}]`,
            timestamp: sentTs,
            unreadCount: existingChat?.unreadCount || 0,
            lastMessageKey: sent?.key,
        });
        if (isNew) {
            sseManager.broadcast({
                type: "message:new",
                accountId: this.id,
                data: {
                    message: newMsg,
                    chatJid: canonicalJid,
                    ...(content.tempId ? { tempId: content.tempId } : {}),
                },
            });
        }
        return newMsg;
    }
    // Forward a stored text or media message to up to 5 chats sequentially (1s gap)
    async forwardMessage(messageId, chatJids) {
        if (!this.sock || this.status !== "open") {
            if (!(await this.hasCreds())) {
                const err = new Error("Account is not linked, scan the QR");
                err.statusCode = 400;
                throw err;
            }
            logger.info({ accountId: this.id }, "forwardMessage: socket is not open but creds exist, initiating send-recovery connect");
            this.connect({ reason: "send-recovery" }).catch((err) => {
                logger.error({ err, accountId: this.id }, "send-recovery connect threw an error");
            });
            const opened = await this.waitForOpen(10000);
            if (!opened || !this.sock || this.status !== "open") {
                const err = new Error("Connection is recovering, try again");
                err.statusCode = 503;
                throw err;
            }
        }
        const storedRow = await getMessageById(this.id, messageId);
        if (!storedRow) {
            const err = new Error("Message not found");
            err.statusCode = 404;
            throw err;
        }
        // Reconstruct WAMessage for Baileys { forward: storedMessage }
        let parsedKey = {
            remoteJid: storedRow.chat_jid,
            fromMe: Boolean(storedRow.from_me),
            id: storedRow.id,
        };
        if (storedRow.raw_key) {
            try {
                parsedKey = JSON.parse(storedRow.raw_key);
            }
            catch { }
        }
        let parsedMediaInfo = null;
        if (storedRow.media_info) {
            try {
                parsedMediaInfo = JSON.parse(storedRow.media_info);
            }
            catch { }
        }
        let messageContent = {};
        if (parsedMediaInfo?.type && parsedMediaInfo?.raw) {
            const raw = { ...parsedMediaInfo.raw };
            if (typeof raw.fileSha256 === "string")
                raw.fileSha256 = Buffer.from(raw.fileSha256, "base64");
            if (typeof raw.mediaKey === "string")
                raw.mediaKey = Buffer.from(raw.mediaKey, "base64");
            if (typeof raw.fileEncSha256 === "string")
                raw.fileEncSha256 = Buffer.from(raw.fileEncSha256, "base64");
            messageContent = { [parsedMediaInfo.type]: raw };
        }
        else {
            messageContent = { conversation: storedRow.text || "" };
        }
        const storedWAMessage = {
            key: parsedKey,
            message: messageContent,
            messageTimestamp: Math.floor((storedRow.ts || Date.now()) / 1000),
        };
        const results = [];
        const targets = chatJids.slice(0, 5);
        let cachedFallbackBuffer = null;
        for (let i = 0; i < targets.length; i++) {
            if (i > 0) {
                await new Promise((resolve) => setTimeout(resolve, 1000));
            }
            const canonicalJid = await resolveCanonicalJid(this.id, targets[i]);
            try {
                let sent;
                let usedMediaBuffer = null;
                try {
                    sent = await this.sock.sendMessage(canonicalJid, { forward: storedWAMessage });
                }
                catch (fwdErr) {
                    // If forwarding failed and this is a media message, try downloading stream to memory and re-uploading
                    if (parsedMediaInfo && storedRow.type !== "text") {
                        logger.warn({ err: fwdErr, messageId, target: canonicalJid }, "Direct forward failed, attempting stream re-upload fallback");
                        if (!cachedFallbackBuffer) {
                            const { stream } = await this.streamMediaDownload(messageId, true);
                            const chunks = [];
                            for await (const chunk of stream) {
                                chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
                            }
                            cachedFallbackBuffer = Buffer.concat(chunks);
                        }
                        usedMediaBuffer = cachedFallbackBuffer;
                        const mime = storedRow.media_mime || "application/octet-stream";
                        let fallbackContent;
                        if (storedRow.type === "image") {
                            fallbackContent = { image: usedMediaBuffer, caption: storedRow.text || undefined, mimetype: mime };
                        }
                        else if (storedRow.type === "video") {
                            fallbackContent = { video: usedMediaBuffer, caption: storedRow.text || undefined, mimetype: mime };
                        }
                        else if (storedRow.type === "audio") {
                            fallbackContent = { audio: usedMediaBuffer, mimetype: mime, ptt: true };
                        }
                        else {
                            fallbackContent = {
                                document: usedMediaBuffer,
                                mimetype: mime,
                                fileName: storedRow.file_name || "document",
                                caption: storedRow.text || undefined,
                            };
                        }
                        sent = await this.sock.sendMessage(canonicalJid, fallbackContent);
                    }
                    else {
                        throw fwdErr;
                    }
                }
                const msgId = sent?.key?.id || `fwd_${Date.now()}_${i}`;
                const sentTs = toMillis(sent?.messageTimestamp) ?? Date.now();
                const msgType = storedRow.type || "text";
                let newMediaInfoJson = storedRow.media_info || null;
                if (msgType !== "text" && sent?.message) {
                    const mediaField = msgType === "image"
                        ? "imageMessage"
                        : msgType === "video"
                            ? "videoMessage"
                            : msgType === "audio"
                                ? "audioMessage"
                                : msgType === "sticker"
                                    ? "stickerMessage"
                                    : "documentMessage";
                    const sentMediaObj = sent.message?.[mediaField];
                    if (sentMediaObj) {
                        newMediaInfoJson = JSON.stringify({
                            key: sent.key,
                            type: mediaField,
                            raw: {
                                url: sentMediaObj.url,
                                mimetype: sentMediaObj.mimetype || storedRow.media_mime,
                                fileSha256: bufferToBase64(sentMediaObj.fileSha256),
                                fileLength: sentMediaObj.fileLength ? Number(sentMediaObj.fileLength) : storedRow.file_size,
                                fileName: storedRow.file_name,
                                mediaKey: bufferToBase64(sentMediaObj.mediaKey),
                                fileEncSha256: bufferToBase64(sentMediaObj.fileEncSha256),
                                directPath: sentMediaObj.directPath,
                                caption: storedRow.text || undefined,
                            },
                        });
                    }
                }
                const newMsg = {
                    id: msgId,
                    chatJid: canonicalJid,
                    fromMe: true,
                    sender: "me",
                    text: storedRow.text || "",
                    type: msgType,
                    mediaMime: storedRow.media_mime || null,
                    fileSize: usedMediaBuffer ? usedMediaBuffer.length : (storedRow.file_size ?? null),
                    duration: storedRow.duration ?? null,
                    fileName: storedRow.file_name || null,
                    thumbnail: storedRow.thumbnail || null,
                    mediaStatus: msgType !== "text" ? "ready" : null,
                    status: "sent",
                    timestamp: sentTs,
                    rawKey: sent?.key,
                    isForwarded: true,
                };
                const { isNew } = await upsertMessage(this.id, newMsg, newMediaInfoJson);
                const existingChat = await getChat(this.id, canonicalJid);
                const cleanNum = cleanJidNumber(canonicalJid);
                const isGroup = canonicalJid.endsWith("@g.us");
                await upsertChat(this.id, {
                    jid: canonicalJid,
                    name: existingChat?.name || (isGroup ? "Group Chat" : ""),
                    namePriority: existingChat?.namePriority ?? NamePriority.UNKNOWN,
                    phoneNumber: isGroup ? "Group" : `+${cleanNum}`,
                    lastMessage: storedRow.text || `[${msgType}]`,
                    timestamp: sentTs,
                    unreadCount: existingChat?.unreadCount || 0,
                    lastMessageKey: sent?.key,
                });
                if (isNew) {
                    sseManager.broadcast({
                        type: "message:new",
                        accountId: this.id,
                        data: {
                            message: newMsg,
                            chatJid: canonicalJid,
                        },
                    });
                }
                sseManager.broadcast({
                    type: "chats:update",
                    accountId: this.id,
                    data: { timestamp: Date.now() },
                });
                sseManager.broadcast({
                    type: "forward:progress",
                    accountId: this.id,
                    data: {
                        messageId,
                        chatJid: canonicalJid,
                        success: true,
                        message: newMsg,
                    },
                });
                results.push({ chatJid: canonicalJid, success: true, message: newMsg });
            }
            catch (err) {
                const errMsg = err instanceof Error ? err.message : "Failed to forward message";
                logger.error({ err, messageId, target: canonicalJid }, "Error forwarding message to target");
                sseManager.broadcast({
                    type: "forward:progress",
                    accountId: this.id,
                    data: {
                        messageId,
                        chatJid: canonicalJid,
                        success: false,
                        error: errMsg,
                    },
                });
                results.push({ chatJid: canonicalJid, success: false, error: errMsg });
            }
        }
        return results;
    }
    // Stream media download directly to HTTP response (Requirements 4 & 5)
    async streamMediaDownload(messageId, retry = false) {
        const msg = await getMessageById(this.id, messageId);
        if (!msg || !msg.media_info) {
            const err = new Boom("Media not found", { statusCode: 404 });
            throw err;
        }
        if (msg.media_status === "unavailable" && !retry) {
            const err = new Boom("unavailable", { statusCode: 410, data: { mediaStatus: "unavailable" } });
            throw err;
        }
        if (!this.sock || this.status !== "open") {
            if (await this.hasCreds()) {
                await this.connect({ reason: "media-download" }).catch(() => { });
                await this.waitForOpen(10_000);
            }
            if (!this.sock || this.status !== "open") {
                const err = new Boom("Connection is recovering, try again", { statusCode: 503 });
                throw err;
            }
        }
        let mediaInfo;
        try {
            mediaInfo = JSON.parse(msg.media_info);
        }
        catch {
            throw new Boom("Invalid media info in database", { statusCode: 500 });
        }
        const raw = mediaInfo.raw;
        let fallbackKey = { id: msg.id, remoteJid: msg.chat_jid };
        if (msg.raw_key) {
            try {
                fallbackKey = JSON.parse(msg.raw_key);
            }
            catch { }
        }
        const waMessage = {
            key: mediaInfo.key || fallbackKey,
            message: {
                [mediaInfo.type]: {
                    ...raw,
                    mediaKey: raw.mediaKey ? Buffer.from(raw.mediaKey, "base64") : undefined,
                    fileEncSha256: raw.fileEncSha256 ? Buffer.from(raw.fileEncSha256, "base64") : undefined,
                    fileSha256: raw.fileSha256 ? Buffer.from(raw.fileSha256, "base64") : undefined,
                    fileLength: raw.fileLength ?? msg.file_size ?? undefined,
                },
            },
        };
        let stream;
        try {
            stream = (await downloadMediaMessage(waMessage, "stream", {}, {
                reuploadRequest: (m) => this.sock.updateMediaMessage(m),
                logger,
            }));
        }
        catch (err) {
            logger.warn({ err, accountId: this.id, messageId }, "Initial media download failed; attempting sock.updateMediaMessage");
            try {
                const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Media re-upload timeout")), 20_000));
                const updated = await Promise.race([
                    this.sock.updateMediaMessage(waMessage),
                    timeoutPromise,
                ]);
                const updatedContent = assertMediaContent(updated.message);
                if (updatedContent?.directPath) {
                    mediaInfo.raw.directPath = updatedContent.directPath;
                }
                if (updatedContent?.url) {
                    mediaInfo.raw.url = updatedContent.url;
                }
                await updateMessageMediaInfo(this.id, messageId, JSON.stringify(mediaInfo));
                stream = (await downloadMediaMessage(updated, "stream", {}, {
                    reuploadRequest: (m) => this.sock.updateMediaMessage(m),
                    logger,
                }));
            }
            catch (retryErr) {
                logger.error({ retryErr, accountId: this.id, messageId }, "Media re-upload failed; marking message as unavailable");
                await updateMessageMediaStatus(this.id, messageId, "unavailable");
                throw new Boom("unavailable", { statusCode: 410, data: { mediaStatus: "unavailable" } });
            }
        }
        if (msg.media_status === "unavailable") {
            await updateMessageMediaStatus(this.id, messageId, "ready");
        }
        return {
            stream,
            mime: msg.media_mime || raw.mimetype || "application/octet-stream",
            size: msg.file_size || raw.fileLength || undefined,
            fileName: msg.file_name || raw.fileName || undefined,
        };
    }
    // Phase 5: Subscribe to contact presence on chat open
    async subscribePresence(chatJid) {
        if (this.sock && this.status === "open") {
            const canonicalJid = await resolveCanonicalJid(this.id, chatJid);
            try {
                await this.sock.presenceSubscribe(canonicalJid);
            }
            catch (err) {
                logger.error({ err, accountId: this.id, chatJid }, "Failed to subscribe presence");
            }
        }
    }
}
