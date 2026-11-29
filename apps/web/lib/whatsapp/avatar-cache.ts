/**
 * Browser-side WhatsApp profile picture cache using IndexedDB.
 * - Keyed by accountId + jid
 * - 7-day expiry for valid images
 * - 24-hour negative cache ("no photo") for 404/401/privacy-hidden
 * - Per-account queue: max 3 in-flight requests, 300ms gap between starts
 */

const DB_NAME = "whatsapp_avatar_cache_v1";
const STORE_NAME = "avatars";
const POSITIVE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const NEGATIVE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_CONCURRENT_PER_ACCOUNT = 3;
const START_GAP_MS = 300;

interface CachedAvatarRecord {
  key: string;
  accountId: string;
  jid: string;
  status: "ok" | "missing";
  size: "preview" | "image";
  blob?: Blob;
  fetchedAt: number;
}

const memoryObjectUrls = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string | null>>();
const invalidationListeners = new Set<(accountId: string, jid: string) => void>();

interface QueueItem {
  accountId: string;
  jid: string;
  size: "preview" | "image";
  resolve: (url: string | null) => void;
}

const accountQueues = new Map<
  string,
  {
    pending: QueueItem[];
    inFlight: number;
    lastStartAt: number;
    timer: ReturnType<typeof setTimeout> | null;
  }
>();

function isIgnoredJid(jid: string): boolean {
  if (!jid) return true;
  if (jid === "status@broadcast" || jid.endsWith("@broadcast") || jid.endsWith("@newsletter")) {
    return true;
  }
  const num = jid.split("@")[0]?.split(":")[0] || "";
  if (!jid.endsWith("@g.us") && (num === "0" || num.length < 7 || jid === "0@s.whatsapp.net")) {
    return true;
  }
  return false;
}

function openAvatarDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB not available"));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readRecord(key: string): Promise<CachedAvatarRecord | null> {
  try {
    const db = await openAvatarDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as CachedAvatarRecord) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function writeRecord(record: CachedAvatarRecord): Promise<void> {
  try {
    const db = await openAvatarDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
}

async function deleteRecord(key: string): Promise<void> {
  try {
    const db = await openAvatarDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
}

export async function getCachedAvatarUrl(
  accountId: string,
  jid: string,
  desiredSize: "preview" | "image" = "preview"
): Promise<{ url: string | null; needsFetch: boolean }> {
  if (isIgnoredJid(jid)) return { url: null, needsFetch: false };
  const key = `${accountId}:${jid}`;

  const existingMem = memoryObjectUrls.get(key);
  const record = await readRecord(key);
  if (!record) {
    return { url: null, needsFetch: true };
  }

  const age = Date.now() - record.fetchedAt;
  if (record.status === "missing") {
    if (age < NEGATIVE_TTL_MS) {
      return { url: null, needsFetch: false };
    }
    return { url: null, needsFetch: true };
  }

  if (record.status === "ok" && record.blob) {
    if (age >= POSITIVE_TTL_MS) {
      return { url: existingMem || null, needsFetch: true };
    }
    let url = existingMem;
    if (!url) {
      url = URL.createObjectURL(record.blob);
      memoryObjectUrls.set(key, url);
    }
    // Upgrade preview -> image when requested for header, while returning cached preview immediately
    const needsUpgrade = desiredSize === "image" && record.size === "preview";
    return { url, needsFetch: needsUpgrade };
  }

  return { url: null, needsFetch: true };
}

function processQueue(accountId: string): void {
  const q = accountQueues.get(accountId);
  if (!q || q.pending.length === 0 || q.inFlight >= MAX_CONCURRENT_PER_ACCOUNT) {
    return;
  }

  const now = Date.now();
  const elapsed = now - q.lastStartAt;
  if (elapsed < START_GAP_MS) {
    if (!q.timer) {
      q.timer = setTimeout(() => {
        q.timer = null;
        processQueue(accountId);
      }, START_GAP_MS - elapsed);
    }
    return;
  }

  const item = q.pending.shift();
  if (!item) return;

  q.inFlight++;
  q.lastStartAt = Date.now();

  (async () => {
    const key = `${item.accountId}:${item.jid}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10_000);
    try {
      const resp = await fetch(
        `/api/whatsapp/instances/${encodeURIComponent(item.accountId)}/avatar?jid=${encodeURIComponent(
          item.jid
        )}&size=${item.size}`,
        { signal: controller.signal }
      );

      if (resp.ok) {
        const blob = await resp.blob();
        if (blob.size > 0) {
          await writeRecord({
            key,
            accountId: item.accountId,
            jid: item.jid,
            status: "ok",
            size: item.size,
            blob,
            fetchedAt: Date.now(),
          });
          const oldUrl = memoryObjectUrls.get(key);
          const newUrl = URL.createObjectURL(blob);
          memoryObjectUrls.set(key, newUrl);
          if (oldUrl && oldUrl !== newUrl) {
            setTimeout(() => URL.revokeObjectURL(oldUrl), 2000);
          }
          item.resolve(newUrl);
          return;
        }
      }

      // 404, 401, privacy-hidden, or empty -> remember "no photo" for 24h
      await writeRecord({
        key,
        accountId: item.accountId,
        jid: item.jid,
        status: "missing",
        size: item.size,
        fetchedAt: Date.now(),
      });
      item.resolve(null);
    } catch {
      // Timeout or network error -> remember "no photo" for 24h
      await writeRecord({
        key,
        accountId: item.accountId,
        jid: item.jid,
        status: "missing",
        size: item.size,
        fetchedAt: Date.now(),
      });
      item.resolve(null);
    } finally {
      clearTimeout(timeoutId);
      q.inFlight--;
      processQueue(accountId);
    }
  })();

  // Schedule next item if slots remain
  if (q.pending.length > 0 && q.inFlight < MAX_CONCURRENT_PER_ACCOUNT) {
    processQueue(accountId);
  }
}

export function fetchAvatarWithQueue(
  accountId: string,
  jid: string,
  size: "preview" | "image" = "preview"
): Promise<string | null> {
  if (isIgnoredJid(jid)) return Promise.resolve(null);

  const reqKey = `${accountId}:${jid}:${size}`;
  const existing = inFlightRequests.get(reqKey);
  if (existing) return existing;

  const promise = (async () => {
    const cached = await getCachedAvatarUrl(accountId, jid, size);
    if (!cached.needsFetch) {
      return cached.url;
    }

    return await new Promise<string | null>((resolve) => {
      let q = accountQueues.get(accountId);
      if (!q) {
        q = { pending: [], inFlight: 0, lastStartAt: 0, timer: null };
        accountQueues.set(accountId, q);
      }
      q.pending.push({ accountId, jid, size, resolve });
      processQueue(accountId);
    });
  })().finally(() => {
    inFlightRequests.delete(reqKey);
  });

  inFlightRequests.set(reqKey, promise);
  return promise;
}

export async function invalidateAvatarCache(accountId: string, jid: string): Promise<void> {
  const key = `${accountId}:${jid}`;
  const oldUrl = memoryObjectUrls.get(key);
  if (oldUrl) {
    memoryObjectUrls.delete(key);
    setTimeout(() => URL.revokeObjectURL(oldUrl), 2000);
  }
  await deleteRecord(key);
  for (const cb of invalidationListeners) {
    try {
      cb(accountId, jid);
    } catch {}
  }
}

export function subscribeAvatarInvalidation(cb: (accountId: string, jid: string) => void): () => void {
  invalidationListeners.add(cb);
  return () => {
    invalidationListeners.delete(cb);
  };
}
