export const MAX_WHATSAPP_ACCOUNTS_PER_USER = 2;

export const COMMON_WEAK_PASSWORDS = new Set([
  "password123",
  "password1234",
  "1234567890",
  "123456789012",
  "qwerty12345",
  "qwertyuiop",
  "admin12345",
  "letmein123",
  "welcome123",
  "iloveyou12",
  "abc1234567",
  "monkey1234",
  "dragon1234",
  "baseball12",
  "football12",
  "sunshine12",
  "princess12",
  "charlie123",
  "passw0rd12",
  "trustno123",
]);

export function getAppName(): string {
  return process.env.NEXT_PUBLIC_APP_NAME?.trim() || "Gluuu";
}

export function getBaseUrl(): string {
  const url = process.env.AUTH_URL?.trim() || process.env.NEXTAUTH_URL?.trim();
  if (url) return url.replace(/\/+$/, "");
  if (process.env.VERCEL_URL?.trim()) {
    return `https://${process.env.VERCEL_URL.trim().replace(/\/+$/, "")}`;
  }
  return "http://localhost:3000";
}

export function isGoogleAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

let webEnvValidated = false;

export function validateWebEnv(): void {
  if (webEnvValidated) return;
  const required = ["DATABASE_URL", "AUTH_SECRET", "SERVER_TOKEN_SIGNING_SECRET"] as const;
  const missing: string[] = [];

  for (const key of required) {
    if (!process.env[key]?.trim()) {
      missing.push(key);
    }
  }

  if (process.env.NODE_ENV === "production") {
    for (const key of ["SERVER_URL", "SERVER_SECRET"] as const) {
      if (!process.env[key]?.trim()) {
        missing.push(key);
      }
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required web environment variable(s): ${missing.join(", ")}. Check apps/web/.env.example.`
    );
  }

  webEnvValidated = true;
}
