import { query } from "@/lib/db";

export interface GmailConnectionRow {
  id: string;
  user_id: string;
  email: string;
  access_token: string;
  refresh_token: string | null;
  expires_at: string | null;
  scope: string | null;
  created_at: string;
  updated_at: string;
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  to: string;
  date: string;
  snippet: string;
  unread: boolean;
}

export interface GmailMessageDetail extends GmailMessageSummary {
  bodyText: string;
  bodyHtml: string | null;
}

let ensured = false;
let ensurePromise: Promise<void> | null = null;

export async function ensureGmailTables(): Promise<void> {
  if (ensured) return;
  if (!ensurePromise) {
    ensurePromise = (async () => {
      await query(`
        CREATE TABLE IF NOT EXISTS gmail_connections (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL,
          email TEXT NOT NULL,
          access_token TEXT NOT NULL,
          refresh_token TEXT,
          expires_at TIMESTAMPTZ,
          scope TEXT,
          connected_by UUID,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (user_id, email)
        )
      `);
      ensured = true;
    })().catch((err) => {
      ensurePromise = null;
      throw err;
    });
  }
  await ensurePromise;
}

export function getGoogleOAuthCredentials(): {
  clientId: string;
  clientSecret: string;
  configured: boolean;
} {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

export async function listGmailConnections(
  businessId: string
): Promise<GmailConnectionRow[]> {
  await ensureGmailTables();
  const res = await query<GmailConnectionRow>(
    `SELECT * FROM gmail_connections WHERE user_id = $1 ORDER BY updated_at DESC`,
    [businessId]
  );
  return res.rows;
}

export async function getGmailConnection(
  businessId: string,
  accountEmail?: string | null
): Promise<GmailConnectionRow | null> {
  await ensureGmailTables();
  if (accountEmail?.trim()) {
    const res = await query<GmailConnectionRow>(
      `SELECT * FROM gmail_connections WHERE user_id = $1 AND email = $2 LIMIT 1`,
      [businessId, accountEmail.trim()]
    );
    if (res.rows[0]) return res.rows[0];
  }
  const res = await query<GmailConnectionRow>(
    `SELECT * FROM gmail_connections WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1`,
    [businessId]
  );
  return res.rows[0] ?? null;
}

export async function getValidGmailAccessToken(
  businessId: string,
  accountEmail?: string | null
): Promise<{
  email: string;
  accessToken: string;
} | null> {
  const conn = await getGmailConnection(businessId, accountEmail);
  if (!conn) return null;

  const expiresMs = conn.expires_at ? new Date(conn.expires_at).getTime() : 0;
  const stillValid = expiresMs > Date.now() + 60_000;
  if (stillValid) {
    return { email: conn.email, accessToken: conn.access_token };
  }

  if (!conn.refresh_token) {
    return { email: conn.email, accessToken: conn.access_token };
  }

  const { clientId, clientSecret, configured } = getGoogleOAuthCredentials();
  if (!configured) {
    return { email: conn.email, accessToken: conn.access_token };
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: conn.refresh_token,
      grant_type: "refresh_token",
    }),
  });

  if (!tokenRes.ok) {
    throw new Error("Gmail token expired. Please reconnect Gmail.");
  }

  const tokenData = (await tokenRes.json()) as {
    access_token: string;
    expires_in?: number;
  };
  const nextExpires = new Date(
    Date.now() + (tokenData.expires_in ?? 3600) * 1000
  ).toISOString();

  await query(
    `UPDATE gmail_connections
     SET access_token = $2, expires_at = $3, updated_at = NOW()
     WHERE id = $1`,
    [conn.id, tokenData.access_token, nextExpires]
  );

  return { email: conn.email, accessToken: tokenData.access_token };
}

function getHeaderValue(
  headers: Array<{ name?: string; value?: string }> | undefined,
  name: string
): string {
  if (!headers) return "";
  const lower = name.toLowerCase();
  return headers.find((h) => h.name?.toLowerCase() === lower)?.value || "";
}

function decodeBase64Url(input: string): string {
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(b64, "base64").toString("utf8");
}

