import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  notFound,
  requireAuthUser,
  serializeInvoice,
  uuidSchema,
} from "@/lib/accounting/helpers";

const statusSchema = z.object({
  status: z.enum(["draft", "sent", "partially_paid", "paid", "cancelled"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid invoice id");

  const body = await request.json().catch(() => null);
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid status");
  }

  const res = await query(
    `UPDATE accounting_invoices
     SET status = $3, updated_at = NOW()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING *`,
    [id, userId, parsed.data.status]
  );

  if (!res.rows[0]) return notFound("Invoice");

  return NextResponse.json({
    success: true,
    invoice: serializeInvoice(res.rows[0]),
  });
}
