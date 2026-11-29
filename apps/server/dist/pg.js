import pg from "pg";
import { getEnv } from "./env.js";
import { logger } from "./logger.js";
const { Pool } = pg;
// Parse PostgreSQL BIGINT (OID 20) as JavaScript number so timestamps are always numbers, not strings
pg.types.setTypeParser(20, (val) => Number(val));
let pool = null;
function shouldUseSsl(databaseUrl) {
    if (databaseUrl.includes("sslmode=disable"))
        return false;
    if (databaseUrl.includes("sslmode=require"))
        return true;
    if (databaseUrl.includes("127.0.0.1") || databaseUrl.includes("localhost"))
        return false;
    return true;
}
export function getPool() {
    if (pool)
        return pool;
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
export async function query(text, params) {
    return getPool().query(text, params);
}
export async function withTransaction(fn) {
    const client = await getPool().connect();
    try {
        await client.query("BEGIN");
        const result = await fn(client);
        await client.query("COMMIT");
        return result;
    }
    catch (err) {
        try {
            await client.query("ROLLBACK");
        }
        catch {
            // Ignore rollback error
        }
        throw err;
    }
    finally {
        client.release();
    }
}
export async function checkDbHealth() {
    try {
        await getPool().query("SELECT 1");
        return "ok";
    }
    catch {
        return "down";
    }
}
export async function connectWithRetry(maxAttempts = 3) {
    let lastErr;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            await getPool().query("SELECT 1");
            logger.info("Connected to PostgreSQL database");
            return;
        }
        catch (err) {
            lastErr = err;
            const msg = err instanceof Error ? err.message : String(err);
            logger.warn({ attempt, maxAttempts, error: msg }, "PostgreSQL connection attempt failed");
            if (attempt < maxAttempts) {
                await new Promise((r) => setTimeout(r, attempt * 1000));
            }
        }
    }
    const finalMsg = lastErr instanceof Error ? lastErr.message : String(lastErr);
    throw new Error(`Failed to connect to PostgreSQL after ${maxAttempts} attempts: ${finalMsg}`);
}
export async function closePool() {
    if (pool) {
        await pool.end();
        pool = null;
    }
}
