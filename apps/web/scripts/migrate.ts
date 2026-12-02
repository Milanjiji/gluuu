import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closePool, getPool, withTransaction } from "../lib/db";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadEnvFiles() {
  if (typeof process.loadEnvFile !== "function") return;
  const candidates = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), ".env.local"),
    path.resolve(__dirname, "..", ".env"),
    path.resolve(__dirname, "..", ".env.local"),
    path.resolve(__dirname, "..", "..", "..", ".env"),
  ];
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      try {
        process.loadEnvFile(filePath);
      } catch {
        // Ignore optional malformed env files
      }
    }
  }
}

async function runMigrations(): Promise<void> {
  loadEnvFiles();

  const migrationsDir = path.resolve(__dirname, "..", "migrations");
  if (!fs.existsSync(migrationsDir)) {
    console.warn(`[web:migrate] No migrations directory found at ${migrationsDir}`);
    return;
  }

  await getPool().query(`
    CREATE TABLE IF NOT EXISTS web_schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE web_schema_migrations ENABLE ROW LEVEL SECURITY;
  `);

  const appliedRes = await getPool().query<{ version: string }>(
    "SELECT version FROM web_schema_migrations"
  );
  const applied = new Set(appliedRes.rows.map((r) => r.version));

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    console.log(`[web:migrate] Applying ${file}...`);
    await withTransaction(async (client) => {
      await client.query(sql);
      await client.query(
        "INSERT INTO web_schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING",
        [file]
      );
    });
    console.log(`[web:migrate] Applied ${file}`);
  }
}

runMigrations()
  .then(async () => {
    await closePool();
    console.log("[web:migrate] Migrations complete");
  })
  .catch(async (err) => {
    console.error("[web:migrate] Migration failed:", err);
    await closePool().catch(() => {});
    process.exit(1);
  });
