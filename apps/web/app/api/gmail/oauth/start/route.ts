import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { getGoogleOAuthCredentials } from "@/lib/gmail/gmail";

function getStateSecret(): string {
  return (
    process.env.NEXTAUTH_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    process.env.SERVER_SECRET?.trim() ||
    "gluuu_gmail_state_secret"
  );
}

export function signGmailState(payload: {
  businessId: string;
  actorId: string;
  exp: number;
}): string {
  const json = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getStateSecret())
    .update(json)
    .digest("base64url");
  return `${json}.${sig}`;
}

export function verifyGmailState(token: string): {
  businessId: string;
  actorId: string;
} | null {
  const [json, sig] = token.split(".");
  if (!json || !sig) return null;
  const expected = crypto
    .createHmac("sha256", getStateSecret())
    .update(json)
    .digest("base64url");
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(json, "base64url").toString("utf8")) as {
      businessId?: string;
      actorId?: string;
      exp?: number;
    };
    if (!parsed.businessId || !parsed.actorId || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return { businessId: parsed.businessId, actorId: parsed.actorId };
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { clientId, configured } = getGoogleOAuthCredentials();
  if (!configured) {
    return NextResponse.json(
      {
        success: false,
        error: "Google OAuth credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) are not configured.",
      },
      { status: 500 }
    );
  }

  const origin = new URL(request.url).origin;
  const redirectUri = `${origin}/api/gmail/oauth/callback`;
  const state = signGmailState({
    businessId: authResult.businessId,
    actorId: authResult.actorId,
    exp: Date.now() + 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    access_type: "offline",
    prompt: "select_account consent",
    include_granted_scopes: "true",
    scope: [
      "https://www.googleapis.com/auth/gmail.readonly",
      "https://www.googleapis.com/auth/gmail.send",
      "https://www.googleapis.com/auth/userinfo.email",
    ].join(" "),
    state,
  });

  return NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  );
}
