import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  ensureOutboxTables,
  type ShareOutboxItem,
  type ShareOutboxLog,
} from "@/lib/outbox/outbox";

const createSchema = z.object({
  source_module: z
    .enum(["accounting", "store", "marketing", "hr", "custom"])
    .default("custom"),
  source_ref_id: z.string().trim().max(120).nullable().optional(),
  title: z.string().trim().min(1, "Title is required").max(180),
  payload_type: z.enum(["text", "link", "pdf", "image"]).default("text"),
  message_text: z.string().trim().max(4000).default(""),
  link_url: z.string().trim().max(600).nullable().optional(),
  file_url: z.string().trim().max(600).nullable().optional(),
  recipient_name: z.string().trim().max(160).nullable().optional(),
  recipient_phone: z.string().trim().max(40).nullable().optional(),
  recipient_email: z.string().trim().max(160).nullable().optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(
    ["owner", "accountant", "cashier", "staff"],
    authResult
  );
  if (!roleCheck.ok) return forbiddenResponse();

  await ensureOutboxTables();

  const [itemsRes, logsRes] = await Promise.all([
    query<ShareOutboxItem>(
      `SELECT *
       FROM share_outbox
       WHERE user_id = $1
       ORDER BY CASE status WHEN 'queued' THEN 0 WHEN 'failed' THEN 1 ELSE 2 END,
                created_at DESC
       LIMIT 100`,
      [authResult.businessId]
    ),
    query<ShareOutboxLog>(
      `SELECT *
       FROM share_outbox_logs
       WHERE user_id = $1
       ORDER BY sent_at DESC
       LIMIT 150`,
      [authResult.businessId]
    ),
  ]);

  const pendingCount = itemsRes.rows.filter((i) => i.status !== "sent").length;

  return NextResponse.json({
    success: true,
    items: itemsRes.rows,
    logs: logsRes.rows,
    pendingCount,
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(
    ["owner", "accountant", "cashier", "staff"],
    authResult
  );
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid outbox item");
  }

  await ensureOutboxTables();
  const d = parsed.data;

  const ins = await query<ShareOutboxItem>(
    `INSERT INTO share_outbox
       (user_id, source_module, source_ref_id, title, payload_type, message_text,
        link_url, file_url, recipient_name, recipient_phone, recipient_email, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING *`,
    [
      authResult.businessId,
      d.source_module,
      d.source_ref_id || null,
      d.title,
      d.payload_type,
      d.message_text,
      d.link_url || null,
      d.file_url || null,
      d.recipient_name || null,
      d.recipient_phone || null,
      d.recipient_email || null,
      authResult.actorId,
    ]
  );

  return NextResponse.json(
    { success: true, item: ins.rows[0] },
    { status: 201 }
  );
}
