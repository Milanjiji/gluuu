import { NextResponse } from "next/server";
import { withTransaction } from "@/lib/db";
import { buildAuditContext } from "@/lib/accounting/audit";
import {
  badRequest,
  parsePagination,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { createPurchaseOrderInTx, listPurchaseOrders } from "@/lib/accounting/orders";
import { createOrderSchema } from "@/lib/accounting/orders-http";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const { page, limit } = parsePagination(url);
  const status = url.searchParams.get("status")?.trim() || undefined;
  const fulfilment = url.searchParams.get("fulfilment")?.trim() || undefined;
  const contactId = url.searchParams.get("contactId")?.trim() || undefined;
  const from = url.searchParams.get("from")?.trim() || undefined;
  const to = url.searchParams.get("to")?.trim() || undefined;
  const q = url.searchParams.get("q")?.trim() || undefined;

  if (contactId && !uuidSchema.safeParse(contactId).success) {
    return badRequest("Invalid contactId");
  }
  if (status && !["all", "draft", "confirmed", "closed", "cancelled"].includes(status)) {
    return badRequest("Invalid status filter");
  }
  if (
    fulfilment &&
    !["all", "not_invoiced", "partially_invoiced", "fully_invoiced"].includes(
      fulfilment
    )
  ) {
    return badRequest("Invalid fulfilment filter");
  }

  const result = await listPurchaseOrders(userId, {
    status,
    fulfilment,
    contactId,
    from,
    to,
    q,
    page,
    pageSize: limit,
  });

  return NextResponse.json({ success: true, ...result });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid purchase order data");
  }

  const auditCtx = await buildAuditContext(request);
  const txResult = await withTransaction((client) =>
    createPurchaseOrderInTx(client, { userId, data: parsed.data, audit: auditCtx })
  );

  if ("error" in txResult) {
    return NextResponse.json(
      { success: false, error: txResult.error },
      { status: txResult.status }
    );
  }

  return NextResponse.json(
    { success: true, order: txResult.order, lines: txResult.lines },
    { status: 201 }
  );
}
