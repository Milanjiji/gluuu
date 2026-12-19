import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext } from "@/lib/accounting/audit";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { rejectStoreOrder, StoreOrderError } from "@/lib/store/store-orders";

const uuidSchema = z.string().uuid();
const rejectSchema = z.object({
  reason: z.string().trim().min(1, "Rejection reason is required").max(500),
});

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

  const body = await request.json().catch(() => null);
  const parsed = rejectSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Rejection reason is required");
  }

  try {
    const audit = await buildAuditContext(request, "web", authResult);
    const order = await rejectStoreOrder(authResult.businessId, audit, orderId, parsed.data.reason);
    return NextResponse.json({ success: true, order });
  } catch (err) {
    if (err instanceof StoreOrderError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error("[store/orders/reject] POST error:", err);
    return NextResponse.json({ success: false, error: "Failed to reject order" }, { status: 500 });
  }
}
