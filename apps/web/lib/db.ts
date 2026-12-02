import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

function shouldUseSsl(databaseUrl: string): boolean {
  if (databaseUrl.includes("sslmode=disable")) return false;
  if (databaseUrl.includes("sslmode=require")) return true;
  if (databaseUrl.includes("127.0.0.1") || databaseUrl.includes("localhost")) return false;
  return true;
}

const globalForDb = globalThis as unknown as {
  __gluuuWebPgPool?: Pool;
};

export function getPool(): Pool {
  if (globalForDb.__gluuuWebPgPool) return globalForDb.__gluuuWebPgPool;

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL environment variable is required");
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    max: 3,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
    ssl: shouldUseSsl(databaseUrl) ? { rejectUnauthorized: false } : undefined,
  });

  if (process.env.NODE_ENV !== "production") {
    globalForDb.__gluuuWebPgPool = pool;
  }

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
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  if (globalForDb.__gluuuWebPgPool) {
    await globalForDb.__gluuuWebPgPool.end();
    globalForDb.__gluuuWebPgPool = undefined;
  }
}
