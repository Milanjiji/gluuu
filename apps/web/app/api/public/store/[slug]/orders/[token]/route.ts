import { NextResponse } from "next/server";
import { getPublicStoreOrderByToken } from "@/lib/store/store-orders";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string; token: string }> }
) {
  const { slug, token } = await context.params;
  const order = await getPublicStoreOrderByToken(slug, token);
  if (!order) {
    return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
  }
  return NextResponse.json({ success: true, order });
}
