import { validateEnv } from "./env.js";
import { manager } from "./manager.js";
import { createServer } from "./server.js";
import { logger } from "./logger.js";
import { runStartupDatabaseCleanup } from "./db.js";
import { closePool, connectWithRetry } from "./pg.js";
import { runMigrations } from "./migrate.js";
async function main() {
    const env = validateEnv();
    logger.info("Starting WhatsApp standalone service...");
    // Connect to PostgreSQL with retry and apply schema migrations
    await connectWithRetry(3);
    await runMigrations();
    // Run initial DB cleanup for technical messages and LID duplicates
    await runStartupDatabaseCleanup();
    // Initialize DB and accounts
    await manager.init();
    const server = createServer();
    server.listen(env.port, env.host, () => {
        logger.info(`WhatsApp service listening on http://${env.host}:${env.port}`);
    });
    const shutdown = async (signal) => {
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
    logger.error({ err: reason instanceof Error ? reason.message : String(reason) }, "Unhandled promise rejection (process kept alive)");
});
process.on("uncaughtException", (err) => {
    logger.error({ err: err.message, code: err.code }, "Uncaught exception (process kept alive)");
});
main().catch((err) => {
    logger.fatal({ err: err instanceof Error ? err.message : String(err) }, "Fatal error starting WhatsApp service");
    process.exit(1);
});
