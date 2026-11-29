import type { ServerResponse } from "node:http";
import { logger } from "./logger.js";

export interface SSEEvent {
  type: string;
  accountId: string;
  data: unknown;
  timestamp?: number;
}

class SSEManager {
  private clients = new Set<ServerResponse>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.startHeartbeat();
  }

  public getClientCount(): number {
    return this.clients.size;
  }

  public addClient(res: ServerResponse, onClose?: () => void) {
    this.clients.add(res);
    logger.info({ clientCount: this.clients.size }, "SSE client connected");

    res.on("close", () => {
      this.clients.delete(res);
      logger.info({ clientCount: this.clients.size }, "SSE client disconnected");
      if (onClose) {
        try {
          onClose();
        } catch {}
      }
    });
  }

  public broadcast(event: Omit<SSEEvent, "timestamp">) {
    const fullEvent: SSEEvent = {
      ...event,
      timestamp: Date.now(),
    };
    const payload = `event: ${fullEvent.type}\ndata: ${JSON.stringify(fullEvent)}\n\n`;

    for (const client of this.clients) {
      try {
        client.write(payload);
      } catch (err) {
        logger.error({ err }, "Failed to send SSE event to client");
        this.clients.delete(client);
      }
    }
  }

  private startHeartbeat() {
    this.heartbeatTimer = setInterval(() => {
      for (const client of this.clients) {
        try {
          client.write(": ping\n\n");
        } catch {
          this.clients.delete(client);
        }
      }
    }, 15000);
    this.heartbeatTimer.unref();
  }
}

export const sseManager = new SSEManager();
