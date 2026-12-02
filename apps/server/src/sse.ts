import type { ServerResponse } from "node:http";
import { logger } from "./logger.js";

export interface SSEEvent {
  type: string;
  accountId: string;
  data: unknown;
  timestamp?: number;
}

interface SSEClient {
  res: ServerResponse;
  userId: string;
  allowedAccountIds: Set<string>;
}

class SSEManager {
  private clients = new Set<SSEClient>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.startHeartbeat();
  }

  public getClientCount(): number {
    return this.clients.size;
  }

  public addClient(
    res: ServerResponse,
    userId: string,
    allowedAccountIds: string[],
    onDisconnect?: () => void
  ) {
    const client: SSEClient = {
      res,
      userId,
      allowedAccountIds: new Set(allowedAccountIds),
    };
    this.clients.add(client);
    logger.info({ clientCount: this.clients.size, userId }, "SSE client connected");

    res.on("close", () => {
      this.clients.delete(client);
      logger.info({ clientCount: this.clients.size, userId }, "SSE client disconnected");
      onDisconnect?.();
    });
  }

  public grantAccountAccess(userId: string, accountId: string) {
    for (const client of this.clients) {
      if (client.userId === userId) {
        client.allowedAccountIds.add(accountId);
      }
    }
  }

  public revokeAccountAccess(accountId: string) {
    for (const client of this.clients) {
      client.allowedAccountIds.delete(accountId);
    }
  }

  public broadcast(event: SSEEvent) {
    const payload: SSEEvent = {
      ...event,
      timestamp: Date.now(),
    };
    const msg = `event: ${event.type}\ndata: ${JSON.stringify(payload)}\n\n`;

    for (const client of this.clients) {
      if (event.accountId && !client.allowedAccountIds.has(event.accountId)) {
        continue;
      }
      try {
        client.res.write(msg);
      } catch {
        this.clients.delete(client);
      }
    }
  }

  private startHeartbeat() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = setInterval(() => {
      for (const client of this.clients) {
        try {
          client.res.write(": ping\n\n");
        } catch {
          this.clients.delete(client);
        }
      }
    }, 25000);
  }
}

export const sseManager = new SSEManager();
