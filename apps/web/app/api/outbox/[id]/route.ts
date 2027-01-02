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
import { ensureOutboxTables, type ShareOutboxItem } from "@/lib/outbox/outbox";

const patchSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  message_text: z.string().trim().max(4000).optional(),
  recipient_name: z.string().trim().max(160).nullable().optional(),
  recipient_phone: z.string().trim().max(40).nullable().optional(),
  recipient_email: z.string().trim().max(160).nullable().optional(),
  status: z.enum(["queued", "sent", "failed"]).optional(),
});

export async function PATCH(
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
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid update");
  }

  await ensureOutboxTables();

  const existing = await query<ShareOutboxItem>(
    `SELECT * FROM share_outbox WHERE id = $1 AND user_id = $2`,
    [id, authResult.businessId]
  );
  if (!existing.rows[0]) {
    return notFound("Outbox item not found");
  }
  const cur = existing.rows[0];
  const d = parsed.data;

  const upd = await query<ShareOutboxItem>(
    `UPDATE share_outbox
     SET title = $3,
         message_text = $4,
         recipient_name = $5,
         recipient_phone = $6,
         recipient_email = $7,
         status = $8,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2
     RETURNING *`,
    [
      id,
      authResult.businessId,
      d.title ?? cur.title,
      d.message_text ?? cur.message_text,
      d.recipient_name !== undefined ? d.recipient_name : cur.recipient_name,
      d.recipient_phone !== undefined ? d.recipient_phone : cur.recipient_phone,
      d.recipient_email !== undefined ? d.recipient_email : cur.recipient_email,
      d.status ?? cur.status,
    ]
  );

  return NextResponse.json({ success: true, item: upd.rows[0] });
}

export async function DELETE(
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

  await ensureOutboxTables();

  const del = await query(
    `DELETE FROM share_outbox WHERE id = $1 AND user_id = $2 RETURNING id`,
    [id, authResult.businessId]
  );
  if (!del.rows[0]) {
    return notFound("Outbox item not found");
  }

  return NextResponse.json({ success: true });
}
