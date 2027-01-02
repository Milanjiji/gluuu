import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  getGmailMessageDetail,
  listGmailMessages,
  sendGmailMessage,
  type GmailFolder,
} from "@/lib/gmail/gmail";

const sendSchema = z.object({
  to: z.string().trim().min(3, "Recipient email is required").max(200),
  cc: z.string().trim().max(400).optional(),
  bcc: z.string().trim().max(400).optional(),
  subject: z.string().trim().min(1, "Subject is required").max(240),
  body: z.string().trim().min(1, "Message body is required").max(20000),
  threadId: z.string().trim().max(120).optional(),
  accountEmail: z.string().trim().max(200).nullable().optional(),
  fileUrl: z.string().trim().max(600).nullable().optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const messageId = url.searchParams.get("id");
  const rawFolder = (url.searchParams.get("folder") || "INBOX").toUpperCase();
  const allowedFolders: GmailFolder[] = [
    "INBOX",
    "SENT",
    "DRAFT",
    "STARRED",
    "IMPORTANT",
    "TRASH",
  ];
  const folder: GmailFolder = allowedFolders.includes(rawFolder as GmailFolder)
    ? (rawFolder as GmailFolder)
    : "INBOX";
  const q = url.searchParams.get("q") || undefined;
  const accountEmail = url.searchParams.get("accountEmail") || undefined;

  try {
    if (messageId) {
      const message = await getGmailMessageDetail(
        authResult.businessId,
        messageId,
        accountEmail
      );
      return NextResponse.json({ success: true, message });
    }
    const result = await listGmailMessages(authResult.businessId, {
      folder,
      q,
      accountEmail,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to load Gmail";
    return NextResponse.json({ success: false, error: msg }, { status: 400 });
  }
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = sendSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid email payload");
  }

  const d = parsed.data;
  let attachment: { filename: string; mimeType: string; dataBase64: string } | null = null;

  if (d.fileUrl) {
    try {
      const origin = new URL(request.url).origin;
      const resolvedUrl = d.fileUrl.startsWith("http")
        ? d.fileUrl
        : `${origin}${d.fileUrl.startsWith("/") ? "" : "/"}${d.fileUrl}`;
      const fRes = await fetch(resolvedUrl);
      if (fRes.ok) {
        const arr = Buffer.from(await fRes.arrayBuffer());
        const mime = fRes.headers.get("content-type") || "application/octet-stream";
        const ext = mime.includes("pdf") ? "pdf" : mime.includes("png") ? "png" : "jpg";
        attachment = {
          filename: `attachment.${ext}`,
          mimeType: mime,
          dataBase64: arr.toString("base64"),
        };
      }
    } catch {}
  }

  try {
    const sent = await sendGmailMessage(authResult.businessId, {
      to: d.to,
      cc: d.cc,
      bcc: d.bcc,
      subject: d.subject,
      body: d.body,
      threadId: d.threadId,
      accountEmail: d.accountEmail,
      attachment,
    });
    return NextResponse.json({ success: true, ...sent });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to send Gmail";
    return NextResponse.json({ success: false, error: msg }, { status: 400 });
  }
}
