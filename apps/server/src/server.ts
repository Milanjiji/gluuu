import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { URL } from "node:url";
import { getEnv } from "./env.js";
import { sendJson } from "./http-utils.js";
import { logger } from "./logger.js";
import { checkDbHealth } from "./pg.js";
import { sseManager } from "./sse.js";
import { verifyUserToken } from "./user-token.js";

export interface ServerModule {
  prefix: string;
  handleRoute: (
    req: IncomingMessage,
    res: ServerResponse,
    url: URL,
    subpath: string,
    userId: string
  ) => Promise<boolean> | boolean;
  getOwnedAccountIds?: (userId: string) => Promise<string[]>;
  onSseAttach?: (url: URL, userId: string) => void;
  onSseDisconnect?: (clientId: string, userId: string) => void;
}

export function createServer(modules: ServerModule[]) {
  const server = http.createServer(async (req, res) => {
    const env = getEnv();

    // Enable CORS preflight
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": env.allowedOrigin,
        "Access-Control-Allow-Headers": "Content-Type, x-server-secret, x-user-token",
        "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
        Vary: "Origin",
      });
      res.end();
      return;
    }

    const host = req.headers.host || `${env.host}:${env.port}`;
    const url = new URL(req.url || "/", `http://${host}`);
    const pathname = url.pathname;

    // Health check endpoint (open)
    if (pathname === "/health" && req.method === "GET") {
      const db = await checkDbHealth();
      sendJson(res, db === "ok" ? 200 : 503, {
        service: "server",
        status: db === "ok" ? "ok" : "error",
        db,
        timestamp: Date.now(),
      });
      return;
    }

    // Authenticate shared secret header
    const secret = req.headers["x-server-secret"] || url.searchParams.get("secret");
    if (!env.secret || secret !== env.secret) {
      logger.warn({ ip: req.socket.remoteAddress, path: pathname }, "Unauthorized request to server");
      sendJson(res, 401, { success: false, error: "Unauthorized: Invalid or missing x-server-secret" });
      return;
    }

    // Authenticate signed user token
    const rawUserToken = req.headers["x-user-token"];
    const userId = verifyUserToken(Array.isArray(rawUserToken) ? rawUserToken[0] : rawUserToken);
    if (!userId) {
      logger.warn({ ip: req.socket.remoteAddress, path: pathname }, "Unauthorized request: invalid or missing x-user-token");
      sendJson(res, 401, { success: false, error: "Unauthorized: Invalid or missing user token" });
      return;
    }

    // SSE Stream endpoint: GET /events
    if (pathname === "/events" && req.method === "GET") {
      const clientId = url.searchParams.get("clientId") || `sse_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const ownedLists = await Promise.all(
        modules.map((mod) => (mod.getOwnedAccountIds ? mod.getOwnedAccountIds(userId) : Promise.resolve([])))
      );
      const allowedAccountIds = ownedLists.flat();

      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "Access-Control-Allow-Origin": env.allowedOrigin,
        Vary: "Origin",
        "X-Accel-Buffering": "no",
      });
      res.write(": connected\n\n");
      sseManager.addClient(res, userId, allowedAccountIds, () => {
        for (const mod of modules) {
          mod.onSseDisconnect?.(clientId, userId);
        }
      });

      for (const mod of modules) {
        mod.onSseAttach?.(url, userId);
      }
      return;
    }

    try {
      for (const mod of modules) {
        if (pathname === mod.prefix || pathname.startsWith(`${mod.prefix}/`)) {
          const subpath = pathname.slice(mod.prefix.length) || "/";
          const handled = await mod.handleRoute(req, res, url, subpath, userId);
          if (handled) return;
        }
      }

      sendJson(res, 404, { success: false, error: "Route not found" });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      logger.error({ err, path: pathname }, "Error handling HTTP request");
      sendJson(res, 500, { success: false, error: errMsg });
    }
  });

  return server;
}
