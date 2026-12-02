import type { IncomingMessage, ServerResponse } from "node:http";
import { getEnv } from "./env.js";

export function sendJson(res: ServerResponse, status: number, data: unknown) {
  const { allowedOrigin } = getEnv();
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "Content-Type, x-server-secret, x-user-token",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    Vary: "Origin",
  });
  res.end(JSON.stringify(data));
}

export function parseJsonBody<T = Record<string, unknown>>(req: IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      // 100MB limit
      if (body.length > 100 * 1024 * 1024) {
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      if (!body) return resolve({} as T);
      try {
        resolve(JSON.parse(body) as T);
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}
