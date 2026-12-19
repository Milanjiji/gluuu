import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext } from "@/lib/accounting/audit";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { confirmStoreOrder, StoreOrderError } from "@/lib/store/store-orders";

const uuidSchema = z.string().uuid();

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

  try {
    const audit = await buildAuditContext(request, "web", authResult);
    const order = await confirmStoreOrder(authResult.businessId, audit, orderId);
    return NextResponse.json({ success: true, order });
  } catch (err) {
    if (err instanceof StoreOrderError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error("[store/orders/confirm] POST error:", err);
    return NextResponse.json({ success: false, error: "Failed to confirm order" }, { status: 500 });
  }
}
