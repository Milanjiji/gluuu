import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateEnv } from "./env.js";
import { closePool, connectWithRetry, getPool, withTransaction } from "./pg.js";
import { logger } from "./logger.js";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export async function runMigrations() {
    const migrationsDir = path.resolve(__dirname, "..", "migrations");
    if (!fs.existsSync(migrationsDir)) {
        logger.warn({ migrationsDir }, "No migrations directory found");
        return;
    }
    await getPool().query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE schema_migrations ENABLE ROW LEVEL SECURITY;
  `);
    const appliedRes = await getPool().query("SELECT version FROM schema_migrations");
    const applied = new Set(appliedRes.rows.map((r) => r.version));
    const files = fs
        .readdirSync(migrationsDir)
        .filter((f) => f.endsWith(".sql"))
        .sort();
    for (const file of files) {
        if (applied.has(file))
            continue;
        const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
        logger.info({ migration: file }, "Applying PostgreSQL migration");
        await withTransaction(async (client) => {
            await client.query(sql);
            await client.query("INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING", [file]);
        });
        logger.info({ migration: file }, "Applied PostgreSQL migration");
    }
}
// Allow standalone execution: npm run migrate -w apps/wa-service
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
    (async () => {
        validateEnv();
        await connectWithRetry();
        await runMigrations();
        await closePool();
        logger.info("Migrations complete");
    })().catch((err) => {
        logger.fatal({ err: err instanceof Error ? err.message : String(err) }, "Migration failed");
        process.exit(1);
    });
}
