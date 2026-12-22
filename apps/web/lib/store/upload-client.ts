"use client";

export interface UploadImageResult {
  url?: string;
  error?: string;
}

/**
 * Uploads an image to /api/store/upload via XMLHttpRequest so callers receive
 * real-time upload progress (0..100).
 */
export function uploadImageWithProgress(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadImageResult> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/store/upload", true);

    xhr.upload.onprogress = (event) => {
      if (!onProgress) return;
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(99, Math.max(1, Math.round((event.loaded / event.total) * 100)));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      onProgress?.(100);
      try {
        const parsed = JSON.parse(xhr.responseText || "{}") as {
          url?: string;
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && parsed.url) {
          resolve({ url: parsed.url });
        } else {
          resolve({ error: parsed.error || `Upload failed (${xhr.status}).` });
        }
      } catch {
        resolve({ error: `Upload failed (${xhr.status}).` });
      }
    };

    xhr.onerror = () => {
      resolve({ error: "Network error while uploading image." });
    };

    const fd = new FormData();
    fd.append("file", file);
    onProgress?.(5);
    xhr.send(fd);
  });
}