function encodeBase64Url(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPayloadPart[];
}

function extractBodyParts(payload?: GmailPayloadPart): {
  text: string;
  html: string | null;
} {
  let text = "";
  let html: string | null = null;

  const walk = (part?: GmailPayloadPart) => {
    if (!part) return;
    if (part.mimeType === "text/plain" && part.body?.data && !text) {
      text = decodeBase64Url(part.body.data);
    } else if (part.mimeType === "text/html" && part.body?.data && !html) {
      html = decodeBase64Url(part.body.data);
    }
    if (Array.isArray(part.parts)) {
      for (const child of part.parts) walk(child);
    }
  };

  walk(payload);
  return { text, html };
}

export type GmailFolder =
  | "INBOX"
  | "SENT"
  | "DRAFT"
  | "STARRED"
  | "IMPORTANT"
  | "TRASH";

const VALID_FOLDERS: Set<string> = new Set([
  "INBOX",
  "SENT",
  "DRAFT",
  "STARRED",
  "IMPORTANT",
  "TRASH",
]);

export async function listGmailMessages(
  businessId: string,
  opts: {
    folder?: GmailFolder;
    q?: string;
    maxResults?: number;
    accountEmail?: string | null;
  }
): Promise<{ email: string; messages: GmailMessageSummary[] }> {
  const auth = await getValidGmailAccessToken(businessId, opts.accountEmail);
  if (!auth) {
    throw new Error("Gmail not connected");
  }

  const label = opts.folder && VALID_FOLDERS.has(opts.folder) ? opts.folder : "INBOX";

  let refs: Array<{ id: string; threadId: string }> = [];

  if (label === "DRAFT") {
    const draftParams = new URLSearchParams({
      maxResults: String(opts.maxResults ?? 20),
    });
    if (opts.q?.trim()) draftParams.set("q", opts.q.trim());

    const draftRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/drafts?${draftParams.toString()}`,
      {
        headers: { Authorization: `Bearer ${auth.accessToken}` },
        cache: "no-store",
      }
    );
    if (!draftRes.ok) {
      throw new Error("Failed to fetch Gmail drafts.");
    }
    const draftJson = (await draftRes.json()) as {
      drafts?: Array<{ id: string; message?: { id: string; threadId: string } }>;
    };
    refs = (draftJson.drafts ?? [])
      .map((d) => d.message)
      .filter((m): m is { id: string; threadId: string } => Boolean(m?.id));
  } else {
    const params = new URLSearchParams({
      maxResults: String(opts.maxResults ?? 20),
      labelIds: label,
    });
    if (label === "TRASH") {
      params.set("includeSpamTrash", "true");
    }
    if (opts.q?.trim()) {
      params.set("q", opts.q.trim());
    }

    const listRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
      {
        headers: { Authorization: `Bearer ${auth.accessToken}` },
        cache: "no-store",
      }
    );
    if (!listRes.ok) {
      const errText = await listRes.text().catch(() => "");
      throw new Error(
        errText.includes("insufficient") || listRes.status === 403
          ? "Gmail permissions missing. Please reconnect Gmail."
          : "Failed to fetch Gmail messages."
      );
    }

    const listJson = (await listRes.json()) as {
      messages?: Array<{ id: string; threadId: string }>;
    };
    refs = listJson.messages ?? [];
  }

  if (refs.length === 0) {
    return { email: auth.email, messages: [] };
  }

  const details = await Promise.all(
    refs.slice(0, 20).map(async (ref) => {
      const mRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
          ref.id
        )}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date`,
        {
          headers: { Authorization: `Bearer ${auth.accessToken}` },
          cache: "no-store",
        }
      );
      if (!mRes.ok) return null;
      const m = (await mRes.json()) as {
        id: string;
        threadId: string;
        snippet?: string;
        labelIds?: string[];
        payload?: { headers?: Array<{ name?: string; value?: string }> };
      };
      const hdrs = m.payload?.headers;
      return {
        id: m.id,
        threadId: m.threadId,
        subject: getHeaderValue(hdrs, "Subject") || "(No subject)",
        from: getHeaderValue(hdrs, "From"),
        to: getHeaderValue(hdrs, "To"),
        date: getHeaderValue(hdrs, "Date"),
        snippet: m.snippet || "",
        unread: Array.isArray(m.labelIds) && m.labelIds.includes("UNREAD"),
      } satisfies GmailMessageSummary;
    })
  );

  return {
    email: auth.email,
    messages: details.filter((x): x is GmailMessageSummary => x !== null),
  };
}

