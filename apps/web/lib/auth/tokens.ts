import crypto from "node:crypto";
import { query } from "@/lib/db";

export type AuthTokenType = "verify_email" | "reset_password";

export function generateRawToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export async function createAuthToken(
  userId: string,
  type: AuthTokenType,
  ttlSeconds: number
): Promise<string> {
  const rawToken = generateRawToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

  await query(
    `INSERT INTO auth_tokens (user_id, type, token_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [userId, type, tokenHash, expiresAt.toISOString()]
  );

  return rawToken;
}
