import { NextResponse } from "next/server";
import { withTransaction } from "@/lib/db";
import { buildAuditContext } from "@/lib/accounting/audit";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { changePurchaseOrderStatusInTx } from "@/lib/accounting/orders";
import { orderStatusSchema } from "@/lib/accounting/orders-http";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid purchase order id");

  const body = await request.json().catch(() => null);
  const parsed = orderStatusSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid status");
  }

  const auditCtx = await buildAuditContext(request);
  const txResult = await withTransaction((client) =>
    changePurchaseOrderStatusInTx(client, {
      userId,
      orderId: id,
      status: parsed.data.status,
      closeReason: parsed.data.close_reason,
      audit: auditCtx,
    })
  );

  if ("error" in txResult) {
    return NextResponse.json(
      { success: false, error: txResult.error },
      { status: txResult.status }
    );
  }

  return NextResponse.json({ success: true, order: txResult.order });
}
