import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import {
  badRequest,
  notFound,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  ensureOutboxTables,
  normalizeWhatsAppDigits,
  type ShareOutboxItem,
  type ShareOutboxLog,
} from "@/lib/outbox/outbox";
import { getServerSecret, getServerUrl } from "@/lib/whatsapp/proxy";
import { signUserToken } from "@/lib/auth/user-token";
import { sendGmailMessage } from "@/lib/gmail/gmail";

const sendSchema = z.object({
  channel: z.enum(["whatsapp", "gmail", "copy_link"]),
  instanceId: z.string().trim().max(120).optional(),
  instanceName: z.string().trim().max(120).optional(),
  gmailAccount: z.string().trim().max(200).optional(),
  recipientPhone: z.string().trim().max(40).optional(),
  recipientEmail: z.string().trim().max(160).optional(),
  recipientName: z.string().trim().max(160).optional(),
  messageText: z.string().trim().max(4000).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(
    ["owner", "accountant", "cashier", "staff"],
    authResult
  );
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    return badRequest("Invalid outbox item ID");
  }

  const body = await request.json().catch(() => null);
  const parsed = sendSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid send request");
  }

  await ensureOutboxTables();

  const itemRes = await query<ShareOutboxItem>(
    `SELECT * FROM share_outbox WHERE id = $1 AND user_id = $2`,
    [id, authResult.businessId]
  );
  const item = itemRes.rows[0];
  if (!item) {
    return notFound("Outbox item not found");
  }

  const d = parsed.data;
  const finalMessage =
    (d.messageText !== undefined ? d.messageText : item.message_text) ||
    [item.title, item.link_url].filter(Boolean).join("\n");
  const fullMessage =
    item.link_url && !finalMessage.includes(item.link_url)
      ? `${finalMessage}\n${item.link_url}`.trim()
      : finalMessage;

  const finalPhone = d.recipientPhone ?? item.recipient_phone ?? "";
  const finalEmail = d.recipientEmail ?? item.recipient_email ?? "";
  const finalName = d.recipientName ?? item.recipient_name ?? "";

  let sendStatus: "sent" | "failed" = "sent";
  let errorMessage: string | null = null;
  let channelAccount: string | null = d.instanceName || null;

  if (d.channel === "whatsapp") {
    if (!d.instanceId) {
      return badRequest("Select a connected WhatsApp account first.");
    }
    const digits = normalizeWhatsAppDigits(finalPhone);
    if (digits.length < 8) {
      return badRequest("Enter a valid WhatsApp phone number.");
    }

    const recipientJid = `${digits}@s.whatsapp.net`;
    const baseUrl = getServerUrl();
    const headers = {
      "x-server-secret": getServerSecret(),
      "x-user-token": signUserToken(authResult.actorId),
    };

    try {
      let sentMedia = false;

      // If a downloadable file/image URL is attached, try fetching and sending as media/document
      if (item.file_url) {
        const origin = new URL(request.url).origin;
        const resolvedUrl = item.file_url.startsWith("http")
          ? item.file_url
          : `${origin}${item.file_url.startsWith("/") ? "" : "/"}${item.file_url}`;
        const fileRes = await fetch(resolvedUrl).catch(() => null);
        if (fileRes && fileRes.ok) {
          const blob = await fileRes.blob();
          const contentType = fileRes.headers.get("content-type") || blob.type || "";
          const isPdf = contentType.includes("pdf") || item.payload_type === "pdf";
          const isImage =
            contentType.startsWith("image/") || item.payload_type === "image";

          if (isPdf || isImage) {
            const fd = new FormData();
            const ext = isPdf ? "pdf" : "png";
            const fileName = `${item.title.replace(/[^a-z0-9-_]/gi, "_") || "attachment"}.${ext}`;
            fd.append("file", new File([blob], fileName, { type: contentType || "application/octet-stream" }));
            fd.append("recipient", recipientJid);
            fd.append("mediaType", isImage ? "image" : "document");
            fd.append("tempId", `outbox-${item.id}-${Date.now()}`);
            if (fullMessage) fd.append("caption", fullMessage);

            const waRes = await fetch(
              `${baseUrl}/whatsapp/instances/${encodeURIComponent(d.instanceId)}/messages`,
              { method: "POST", headers, body: fd }
            );
            const waData = (await waRes.json().catch(() => ({}))) as {
              success?: boolean;
              error?: string;
            };
            if (!waRes.ok || !waData.success) {
              throw new Error(waData.error || "WhatsApp media send failed");
            }
            sentMedia = true;
          }
        }
      }

      if (!sentMedia) {
        const waRes = await fetch(
          `${baseUrl}/whatsapp/instances/${encodeURIComponent(d.instanceId)}/messages`,
          {
            method: "POST",
            headers: {
              ...headers,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              to: recipientJid,
              text: fullMessage || item.title,
            }),
          }
        );
        const waData = (await waRes.json().catch(() => ({}))) as {
          success?: boolean;
          error?: string;
        };
        if (!waRes.ok || !waData.success) {
          throw new Error(waData.error || "WhatsApp send failed");
        }
      }
    } catch (err) {
      sendStatus = "failed";
      errorMessage = err instanceof Error ? err.message : "WhatsApp delivery failed";
    }
  } else if (d.channel === "gmail") {
    if (!finalEmail || !finalEmail.includes("@")) {
      return badRequest("Enter a valid recipient email address.");
    }
    let attachment: { filename: string; mimeType: string; dataBase64: string } | null = null;
    if (item.file_url) {
      try {
        const origin = new URL(request.url).origin;
        const resolvedUrl = item.file_url.startsWith("http")
          ? item.file_url
          : `${origin}${item.file_url.startsWith("/") ? "" : "/"}${item.file_url}`;
        const fRes = await fetch(resolvedUrl);
        if (fRes.ok) {
          const arr = Buffer.from(await fRes.arrayBuffer());
          const mime = fRes.headers.get("content-type") || "application/octet-stream";
          const ext = mime.includes("pdf") || item.payload_type === "pdf" ? "pdf" : "png";
          const safeTitle = item.title.replace(/[^a-z0-9-_]/gi, "_") || "attachment";
          attachment = {
            filename: `${safeTitle}.${ext}`,
            mimeType: mime,
            dataBase64: arr.toString("base64"),
          };
        }
      } catch {}
    }

    try {
      const sent = await sendGmailMessage(authResult.businessId, {
        to: finalEmail,
        subject: item.title,
        body: fullMessage || item.title,
        accountEmail: d.gmailAccount,
        attachment,
      });
      channelAccount = `Gmail (${sent.email})`;
    } catch (err) {
      sendStatus = "failed";
      errorMessage = err instanceof Error ? err.message : "Gmail delivery failed";
    }
  } else {
    channelAccount = "Clipboard Share";
  }

  const recipientLabel =
    d.channel === "whatsapp"
      ? [finalName, finalPhone].filter(Boolean).join(" • ") || finalPhone
      : d.channel === "gmail"
        ? [finalName, finalEmail].filter(Boolean).join(" • ") || finalEmail || "Gmail Draft"
        : "Copied Link";

  const [updItem, logRes] = await Promise.all([
    query<ShareOutboxItem>(
      `UPDATE share_outbox
       SET status = $3,
           last_channel = $4,
           message_text = $5,
           recipient_name = COALESCE($6, recipient_name),
           recipient_phone = COALESCE($7, recipient_phone),
           recipient_email = COALESCE($8, recipient_email),
           updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [
        item.id,
        authResult.businessId,
        sendStatus,
        d.channel,
        finalMessage,
        finalName || null,
        finalPhone || null,
        finalEmail || null,
      ]
    ),
    query<ShareOutboxLog>(
      `INSERT INTO share_outbox_logs
         (user_id, outbox_id, item_title, source_module, channel, channel_account,
          recipient_label, message_preview, status, error_message, sent_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        authResult.businessId,
        item.id,
        item.title,
        item.source_module,
        d.channel,
        channelAccount,
        recipientLabel,
        fullMessage.slice(0, 280),
        sendStatus,
        errorMessage,
        authResult.actorId,
      ]
    ),
  ]);

  if (sendStatus === "failed") {
    return NextResponse.json(
      {
        success: false,
        error: errorMessage || "Delivery failed",
        item: updItem.rows[0],
        log: logRes.rows[0],
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    success: true,
    item: updItem.rows[0],
    log: logRes.rows[0],
  });
}
