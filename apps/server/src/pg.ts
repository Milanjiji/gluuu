import pg, { type Pool as PoolType, type PoolClient, type QueryResult, type QueryResultRow } from "pg";
import { getEnv } from "./env.js";
import { logger } from "./logger.js";

const { Pool } = pg;

// Parse PostgreSQL BIGINT (OID 20) as JavaScript number so timestamps are always numbers, not strings
pg.types.setTypeParser(20, (val: string) => Number(val));

let pool: PoolType | null = null;

function shouldUseSsl(databaseUrl: string): boolean {
  if (databaseUrl.includes("sslmode=disable")) return false;
  if (databaseUrl.includes("sslmode=require")) return true;
  if (databaseUrl.includes("127.0.0.1") || databaseUrl.includes("localhost")) return false;
  return true;
}

export function getPool(): PoolType {
  if (pool) return pool;
  const { databaseUrl } = getEnv();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not configured");
  }

  pool = new Pool({
    connectionString: databaseUrl,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
    ssl: shouldUseSsl(databaseUrl) ? { rejectUnauthorized: false } : undefined,
  });

  pool.on("error", (err) => {
    logger.error({ err: err.message }, "Unexpected idle Postgres client error");
  });

  return pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback error
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function checkDbHealth(): Promise<"ok" | "down"> {
  try {
    await getPool().query("SELECT 1");
    return "ok";
  } catch {
    return "down";
  }
}

export async function connectWithRetry(maxAttempts = 3): Promise<void> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await getPool().query("SELECT 1");
      logger.info("Connected to PostgreSQL database");
      return;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      logger.warn(
        { attempt, maxAttempts, error: msg },
        "PostgreSQL connection attempt failed"
      );
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 1000));
      }
    }
  }

  const finalMsg = lastErr instanceof Error ? lastErr.message : String(lastErr);
  throw new Error(
    `Failed to connect to PostgreSQL after ${maxAttempts} attempts: ${finalMsg}`
  );
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
