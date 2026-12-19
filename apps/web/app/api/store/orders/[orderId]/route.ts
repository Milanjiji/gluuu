import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { getStoreOrderDetail } from "@/lib/store/store-orders";

const uuidSchema = z.string().uuid();

export async function GET(
  request: Request,
  context: { params: Promise<{ orderId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { orderId } = await context.params;
  if (!uuidSchema.safeParse(orderId).success) {
    return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
  }

  const order = await getStoreOrderDetail(authResult.businessId, orderId);
  if (!order) {
    return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
  }
  return NextResponse.json({ success: true, order });
}
