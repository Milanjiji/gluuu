/**
 * Browser-side media caching using IndexedDB with LRU eviction.
 * Stores downloaded Blobs keyed by accountId + messageId.
 */

// Easy to change configurable cache limit (Requirement 6: 500 MB)
export const MAX_MEDIA_CACHE_BYTES = 500 * 1024 * 1024; // 500 MB

const DB_NAME = "whatsapp_media_cache_v1";
const STORE_NAME = "media";

let persistenceRequested = false;

export function initStoragePersistence(): void {
  if (persistenceRequested) return;
  if (typeof window === "undefined" || typeof navigator === "undefined") return;
  persistenceRequested = true;

  if (navigator.storage && typeof navigator.storage.persist === "function") {
    navigator.storage.persist().catch(() => {});
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB not available"));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "key" });
        store.createIndex("by_accessed", "accessedAt", { unique: false });
        store.createIndex("by_account", "accountId", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export interface CachedMediaItem {
  key: string;
  accountId: string;
  messageId: string;
  blob: Blob;
  mimeType: string;
  size: number;
  accessedAt: number;
}

/**
 * Retrieve a cached media Blob for an account and message ID.
 * Returns null if not cached or evicted.
 * Updates accessedAt on access for LRU tracking.
 */
export async function getCachedMediaBlob(
  accountId: string,
  messageId: string
): Promise<Blob | null> {
  try {
    initStoragePersistence();
    const db = await openDb();
    const key = `${accountId}:${messageId}`;

    return await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(key);

      getReq.onsuccess = () => {
        const record = getReq.result as CachedMediaItem | undefined;
        if (!record || !record.blob) {
          resolve(null);
          return;
        }

        // Update accessedAt for LRU
        record.accessedAt = Date.now();
        store.put(record);
        resolve(record.blob);
      };

      getReq.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/**
 * Save a downloaded or sent Blob to the browser cache with LRU eviction.
 */
export async function saveMediaToCache(
  accountId: string,
  messageId: string,
  blob: Blob,
  mimeType: string
): Promise<void> {
  try {
    initStoragePersistence();
    const db = await openDb();
    const key = `${accountId}:${messageId}`;
    const newSize = blob.size;

    // 1. Check total size and evict least recently used items if necessary
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const index = store.index("by_accessed");

      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const items = (getAllReq.result || []) as CachedMediaItem[];
        let totalBytes = items.reduce((acc, it) => acc + (it.size || 0), 0);

        if (totalBytes + newSize <= MAX_MEDIA_CACHE_BYTES) {
          resolve();
          return;
        }

        // Need eviction: open cursor ordered by accessedAt ascending (oldest first)
        const cursorReq = index.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor && totalBytes + newSize > MAX_MEDIA_CACHE_BYTES) {
            const item = cursor.value as CachedMediaItem;
            // Don't evict the one we are about to update
            if (item.key !== key) {
              totalBytes -= item.size || 0;
              cursor.delete();
            }
            cursor.continue();
          } else {
            resolve();
          }
        };
        cursorReq.onerror = () => resolve();
      };
      getAllReq.onerror = () => resolve();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    // 2. Put the new record
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);

      const record: CachedMediaItem = {
        key,
        accountId,
        messageId,
        blob,
        mimeType,
        size: newSize,
        accessedAt: Date.now(),
      };

      store.put(record);
      tx.oncomplete = () => {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("wa:media-cache-updated"));
        }
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn("Failed to save media to cache:", err);
  }
}

/**
 * Get current storage usage of downloaded media in MB.
 */
export async function getMediaCacheUsage(): Promise<{
  totalBytes: number;
  totalMB: string;
  count: number;
}> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();

      req.onsuccess = () => {
        const items = (req.result || []) as CachedMediaItem[];
        const totalBytes = items.reduce((acc, it) => acc + (it.size || 0), 0);
        const totalMB = (totalBytes / (1024 * 1024)).toFixed(1);
        resolve({ totalBytes, totalMB, count: items.length });
      };

      req.onerror = () => resolve({ totalBytes: 0, totalMB: "0.0", count: 0 });
    });
  } catch {
    return { totalBytes: 0, totalMB: "0.0", count: 0 };
  }
}

/**
 * Wipe all downloaded media from IndexedDB cache.
 * Dispatches event so UI immediately reverts to thumbnail + download buttons.
 */
export async function clearMediaCache(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      tx.oncomplete = () => {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("wa:media-cache-cleared"));
          window.dispatchEvent(new CustomEvent("wa:media-cache-updated"));
        }
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn("Failed to clear media cache:", err);
  }
}
