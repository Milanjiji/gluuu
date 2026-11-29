import { logger } from "./logger.js";
class SSEManager {
    clients = new Set();
    heartbeatTimer = null;
    constructor() {
        this.startHeartbeat();
    }
    getClientCount() {
        return this.clients.size;
    }
    addClient(res, onClose) {
        this.clients.add(res);
        logger.info({ clientCount: this.clients.size }, "SSE client connected");
        res.on("close", () => {
            this.clients.delete(res);
            logger.info({ clientCount: this.clients.size }, "SSE client disconnected");
            if (onClose) {
                try {
                    onClose();
                }
                catch { }
            }
        });
    }
    broadcast(event) {
        const fullEvent = {
            ...event,
            timestamp: Date.now(),
        };
        const payload = `event: ${fullEvent.type}\ndata: ${JSON.stringify(fullEvent)}\n\n`;
        for (const client of this.clients) {
            try {
                client.write(payload);
            }
            catch (err) {
                logger.error({ err }, "Failed to send SSE event to client");
                this.clients.delete(client);
            }
        }
    }
    startHeartbeat() {
        this.heartbeatTimer = setInterval(() => {
            for (const client of this.clients) {
                try {
                    client.write(": ping\n\n");
                }
                catch {
                    this.clients.delete(client);
                }
            }
        }, 15000);
        this.heartbeatTimer.unref();
    }
}
export const sseManager = new SSEManager();
