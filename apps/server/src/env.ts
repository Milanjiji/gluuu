import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load .env from service root or workspace root if available
function loadEnvFiles() {
  if (typeof process.loadEnvFile !== "function") return;
  const candidates = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), ".env.local"),
    path.resolve(__dirname, "..", ".env"),
    path.resolve(__dirname, "..", "..", "..", ".env"),
  ];
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      try {
        process.loadEnvFile(filePath);
      } catch {
        // Ignore malformed or unreadable optional env files
      }
    }
  }
}

loadEnvFiles();

export interface ServerEnvConfig {
  port: number;
  host: string;
  secret: string;
  tokenSigningSecret: string;
  allowedOrigin: string;
  databaseUrl: string;
  credsEncryptionKey: string;
}

/**
 * Validates required environment variables at startup without ever logging secret values.
 * Exits the process with a clear error naming any missing or invalid variable.
 */
export function validateEnv(): ServerEnvConfig {
  const renamedVars: Array<[string, string]> = [
    ["WA_SECRET", "SERVER_SECRET"],
    ["WA_HOST", "SERVER_HOST"],
    ["WA_ALLOWED_ORIGIN", "SERVER_ALLOWED_ORIGIN"],
  ];

  for (const [oldName, newName] of renamedVars) {
    if (process.env[oldName]?.trim() && !process.env[newName]?.trim()) {
      console.error(
        `[server] ${oldName} was renamed to ${newName}. Update your .env file.`
      );
      process.exit(1);
    }
  }

  const required = [
    "SERVER_SECRET",
    "SERVER_TOKEN_SIGNING_SECRET",
    "DATABASE_URL",
    "CREDS_ENCRYPTION_KEY",
  ] as const;
  const missing: string[] = [];

  for (const key of required) {
    const val = process.env[key]?.trim();
    if (!val) {
      missing.push(key);
    }
  }

  if (missing.length > 0) {
    console.error(
      `[server] Missing required environment variable(s): ${missing.join(", ")}. ` +
        `Check apps/server/.env.example for required configuration.`
    );
    process.exit(1);
  }

  const credsKeyRaw = process.env.CREDS_ENCRYPTION_KEY!.trim();
  const credsKeyBuf = Buffer.from(credsKeyRaw, "base64");
  if (credsKeyBuf.length !== 32) {
    console.error(
      "[server] Invalid CREDS_ENCRYPTION_KEY: must be a base64-encoded 32-byte key " +
        "(generate with: npm run gen:key -w apps/server)."
    );
    process.exit(1);
  }

  const portRaw = process.env.PORT || process.env.WA_PORT || "4001";
  const port = parseInt(portRaw, 10);
  if (!Number.isFinite(port) || port <= 0) {
    console.error("[server] Invalid PORT / WA_PORT: must be a positive integer.");
    process.exit(1);
  }

  return {
    port,
    host: (process.env.SERVER_HOST || "127.0.0.1").trim(),
    secret: process.env.SERVER_SECRET!.trim(),
    tokenSigningSecret: process.env.SERVER_TOKEN_SIGNING_SECRET!.trim(),
    allowedOrigin: (process.env.SERVER_ALLOWED_ORIGIN || "http://localhost:3000").trim().replace(/\/+$/, ""),
    databaseUrl: process.env.DATABASE_URL!.trim(),
    credsEncryptionKey: credsKeyRaw,
  };
}

export function getEnv(): ServerEnvConfig {
  return {
    port: parseInt(process.env.PORT || process.env.WA_PORT || "4001", 10),
    host: (process.env.SERVER_HOST || "127.0.0.1").trim(),
    secret: (process.env.SERVER_SECRET || "").trim(),
    tokenSigningSecret: (process.env.SERVER_TOKEN_SIGNING_SECRET || "").trim(),
    allowedOrigin: (process.env.SERVER_ALLOWED_ORIGIN || "http://localhost:3000").trim().replace(/\/+$/, ""),
    databaseUrl: (process.env.DATABASE_URL || "").trim(),
    credsEncryptionKey: (process.env.CREDS_ENCRYPTION_KEY || "").trim(),
  };
}
