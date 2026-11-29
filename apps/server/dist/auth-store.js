import crypto from "node:crypto";
import { BufferJSON, initAuthCreds, makeCacheableSignalKeyStore, proto, } from "@whiskeysockets/baileys";
import { getEnv } from "./env.js";
import { logger } from "./logger.js";
import { query, withTransaction } from "./pg.js";
import { isAccountClosing } from "./write-queue.js";
const ALGO = "aes-256-gcm";
const RETRY_DELAYS_MS = [500, 1000, 2000, 4000, 8000];
function getKeyBuffer() {
    const raw = getEnv().credsEncryptionKey;
    const buf = Buffer.from(raw, "base64");
    if (buf.length !== 32) {
        throw new Error("CREDS_ENCRYPTION_KEY must be a base64-encoded 32-byte key");
    }
    return buf;
}
function encryptJson(value) {
    const key = getKeyBuffer();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(ALGO, key, iv);
    const plaintext = JSON.stringify(value, BufferJSON.replacer);
    const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}
function decryptJson(payload) {
    const parts = payload.split(":");
    if (parts.length !== 4 || parts[0] !== "v1") {
        throw new Error("Unsupported encrypted auth payload format");
    }
    const key = getKeyBuffer();
    const iv = Buffer.from(parts[1], "base64");
    const tag = Buffer.from(parts[2], "base64");
    const ciphertext = Buffer.from(parts[3], "base64");
    const decipher = crypto.createDecipheriv(ALGO, key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    return JSON.parse(decrypted, BufferJSON.reviver);
}
async function accountExists(accountId) {
    if (isAccountClosing(accountId))
        return false;
    const res = await query("SELECT 1 FROM accounts WHERE id = $1 LIMIT 1", [accountId]);
    return res.rows.length > 0;
}
async function retryDbWrite(label, accountId, fn) {
    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
        if (isAccountClosing(accountId)) {
            logger.debug({ accountId }, `${label} skipped: account is closing`);
            return false;
        }
        try {
            await fn();
            return true;
        }
        catch (err) {
            const pgCode = err?.code;
            if (pgCode === "23503") {
                // Foreign key violation: account was deleted/unlinked; drop silently without retrying
                logger.debug({ accountId }, `${label} dropped: account row no longer exists (23503)`);
                return false;
            }
            const msg = err instanceof Error ? err.message : String(err);
            logger.error({ accountId, attempt: attempt + 1, maxAttempts: RETRY_DELAYS_MS.length + 1, err: msg }, `${label} DB write failed`);
            if (attempt < RETRY_DELAYS_MS.length) {
                await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
            }
        }
    }
    return false;
}
export async function hasAuthCreds(accountId) {
    const res = await query("SELECT 1 FROM wa_auth_keys WHERE account_id = $1 AND key_type = 'creds' AND key_id = 'default' LIMIT 1", [accountId]);
    return res.rows.length > 0;
}
export async function deleteAuthState(accountId) {
    await query("DELETE FROM wa_auth_keys WHERE account_id = $1", [accountId]);
}
export async function usePostgresAuthState(accountId) {
    const credsRes = await query("SELECT encrypted_value FROM wa_auth_keys WHERE account_id = $1 AND key_type = 'creds' AND key_id = 'default' LIMIT 1", [accountId]);
    let creds;
    if (credsRes.rows.length > 0) {
        try {
            creds = decryptJson(credsRes.rows[0].encrypted_value);
        }
        catch (err) {
            logger.error({ err, accountId }, "Failed to decrypt stored creds; initializing fresh creds");
            creds = initAuthCreds();
        }
    }
    else {
        creds = initAuthCreds();
    }
    // Coalesce concurrent saveCreds calls and always persist the latest in-memory creds
    let credsSaveInFlight = null;
    let credsSaveDirty = false;
    const saveCreds = async () => {
        credsSaveDirty = true;
        if (credsSaveInFlight) {
            return credsSaveInFlight;
        }
        credsSaveInFlight = (async () => {
            try {
                while (credsSaveDirty) {
                    credsSaveDirty = false;
                    // Snapshot latest encrypted payload at write time (re-encrypts newest creds on each retry)
                    const ok = await retryDbWrite("saveCreds", accountId, async () => {
                        if (!(await accountExists(accountId))) {
                            logger.debug({ accountId }, "saveCreds skipped: account no longer exists");
                            return;
                        }
                        const encrypted = encryptJson(creds);
                        const now = Date.now();
                        await query(`INSERT INTO wa_auth_keys (account_id, key_type, key_id, encrypted_value, updated_at)
               VALUES ($1, 'creds', 'default', $2, $3)
               ON CONFLICT (account_id, key_type, key_id) DO UPDATE SET
                 encrypted_value = EXCLUDED.encrypted_value,
                 updated_at = EXCLUDED.updated_at`, [accountId, encrypted, now]);
                    });
                    if (!ok) {
                        // Keep dirty flag true so next creds.update will retry saving latest creds
                        credsSaveDirty = true;
                        break;
                    }
                }
            }
            finally {
                credsSaveInFlight = null;
            }
        })();
        return credsSaveInFlight;
    };
    const baseKeyStore = {
        get: async (type, ids) => {
            const result = {};
            if (ids.length === 0)
                return result;
            try {
                const res = await query(`SELECT key_id, encrypted_value
           FROM wa_auth_keys
           WHERE account_id = $1 AND key_type = $2 AND key_id = ANY($3::text[])`, [accountId, String(type), ids]);
                for (const row of res.rows) {
                    try {
                        let value = decryptJson(row.encrypted_value);
                        if (type === "app-state-sync-key" && value) {
                            value = proto.Message.AppStateSyncKeyData.fromObject(value);
                        }
                        result[row.key_id] = value;
                    }
                    catch (err) {
                        logger.error({ err, accountId, keyType: type, keyId: row.key_id }, "Failed to decrypt auth key");
                    }
                }
            }
            catch (err) {
                logger.error({ err, accountId, keyType: type }, "Failed to read auth keys from DB");
            }
            return result;
        },
        set: async (data) => {
            const upserts = [];
            const deletes = [];
            for (const category of Object.keys(data)) {
                const entries = data[category];
                if (!entries)
                    continue;
                for (const id of Object.keys(entries)) {
                    const val = entries[id];
                    if (val !== null && val !== undefined) {
                        upserts.push({
                            keyType: String(category),
                            keyId: id,
                            encrypted: encryptJson(val),
                        });
                    }
                    else {
                        deletes.push({
                            keyType: String(category),
                            keyId: id,
                        });
                    }
                }
            }
            if (upserts.length === 0 && deletes.length === 0)
                return;
            await retryDbWrite("keys.set", accountId, async () => {
                if (!(await accountExists(accountId))) {
                    logger.debug({ accountId }, "keys.set skipped: account no longer exists");
                    return;
                }
                const now = Date.now();
                await withTransaction(async (client) => {
                    if (upserts.length > 0) {
                        const CHUNK = 500;
                        for (let i = 0; i < upserts.length; i += CHUNK) {
                            const slice = upserts.slice(i, i + CHUNK);
                            await client.query(`INSERT INTO wa_auth_keys (account_id, key_type, key_id, encrypted_value, updated_at)
                 SELECT $1, t, k, v, $5
                 FROM unnest($2::text[], $3::text[], $4::text[]) AS x(t, k, v)
                 ON CONFLICT (account_id, key_type, key_id) DO UPDATE SET
                   encrypted_value = EXCLUDED.encrypted_value,
                   updated_at = EXCLUDED.updated_at`, [
                                accountId,
                                slice.map((u) => u.keyType),
                                slice.map((u) => u.keyId),
                                slice.map((u) => u.encrypted),
                                now,
                            ]);
                        }
                    }
                    if (deletes.length > 0) {
                        const CHUNK = 500;
                        for (let i = 0; i < deletes.length; i += CHUNK) {
                            const slice = deletes.slice(i, i + CHUNK);
                            await client.query(`DELETE FROM wa_auth_keys w
                 USING unnest($2::text[], $3::text[]) AS d(t, k)
                 WHERE w.account_id = $1 AND w.key_type = d.t AND w.key_id = d.k`, [
                                accountId,
                                slice.map((d) => d.keyType),
                                slice.map((d) => d.keyId),
                            ]);
                        }
                    }
                });
            });
        },
    };
    return {
        state: {
            creds,
            keys: makeCacheableSignalKeyStore(baseKeyStore, logger),
        },
        saveCreds,
    };
}
