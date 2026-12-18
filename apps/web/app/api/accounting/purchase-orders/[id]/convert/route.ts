import { NextResponse } from "next/server";
import { withTransaction } from "@/lib/db";
import { buildAuditContext, recordBlockedAttempt } from "@/lib/accounting/audit";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { PeriodLockedError } from "@/lib/accounting/ledger";
import { convertPurchaseOrderInTx } from "@/lib/accounting/orders";
import {
  convertPurchaseOrderSchema,
  handleOrderConversionError,
} from "@/lib/accounting/orders-http";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

export async function POST(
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
  const parsed = convertPurchaseOrderSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid conversion payload");
  }

  const d = parsed.data;
  try {
    const auditCtx = await buildAuditContext(request);
    const txResult = await withTransaction((client) =>
      convertPurchaseOrderInTx(client, {
        userId,
        orderId: id,
        lines: d.lines,
        billNumber: d.bill_number,
        billDate: d.bill_date,
        dueDate: d.due_date,
        status: d.status,
        audit: auditCtx,
      })
    );

    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json(
      {
        success: true,
        bill: txResult.bill,
        items: txResult.items,
        warnings: [],
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
      await recordBlockedAttempt(userId, await buildAuditContext(request), {
        entityType: "purchase_order",
        entityId: id,
        reason: "Blocked purchase order conversion in locked period",
      });
    }
    return handleOrderConversionError(err);
  }
}
