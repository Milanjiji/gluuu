import { query } from "@/lib/db";

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  retryAfterMinutes: number;
}

export function getClientIp(headers: Headers | Record<string, string | string[] | undefined>): string {
  let xff: string | undefined;
  if (headers instanceof Headers) {
    xff = headers.get("x-forwarded-for") ?? undefined;
  } else {
    const raw = headers["x-forwarded-for"];
    xff = Array.isArray(raw) ? raw[0] : raw;
  }

  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return "127.0.0.1";
}

function getWindowStart(windowSeconds: number): Date {
  const nowSec = Math.floor(Date.now() / 1000);
  const bucketSec = Math.floor(nowSec / windowSeconds) * windowSeconds;
  return new Date(bucketSec * 1000);
}

function getRetryAfterMinutes(windowStart: Date, windowSeconds: number): number {
  const windowEndMs = windowStart.getTime() + windowSeconds * 1000;
  const remainingMs = Math.max(1000, windowEndMs - Date.now());
  return Math.max(1, Math.ceil(remainingMs / 60_000));
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const windowStart = getWindowStart(windowSeconds);
  const res = await query<{ count: number }>(
    `SELECT count FROM auth_rate_limits WHERE key = $1 AND window_start = $2`,
    [key, windowStart.toISOString()]
  );
  const count = res.rows[0]?.count ?? 0;
  return {
    allowed: count < limit,
    count,
    retryAfterMinutes: getRetryAfterMinutes(windowStart, windowSeconds),
  };
}

export async function incrementRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const windowStart = getWindowStart(windowSeconds);
  const res = await query<{ count: number }>(
    `INSERT INTO auth_rate_limits (key, window_start, count)
     VALUES ($1, $2, 1)
     ON CONFLICT (key, window_start)
     DO UPDATE SET count = auth_rate_limits.count + 1
     RETURNING count`,
    [key, windowStart.toISOString()]
  );
  const count = res.rows[0]?.count ?? 1;
  return {
    allowed: count <= limit,
    count,
    retryAfterMinutes: getRetryAfterMinutes(windowStart, windowSeconds),
  };
}

export async function clearRateLimit(key: string, windowSeconds: number): Promise<void> {
  const windowStart = getWindowStart(windowSeconds);
  await query(
    `DELETE FROM auth_rate_limits WHERE key = $1 AND window_start = $2`,
    [key, windowStart.toISOString()]
  );
}
