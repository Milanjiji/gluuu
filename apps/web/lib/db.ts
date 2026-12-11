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

export function getEffectiveDatabaseUrl(): string {
  // TEST SAFETY: when DB-backed tests are requested, they must run against
  // TEST_DATABASE_URL only — never fall back to the live DATABASE_URL.
  const testRequested =
    process.env.RUN_DB_TESTS === "1" || process.env.RUN_PERF_TESTS === "1";
  if (testRequested) {
    const testUrl = process.env.TEST_DATABASE_URL?.trim();
    if (!testUrl) {
      throw new Error(
        "TEST_DATABASE_URL is required to run database tests (RUN_DB_TESTS=1 / RUN_PERF_TESTS=1). " +
          "Refusing to run tests against DATABASE_URL. " +
          "Set TEST_DATABASE_URL to a disposable test database and re-run."
      );
    }
    if (process.env.RUN_PERF_TESTS === "1") {
      const isLiveHost =
        testUrl.includes("pooler.supabase.com") ||
        testUrl.includes("supabase.co") ||
        testUrl.includes("supabase.com");
      if (isLiveHost) {
        throw new Error(
          "RUN_PERF_TESTS=1 refuses to run against a Supabase/live URL in TEST_DATABASE_URL. " +
            "Point TEST_DATABASE_URL at a local/disposable test database."
        );
      }
    }
    return testUrl;
  }
  return process.env.TEST_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim() || "";
}

export function getPool(): Pool {
  if (globalForDb.__gluuuWebPgPool) return globalForDb.__gluuuWebPgPool;

  const databaseUrl = getEffectiveDatabaseUrl();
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
