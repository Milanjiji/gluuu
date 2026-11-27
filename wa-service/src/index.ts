import fs from "node:fs";
import path from "node:path";
import { manager } from "./manager";
import { createServer } from "./server";
import { logger } from "./logger";
import { runStartupDatabaseCleanup } from "./db";

// Load environment variables natively if available in Node
if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile();
  } catch {}
}

const WA_PORT = parseInt(process.env.WA_PORT || "4001", 10);
const HOST = "127.0.0.1";

async function main() {
  logger.info("Starting WhatsApp standalone service...");

  // Delete legacy .data/media directory on service start (Requirement 4)
  const legacyMediaDir = path.resolve(process.cwd(), ".data", "media");
  if (fs.existsSync(legacyMediaDir)) {
    try {
      fs.rmSync(legacyMediaDir, { recursive: true, force: true });
      logger.info("Deleted legacy .data/media directory on startup");
    } catch (err) {
      logger.error({ err }, "Error deleting legacy .data/media directory");
    }
  }

  // Run initial DB cleanup for technical messages and LID duplicates
  runStartupDatabaseCleanup();

  // Initialize DB and accounts
  manager.init();

  const server = createServer();
  server.listen(WA_PORT, HOST, () => {
    logger.info(`WhatsApp service listening on http://${HOST}:${WA_PORT}`);
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}. Shutting down gracefully...`);
    server.close(() => {
      logger.info("HTTP server closed.");
      process.exit(0);
    });
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  logger.fatal({ err }, "Fatal error starting WhatsApp service");
  process.exit(1);
});
