import crypto from "node:crypto";
import { validateWebEnv } from "./constants";

export function signUserToken(userId: string): string {
  validateWebEnv();
  const secret = process.env.SERVER_TOKEN_SIGNING_SECRET!.trim();
  const payload = JSON.stringify({
    userId,
    exp: Math.floor(Date.now() / 1000) + 60,
  });
  const payloadB64 = Buffer.from(payload, "utf8").toString("base64url");
  const sigB64 = crypto
    .createHmac("sha256", secret)
    .update(payloadB64)
    .digest("base64url");
  return `${payloadB64}.${sigB64}`;
}
