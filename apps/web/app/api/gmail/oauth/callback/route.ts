import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import {
  ensureGmailTables,
  getGoogleOAuthCredentials,
  syncGmailContacts,
} from "@/lib/gmail/gmail";
import { verifyGmailState } from "@/app/api/gmail/oauth/start/route";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const code = url.searchParams.get("code");
  const stateRaw = url.searchParams.get("state");
  const oauthErr = url.searchParams.get("error");

  if (oauthErr) {
    return NextResponse.redirect(
      `${origin}/marketing/gmail?error=${encodeURIComponent(oauthErr)}`
    );
  }

  if (!code || !stateRaw) {
    return NextResponse.redirect(`${origin}/marketing/gmail?error=missing_code`);
  }

  const state = verifyGmailState(stateRaw);
  if (!state) {
    return NextResponse.redirect(`${origin}/marketing/gmail?error=invalid_state`);
  }

  const { clientId, clientSecret, configured } = getGoogleOAuthCredentials();
  if (!configured) {
    return NextResponse.redirect(`${origin}/marketing/gmail?error=not_configured`);
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${origin}/api/gmail/oauth/callback`,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${origin}/marketing/gmail?error=token_exchange_failed`);
    }

    const tokens = (await tokenRes.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
    };

    const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const userInfo = (await userInfoRes.json()) as { email?: string };
    const email = userInfo.email?.trim();
    if (!email) {
      return NextResponse.redirect(`${origin}/marketing/gmail?error=no_email`);
    }

    await ensureGmailTables();
    const expiresAt = new Date(
      Date.now() + (tokens.expires_in ?? 3600) * 1000
    ).toISOString();

    await query(
      `INSERT INTO gmail_connections
         (user_id, email, access_token, refresh_token, expires_at, scope, connected_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (user_id, email)
       DO UPDATE SET
         access_token = EXCLUDED.access_token,
         refresh_token = COALESCE(EXCLUDED.refresh_token, gmail_connections.refresh_token),
         expires_at = EXCLUDED.expires_at,
         scope = EXCLUDED.scope,
         connected_by = EXCLUDED.connected_by,
         updated_at = NOW()`,
      [
        state.businessId,
        email,
        tokens.access_token,
        tokens.refresh_token || null,
        expiresAt,
        tokens.scope || null,
        state.actorId,
      ]
    );

    await syncGmailContacts(state.businessId, email).catch(() => {});

    return NextResponse.redirect(`${origin}/marketing/gmail?connected=1`);
  } catch (err) {
    console.error("[gmail/oauth/callback] error:", err);
    return NextResponse.redirect(`${origin}/marketing/gmail?error=callback_error`);
  }
}
