import http from "node:http";
import { Readable } from "node:stream";
import { URL } from "node:url";
import { manager } from "./manager.js";
import { sseManager } from "./sse.js";
import { deleteChat, getChats, getChat, getContact, getContacts, getMessages, isChatHistoryComplete, upsertChat, resolveCanonicalJid, cleanJidNumber, isRealName, } from "./db.js";
import { logger } from "./logger.js";
import { getEnv } from "./env.js";
import { checkDbHealth } from "./pg.js";
// Concurrency tracking for media downloads (Requirement 4: max 2 per account, 10 total)
let totalActiveDownloads = 0;
const accountActiveDownloads = new Map();
function sendJson(res, status, data) {
    const { allowedOrigin } = getEnv();
    res.writeHead(status, {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": allowedOrigin,
        "Access-Control-Allow-Headers": "Content-Type, x-wa-secret",
        "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
        Vary: "Origin",
    });
    res.end(JSON.stringify(data));
}
function parseJsonBody(req) {
    return new Promise((resolve, reject) => {
        let body = "";
        req.on("data", (chunk) => {
            body += chunk;
            // 100MB limit
            if (body.length > 100 * 1024 * 1024) {
                reject(new Error("Payload too large"));
            }
        });
        req.on("end", () => {
            if (!body)
                return resolve({});
            try {
                resolve(JSON.parse(body));
            }
            catch (err) {
                reject(err);
            }
        });
        req.on("error", reject);
    });
}
export function createServer() {
    const server = http.createServer(async (req, res) => {
        const env = getEnv();
        // Enable CORS preflight
        if (req.method === "OPTIONS") {
            res.writeHead(204, {
                "Access-Control-Allow-Origin": env.allowedOrigin,
                "Access-Control-Allow-Headers": "Content-Type, x-wa-secret",
                "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
                Vary: "Origin",
            });
            res.end();
            return;
        }
        const host = req.headers.host || `${env.host}:${env.port}`;
        const url = new URL(req.url || "/", `http://${host}`);
        const pathname = url.pathname;
        // Health check endpoint (open)
        if (pathname === "/health" && req.method === "GET") {
            const db = await checkDbHealth();
            sendJson(res, db === "ok" ? 200 : 503, {
                status: db === "ok" ? "ok" : "error",
                db,
                timestamp: Date.now(),
            });
            return;
        }
        // Authenticate shared secret header
        const secret = req.headers["x-wa-secret"] || url.searchParams.get("secret");
        if (!env.secret || secret !== env.secret) {
            logger.warn({ ip: req.socket.remoteAddress, path: pathname }, "Unauthorized request to wa-service");
            sendJson(res, 401, { success: false, error: "Unauthorized: Invalid or missing x-wa-secret" });
            return;
        }
        // SSE Stream endpoint: GET /events
        if (pathname === "/events" && req.method === "GET") {
            const clientId = url.searchParams.get("clientId") || `sse_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            res.writeHead(200, {
                "Content-Type": "text/event-stream",
                "Cache-Control": "no-cache, no-transform",
                Connection: "keep-alive",
                "Access-Control-Allow-Origin": env.allowedOrigin,
                Vary: "Origin",
                "X-Accel-Buffering": "no",
            });
            res.write(": connected\n\n");
            sseManager.addClient(res, () => {
                void manager.listAccounts().then((accounts) => {
                    for (const acc of accounts) {
                        try {
                            manager.getInstance(acc.id).removeClient(clientId);
                        }
                        catch { }
                    }
                }).catch(() => { });
            });
            const accountId = url.searchParams.get("accountId");
            if (accountId) {
                manager.connectIfIdleWithCreds(accountId, "sse-attach").catch(() => { });
            }
            else {
                manager.connectAllIdleWithCreds("sse-attach").catch(() => { });
            }
            return;
        }
        try {
            // GET /instances
            if (pathname === "/instances" && req.method === "GET") {
                const instances = await manager.listAccounts();
                sendJson(res, 200, { success: true, instances });
                return;
            }
            // POST /instances
            if (pathname === "/instances" && req.method === "POST") {
                const body = await parseJsonBody(req);
                const inst = await manager.createAccount(body.name || "WhatsApp Account");
                sendJson(res, 201, { success: true, instance: inst });
                return;
            }
            // POST /purge
            if (pathname === "/purge" && req.method === "POST") {
                await manager.purgeAll();
                sendJson(res, 200, { success: true, message: "Purged all data" });
                return;
            }
            // POST /broadcast (internal broadcast)
            if (pathname === "/broadcast" && req.method === "POST") {
                const body = await parseJsonBody(req);
                sseManager.broadcast({
                    type: body.type,
                    accountId: body.accountId,
                    data: body.data,
                });
                sendJson(res, 200, { success: true });
                return;
            }
            // Matches /instances/:id/*
            const instMatch = pathname.match(/^\/instances\/([^/]+)(.*)$/);
            if (instMatch) {
                const id = decodeURIComponent(instMatch[1]);
                const subpath = instMatch[2] || "";
                // GET /instances/:id
                if (subpath === "" && req.method === "GET") {
                    const inst = await manager.getAccount(id);
                    if (!inst) {
                        sendJson(res, 404, { success: false, error: "Instance not found" });
                        return;
                    }
                    sendJson(res, 200, { success: true, instance: inst });
                    return;
                }
                // DELETE /instances/:id (unlink and delete)
                if (subpath === "" && req.method === "DELETE") {
                    await manager.unlink(id);
                    sendJson(res, 200, { success: true });
                    return;
                }
                // POST /instances/:id/connect
                if (subpath === "/connect" && req.method === "POST") {
                    const body = await parseJsonBody(req);
                    const inst = await manager.connect(id, Boolean(body.forceNewQR), "manual");
                    sendJson(res, 200, { success: true, instance: inst });
                    return;
                }
                // POST /instances/:id/disconnect
                if (subpath === "/disconnect" && req.method === "POST") {
                    await manager.disconnect(id);
                    sendJson(res, 200, { success: true, message: "Disconnected" });
                    return;
                }
                // POST /instances/:id/unlink
                if (subpath === "/unlink" && req.method === "POST") {
                    await manager.unlink(id);
                    sendJson(res, 200, { success: true, message: "Unlinked and purged" });
                    return;
                }
                // GET /instances/:id/chats
                if (subpath === "/chats" && req.method === "GET") {
                    const chats = await getChats(id);
                    sendJson(res, 200, { success: true, chats });
                    return;
                }
                // POST /instances/:id/chats (open or create contact chat)
                if (subpath === "/chats" && req.method === "POST") {
                    const body = await parseJsonBody(req);
                    if (!body.jid) {
                        sendJson(res, 400, { success: false, error: "Missing jid" });
                        return;
                    }
                    const canonicalJid = await resolveCanonicalJid(id, body.jid);
                    let chat = await getChat(id, canonicalJid);
                    if (!chat) {
                        const cleanNum = cleanJidNumber(canonicalJid);
                        const isGroup = canonicalJid.endsWith("@g.us");
                        const isCanonicalLid = canonicalJid.endsWith("@lid");
                        const contactRow = await getContact(id, canonicalJid);
                        const savedName = (contactRow?.name && isRealName(contactRow.name)) ? contactRow.name : null;
                        const phoneNumber = isGroup ? "Group" : isCanonicalLid ? undefined : `+${cleanNum}`;
                        chat = {
                            jid: canonicalJid,
                            name: savedName || (isGroup ? "Group Chat" : ""),
                            namePriority: savedName ? (contactRow?.namePriority || 5) : (isGroup ? 2 : 0),
                            phoneNumber,
                            lastMessage: "Conversation started",
                            timestamp: Date.now(),
                            unreadCount: 0,
                        };
                        await upsertChat(id, chat);
                        chat = (await getChat(id, canonicalJid)) || chat;
                    }
                    // Subscribe to presence if connected
                    const instance = manager.getInstance(id);
                    instance.subscribePresence(canonicalJid).catch(() => { });
                    sendJson(res, 200, { success: true, chat });
                    return;
                }
                // POST /instances/:id/chats/:jid/sync
                const syncMatch = subpath.match(/^\/chats\/([^/]+)\/sync$/);
                if (syncMatch && req.method === "POST") {
                    const chatJid = decodeURIComponent(syncMatch[1]);
                    const body = await parseJsonBody(req).catch(() => ({ trigger: undefined }));
                    const instance = manager.getInstance(id);
                    const result = await instance.fetchChatHistory(chatJid, body.trigger || "auto_open");
                    sendJson(res, 200, { success: result.success, reason: result.reason });
                    return;
                }
                // GET /instances/:id/avatar?jid=<jid>&size=preview|image
                if (subpath === "/avatar" && req.method === "GET") {
                    const jid = url.searchParams.get("jid");
                    const sizeParam = url.searchParams.get("size");
                    const size = sizeParam === "image" ? "image" : "preview";
                    if (!jid) {
                        sendJson(res, 400, { success: false, error: "Missing jid parameter" });
                        return;
                    }
                    const instance = manager.getInstance(id);
                    const avatar = await instance.getAvatarBuffer(jid, size);
                    if (!avatar) {
                        sendJson(res, 404, { success: false, error: "Avatar not available" });
                        return;
                    }
                    res.writeHead(200, {
                        "Content-Type": avatar.contentType,
                        "Content-Length": avatar.buffer.length,
                        "Cache-Control": "private, max-age=3600",
                    });
                    res.end(avatar.buffer);
                    return;
                }
                // PATCH /instances/:id/settings
                if (subpath === "/settings" && req.method === "PATCH") {
                    const body = await parseJsonBody(req);
                    const instance = manager.getInstance(id);
                    const updated = await instance.setShowOnline(Boolean(body.showOnline));
                    sendJson(res, 200, { success: true, instance: updated });
                    return;
                }
                // POST /instances/:id/presence-state
                if (subpath === "/presence-state" && req.method === "POST") {
                    const body = await parseJsonBody(req);
                    const instance = manager.getInstance(id);
                    await instance.updateTabVisibility(body.clientId || "default", Boolean(body.visible));
                    sendJson(res, 200, { success: true });
                    return;
                }
                // POST /instances/:id/chats/:jid (mark as read)
                // DELETE /instances/:id/chats/:jid (remove from active)
                const chatSubMatch = subpath.match(/^\/chats\/([^/]+)$/);
                if (chatSubMatch) {
                    const chatJid = decodeURIComponent(chatSubMatch[1]);
                    if (req.method === "POST") {
                        const body = await parseJsonBody(req).catch(() => ({ clientId: undefined }));
                        const clientId = body.clientId || req.headers["x-client-id"];
                        const instance = manager.getInstance(id);
                        await instance.markChatAsRead(chatJid, clientId);
                        instance.subscribePresence(chatJid).catch(() => { });
                        sendJson(res, 200, { success: true, message: "Marked as read" });
                        return;
                    }
                    if (req.method === "DELETE") {
                        await deleteChat(id, chatJid);
                        sendJson(res, 200, { success: true, message: "Chat removed" });
                        return;
                    }
                }
                // GET /instances/:id/contacts
                if (subpath === "/contacts" && req.method === "GET") {
                    const contacts = await getContacts(id);
                    sendJson(res, 200, { success: true, contacts });
                    return;
                }
                // POST /instances/:id/presence
                if (subpath === "/presence" && req.method === "POST") {
                    const body = await parseJsonBody(req);
                    const instance = manager.getInstance(id);
                    if (!instance.isOpen()) {
                        sendJson(res, 503, { ok: false, reason: "not connected" });
                        return;
                    }
                    if (body.chatJid && body.presence) {
                        await instance.sendPresence(body.chatJid, body.presence);
                    }
                    sendJson(res, 200, { ok: true, success: true });
                    return;
                }
                // POST /instances/:id/chats/close
                if (subpath === "/chats/close" && req.method === "POST") {
                    const body = await parseJsonBody(req).catch(() => ({
                        jid: undefined,
                        clientId: undefined,
                    }));
                    const instance = manager.getInstance(id);
                    const clientId = body.clientId || "default";
                    const closedJid = body.jid || instance.getClientActiveChat(clientId);
                    await instance.setClientActiveChat(clientId, null);
                    if (closedJid && !(await instance.hasActiveChat(closedJid))) {
                        await instance.cancelChatHistorySync(closedJid);
                    }
                    sendJson(res, 200, { success: true });
                    return;
                }
                // GET /instances/:id/messages
                if (subpath === "/messages" && req.method === "GET") {
                    const chatJid = url.searchParams.get("chat");
                    if (!chatJid) {
                        sendJson(res, 400, { success: false, error: "Missing chat parameter" });
                        return;
                    }
                    const beforeStr = url.searchParams.get("before");
                    const beforeSeqStr = url.searchParams.get("beforeSeq");
                    const limitStr = url.searchParams.get("limit");
                    const beforeTs = beforeStr ? parseInt(beforeStr, 10) : undefined;
                    const beforeSeq = beforeSeqStr ? parseInt(beforeSeqStr, 10) : undefined;
                    const limit = limitStr ? parseInt(limitStr, 10) : 50;
                    const [messages, historyComplete] = await Promise.all([
                        getMessages(id, chatJid, beforeTs, limit, beforeSeq),
                        isChatHistoryComplete(id, chatJid),
                    ]);
                    sendJson(res, 200, { success: true, messages, historyComplete });
                    return;
                }
                // POST /instances/:id/messages/forward
                if (subpath === "/messages/forward" && req.method === "POST") {
                    const body = await parseJsonBody(req);
                    if (!body.messageId || !Array.isArray(body.chatJids) || body.chatJids.length === 0) {
                        sendJson(res, 400, { success: false, error: "Missing messageId or chatJids" });
                        return;
                    }
                    if (body.chatJids.length > 5) {
                        sendJson(res, 400, { success: false, error: "Maximum 5 chats allowed per forward" });
                        return;
                    }
                    try {
                        const instance = manager.getInstance(id);
                        const results = await instance.forwardMessage(body.messageId, body.chatJids);
                        sendJson(res, 200, { success: true, results });
                        return;
                    }
                    catch (err) {
                        const error = err;
                        const statusCode = error?.statusCode ||
                            (error?.message?.includes("recovering")
                                ? 503
                                : error?.message?.includes("not linked")
                                    ? 400
                                    : 500);
                        logger.warn({ err, accountId: id, statusCode }, "forwardMessage failed in HTTP handler");
                        sendJson(res, statusCode, {
                            success: false,
                            error: error?.message || "Failed to forward message",
                        });
                        return;
                    }
                }
                // POST /instances/:id/messages
                if (subpath === "/messages" && req.method === "POST") {
                    const contentType = req.headers["content-type"] || "";
                    let recipient;
                    let text;
                    let caption;
                    let mediaBuffer;
                    let mediaMime;
                    let fileName;
                    let tempId;
                    let mediaType = "text";
                    if (contentType.includes("multipart/form-data")) {
                        const webReq = new Request("http://127.0.0.1" + req.url, {
                            method: req.method,
                            headers: req.headers,
                            body: Readable.toWeb(req),
                            duplex: "half",
                        });
                        const formData = await webReq.formData();
                        recipient = (formData.get("recipient") || formData.get("to")) || undefined;
                        text = formData.get("text") || undefined;
                        caption = formData.get("caption") || undefined;
                        tempId = formData.get("tempId") || undefined;
                        mediaType =
                            (formData.get("mediaType") || "document") ||
                                "document";
                        const file = formData.get("file");
                        if (file && typeof file === "object" && "arrayBuffer" in file) {
                            const isDoc = mediaType === "document";
                            const maxBytes = isDoc ? 100 * 1024 * 1024 : 16 * 1024 * 1024;
                            if (file.size > maxBytes) {
                                sendJson(res, 400, {
                                    success: false,
                                    error: `File size exceeds limit (${isDoc ? "100MB" : "16MB"})`,
                                });
                                return;
                            }
                            mediaBuffer = Buffer.from(await file.arrayBuffer());
                            mediaMime = file.type || "application/octet-stream";
                            fileName = file.name || "file";
                        }
                    }
                    else {
                        const body = await parseJsonBody(req);
                        recipient = body.recipient || body.to;
                        text = body.text;
                        caption = body.caption;
                        tempId = body.tempId;
                        mediaType = body.mediaType || "text";
                        mediaMime = body.mediaMime;
                        fileName = body.fileName;
                        if (body.mediaBase64) {
                            mediaBuffer = Buffer.from(body.mediaBase64, "base64");
                            const isDoc = body.mediaType === "document";
                            const maxBytes = isDoc ? 100 * 1024 * 1024 : 16 * 1024 * 1024;
                            if (mediaBuffer.length > maxBytes) {
                                sendJson(res, 400, {
                                    success: false,
                                    error: `File size exceeds limit (${isDoc ? "100MB" : "16MB"})`,
                                });
                                return;
                            }
                        }
                    }
                    if (!recipient) {
                        sendJson(res, 400, { success: false, error: "Missing recipient" });
                        return;
                    }
                    try {
                        const instance = manager.getInstance(id);
                        const msg = await instance.sendMessage(recipient, {
                            text,
                            caption,
                            mediaBuffer,
                            mediaMime,
                            fileName,
                            mediaType,
                            tempId,
                        });
                        sendJson(res, 200, { success: true, message: msg, tempId });
                        return;
                    }
                    catch (err) {
                        const error = err;
                        const statusCode = error?.statusCode ||
                            (error?.message?.includes("recovering")
                                ? 503
                                : error?.message?.includes("not linked")
                                    ? 400
                                    : 500);
                        logger.warn({ err, accountId: id, statusCode }, "sendMessage failed in HTTP handler");
                        sendJson(res, statusCode, {
                            success: false,
                            error: error?.message || "Failed to send message",
                        });
                        return;
                    }
                }
                // GET or POST /instances/:id/media/:messageId/download (Requirements 4 & 5)
                const downloadMatch = subpath.match(/^\/media\/([^/]+)\/download$/);
                if (downloadMatch && (req.method === "GET" || req.method === "POST")) {
                    const messageId = decodeURIComponent(downloadMatch[1]);
                    const accountDownloads = accountActiveDownloads.get(id) || 0;
                    if (totalActiveDownloads >= 10 || accountDownloads >= 2) {
                        sendJson(res, 429, { success: false, error: "Try again shortly" });
                        return;
                    }
                    totalActiveDownloads++;
                    accountActiveDownloads.set(id, accountDownloads + 1);
                    let downloadEnded = false;
                    const cleanupDownload = () => {
                        if (downloadEnded)
                            return;
                        downloadEnded = true;
                        totalActiveDownloads = Math.max(0, totalActiveDownloads - 1);
                        const current = accountActiveDownloads.get(id) || 1;
                        accountActiveDownloads.set(id, Math.max(0, current - 1));
                    };
                    res.on("close", cleanupDownload);
                    res.on("finish", cleanupDownload);
                    try {
                        const instance = manager.getInstance(id);
                        const isRetry = req.method === "POST" || req.url?.includes("retry=true");
                        const { stream, mime, size, fileName } = await instance.streamMediaDownload(messageId, isRetry);
                        // Forward client abort to terminate stream immediately
                        req.on("close", () => {
                            if (!res.writableEnded) {
                                if ("destroy" in stream && typeof stream.destroy === "function") {
                                    stream.destroy();
                                }
                            }
                        });
                        res.writeHead(200, {
                            "Content-Type": mime,
                            ...(size ? { "Content-Length": String(size) } : {}),
                            "Content-Disposition": `inline; filename="${encodeURIComponent(fileName || "media")}"`,
                            "Cache-Control": "public, max-age=31536000, immutable",
                        });
                        stream.pipe(res);
                        return;
                    }
                    catch (err) {
                        cleanupDownload();
                        const boomOutput = err?.output;
                        const error = err;
                        const statusCode = boomOutput?.statusCode || error?.statusCode || 500;
                        sendJson(res, statusCode, {
                            success: false,
                            error: error?.message || "Failed to download media",
                            ...(error?.data && typeof error.data === "object" ? error.data : {}),
                        });
                        return;
                    }
                }
            }
            sendJson(res, 404, { success: false, error: "Route not found" });
        }
        catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            logger.error({ err, path: pathname }, "Error handling HTTP request");
            sendJson(res, 500, { success: false, error: errMsg });
        }
    });
    return server;
}
