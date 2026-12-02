import crypto from "node:crypto";
import { getEnv } from "./env.js";

interface UserTokenPayload {
  userId: string;
  exp: number;
}

export function verifyUserToken(token: string | undefined): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const { tokenSigningSecret } = getEnv();
  if (!tokenSigningSecret) return null;

  const expectedSig = crypto
    .createHmac("sha256", tokenSigningSecret)
    .update(payloadB64)
    .digest();

  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigB64, "base64url");
  } catch {
    return null;
  }

  if (providedSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(providedSig, expectedSig)) return null;

  try {
    const json = Buffer.from(payloadB64, "base64url").toString("utf8");
    const parsed = JSON.parse(json) as Partial<UserTokenPayload>;
    if (typeof parsed.userId !== "string" || !parsed.userId.trim()) return null;
    if (typeof parsed.exp !== "number" || !Number.isFinite(parsed.exp)) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (parsed.exp < nowSec) return null;

    return parsed.userId.trim();
  } catch {
    return null;
  }
}