export async function getGmailMessageDetail(
  businessId: string,
  messageId: string,
  accountEmail?: string | null
): Promise<GmailMessageDetail> {
  const auth = await getValidGmailAccessToken(businessId, accountEmail);
  if (!auth) throw new Error("Gmail not connected");

  const res = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
      messageId
    )}?format=full`,
    {
      headers: { Authorization: `Bearer ${auth.accessToken}` },
      cache: "no-store",
    }
  );
  if (!res.ok) {
    throw new Error("Failed to load email message.");
  }

  const m = (await res.json()) as {
    id: string;
    threadId: string;
    snippet?: string;
    labelIds?: string[];
    payload?: GmailPayloadPart & {
      headers?: Array<{ name?: string; value?: string }>;
    };
  };
  const hdrs = m.payload?.headers;
  const { text, html } = extractBodyParts(m.payload);
  const cleanFallback =
    text ||
    (html
      ? html
          .replace(/<style[\s\S]*?<\/style>/gi, " ")
          .replace(/<script[\s\S]*?<\/script>/gi, " ")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
      : "") ||
    m.snippet ||
    "";

  return {
    id: m.id,
    threadId: m.threadId,
    subject: getHeaderValue(hdrs, "Subject") || "(No subject)",
    from: getHeaderValue(hdrs, "From"),
    to: getHeaderValue(hdrs, "To"),
    date: getHeaderValue(hdrs, "Date"),
    snippet: m.snippet || "",
    unread: Array.isArray(m.labelIds) && m.labelIds.includes("UNREAD"),
    bodyText: cleanFallback,
    bodyHtml: html,
  };
}

export async function sendGmailMessage(
  businessId: string,
  input: {
    to: string;
    cc?: string;
    bcc?: string;
    subject: string;
    body: string;
    threadId?: string;
    accountEmail?: string | null;
    attachment?: {
      filename: string;
      mimeType: string;
      dataBase64: string;
    } | null;
  }
): Promise<{ id: string; email: string }> {
  const auth = await getValidGmailAccessToken(businessId, input.accountEmail);
  if (!auth) {
    throw new Error("No Gmail account connected. Connect Gmail first.");
  }

  const cleanSubject = input.subject.replace(/[\r\n]+/g, " ").trim() || "(No subject)";
  const cleanTo = input.to.replace(/[\r\n]+/g, " ").trim();
  const cleanCc = input.cc?.replace(/[\r\n]+/g, " ").trim() || "";
  const cleanBcc = input.bcc?.replace(/[\r\n]+/g, " ").trim() || "";
  const optionalHeaders = [
    cleanCc ? `Cc: ${cleanCc}` : null,
    cleanBcc ? `Bcc: ${cleanBcc}` : null,
  ].filter((x): x is string => Boolean(x));

  let rawMime: string;
  if (input.attachment) {
    const boundary = `gluuu_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    rawMime = [
      `To: ${cleanTo}`,
      ...optionalHeaders,
      `Subject: ${cleanSubject}`,
      "MIME-Version: 1.0",
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: 7bit",
      "",
      input.body,
      "",
      `--${boundary}`,
      `Content-Type: ${input.attachment.mimeType}; name="${input.attachment.filename}"`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename="${input.attachment.filename}"`,
      "",
      input.attachment.dataBase64,
      "",
      `--${boundary}--`,
    ].join("\r\n");
  } else {
    rawMime = [
      `To: ${cleanTo}`,
      ...optionalHeaders,
      `Subject: ${cleanSubject}`,
      "MIME-Version: 1.0",
      'Content-Type: text/plain; charset="UTF-8"',
      "",
      input.body,
    ].join("\r\n");
  }

  const payload: { raw: string; threadId?: string } = {
    raw: encodeBase64Url(rawMime),
  };
  if (input.threadId) {
    payload.threadId = input.threadId;
  }

  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${auth.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(errText || "Failed to send email via Gmail.");
  }

  const sent = (await res.json()) as { id: string };
  return { id: sent.id, email: auth.email };
}

export interface GmailContactRow {
  id: string;
  user_id: string;
  source_gmail: string;
  contact_email: string;
  contact_name: string | null;
  last_seen_at: string;
}

let contactsEnsured = false;
export async function ensureGmailContactsTable(): Promise<void> {
  if (contactsEnsured) return;
  await query(`
    CREATE TABLE IF NOT EXISTS gmail_contacts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL,
      source_gmail TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      contact_name TEXT,
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, source_gmail, contact_email)
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_gmail_contacts_user
    ON gmail_contacts (user_id, source_gmail, last_seen_at DESC)
  `);
  contactsEnsured = true;
}

function parseEmailAddresses(raw: string): Array<{ name: string | null; email: string }> {
  if (!raw) return [];
  const results: Array<{ name: string | null; email: string }> = [];
  const parts = raw.split(",");
  for (const part of parts) {
    const match = part.match(/(?:"?([^"<]*)"?\s*)?<?([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})>?/);
    if (match?.[2]) {
      const email = match[2].trim().toLowerCase();
      const name = match[1]?.trim().replace(/^["']|["']$/g, "") || null;
      results.push({ name: name && name !== email ? name : null, email });
    }
  }
  return results;
}

export async function listGmailContacts(
  businessId: string,
  sourceGmail?: string | null
): Promise<GmailContactRow[]> {
  await ensureGmailContactsTable();
  if (sourceGmail?.trim()) {
    const res = await query<GmailContactRow>(
      `SELECT * FROM gmail_contacts
       WHERE user_id = $1 AND source_gmail = $2
       ORDER BY last_seen_at DESC`,
      [businessId, sourceGmail.trim()]
    );
    return res.rows;
  }
  const res = await query<GmailContactRow>(
    `SELECT * FROM gmail_contacts
     WHERE user_id = $1
     ORDER BY last_seen_at DESC`,
    [businessId]
  );
  return res.rows;
}

export async function syncGmailContacts(
  businessId: string,
  accountEmail?: string | null
): Promise<{ syncedFrom: string; count: number }> {
  await ensureGmailContactsTable();
  const auth = await getValidGmailAccessToken(businessId, accountEmail);
  if (!auth) {
    throw new Error("No Gmail account connected.");
  }

  const [inboxData, sentData] = await Promise.all([
    listGmailMessages(businessId, {
      folder: "INBOX",
      maxResults: 25,
      accountEmail: auth.email,
    }).catch(() => ({ email: auth.email, messages: [] })),
    listGmailMessages(businessId, {
      folder: "SENT",
      maxResults: 25,
      accountEmail: auth.email,
    }).catch(() => ({ email: auth.email, messages: [] })),
  ]);

  const map = new Map<string, { name: string | null; email: string }>();
  const selfEmail = auth.email.toLowerCase();

  for (const m of [...inboxData.messages, ...sentData.messages]) {
    for (const entry of [...parseEmailAddresses(m.from), ...parseEmailAddresses(m.to)]) {
      if (entry.email === selfEmail) continue;
      // Skip common automated no-reply addresses unless no name
      const prev = map.get(entry.email);
      if (!prev || (!prev.name && entry.name)) {
        map.set(entry.email, entry);
      }
    }
  }

  let count = 0;
  for (const c of map.values()) {
    await query(
      `INSERT INTO gmail_contacts (user_id, source_gmail, contact_email, contact_name, last_seen_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (user_id, source_gmail, contact_email)
       DO UPDATE SET
         contact_name = COALESCE(EXCLUDED.contact_name, gmail_contacts.contact_name),
         last_seen_at = NOW()`,
      [businessId, auth.email, c.email, c.name]
    );
    count += 1;
  }

  return { syncedFrom: auth.email, count };
}
