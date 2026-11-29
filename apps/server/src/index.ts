import { validateEnv } from "./env.js";
import { logger } from "./logger.js";
import { runMigrations } from "./migrate.js";
import { initWhatsAppModule, registerWhatsAppModule } from "./modules/whatsapp/routes.js";
import { closePool, connectWithRetry } from "./pg.js";
import { createServer } from "./server.js";

async function main() {
  const env = validateEnv();
  logger.info("Starting backend server...");

  // Connect to PostgreSQL with retry and apply schema migrations
  await connectWithRetry(3);
  await runMigrations();

  // Initialize modules
  await initWhatsAppModule();

  const server = createServer([
    registerWhatsAppModule("/whatsapp"),
  ]);

  server.listen(env.port, env.host, () => {
    logger.info(`Server listening on http://${env.host}:${env.port}`);
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await closePool();
      logger.info("HTTP server and DB pool closed.");
      process.exit(0);
    });
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

process.on("unhandledRejection", (reason) => {
  logger.error(
    { err: reason instanceof Error ? reason.message : String(reason) },
    "Unhandled promise rejection (process kept alive)"
  );
});

process.on("uncaughtException", (err) => {
  logger.error(
    { err: err.message, code: (err as NodeJS.ErrnoException).code },
    "Uncaught exception (process kept alive)"
  );
});

main().catch((err) => {
  logger.fatal({ err: err instanceof Error ? err.message : String(err) }, "Fatal error starting server");
  process.exit(1);
});
