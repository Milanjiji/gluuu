import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import {
  badRequest,
  notFound,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { listPurchaseOrderDocuments } from "@/lib/accounting/orders";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

export async function GET(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid purchase order id");

  const exists = await query<{ id: string }>(
    `SELECT id FROM accounting_purchase_orders WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [id, userId]
  );
  if (!exists.rows[0]) return notFound("Purchase order");

  const documents = await listPurchaseOrderDocuments(userId, id);
  return NextResponse.json({ success: true, documents });
}
