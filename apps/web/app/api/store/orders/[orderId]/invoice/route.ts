import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext, recordBlockedAttempt } from "@/lib/accounting/audit";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { LedgerValidationError, PeriodLockedError } from "@/lib/accounting/ledger";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { ValuationLockError } from "@/lib/accounting/valuation";
import { createInvoiceFromStoreOrder, StoreOrderError } from "@/lib/store/store-orders";

const uuidSchema = z.string().uuid();
const invoiceBodySchema = z
  .object({
    issue_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .optional();

export async function POST(
  request: Request,
  context: { params: Promise<{ orderId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { orderId } = await context.params;
  if (!uuidSchema.safeParse(orderId).success) {
    return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
  }

  const rawBody = await request.json().catch(() => ({}));
  const parsed = invoiceBodySchema.safeParse(rawBody);
  const issueDate = parsed.success ? parsed.data?.issue_date : undefined;

  const audit = await buildAuditContext(request, "web", authResult);
  try {
    const order = await createInvoiceFromStoreOrder(authResult.businessId, audit, orderId, {
      issueDate,
    });
    return NextResponse.json({ success: true, order });
  } catch (err) {
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) {
        await recordBlockedAttempt(authResult.businessId, audit, {
          entityType: "store_order",
          entityId: orderId,
          reason: "Blocked store order invoice in locked period",
        });
      }
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof LedgerValidationError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.statusCode });
    }
    if (err instanceof StoreOrderError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error("[store/orders/invoice] POST error:", err);
    return NextResponse.json({ success: false, error: "Failed to create invoice" }, { status: 500 });
  }
}
