import { NextResponse } from "next/server";
import { withTransaction } from "@/lib/db";
import { buildAuditContext } from "@/lib/accounting/audit";
import {
  badRequest,
  notFound,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import {
  deletePurchaseOrderInTx,
  getPurchaseOrderDetail,
  updatePurchaseOrderInTx,
} from "@/lib/accounting/orders";
import { updateOrderSchema } from "@/lib/accounting/orders-http";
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

  const detail = await getPurchaseOrderDetail(userId, id);
  if (!detail) return notFound("Purchase order");

  return NextResponse.json({ success: true, ...detail });
}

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
  const parsed = updateOrderSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid purchase order update");
  }

  const auditCtx = await buildAuditContext(request);
  const txResult = await withTransaction((client) =>
    updatePurchaseOrderInTx(client, {
      userId,
      orderId: id,
      data: parsed.data,
      audit: auditCtx,
    })
  );

  if ("error" in txResult) {
    return NextResponse.json(
      { success: false, error: txResult.error },
      { status: txResult.status }
    );
  }

  return NextResponse.json({
    success: true,
    order: txResult.order,
    lines: txResult.lines,
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid purchase order id");

  const auditCtx = await buildAuditContext(request);
  const txResult = await withTransaction((client) =>
    deletePurchaseOrderInTx(client, { userId, orderId: id, audit: auditCtx })
  );

  if ("error" in txResult) {
    return NextResponse.json(
      { success: false, error: txResult.error },
      { status: txResult.status }
    );
  }

  return NextResponse.json({ success: true });
}
