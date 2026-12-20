import { NextResponse } from "next/server";
import { requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { getPosSaleReceipt, PosError } from "@/lib/accounting/pos";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ success: false, error: "Sale not found" }, { status: 404 });
  }

  try {
    const receipt = await getPosSaleReceipt({
      userId: authResult.businessId,
      actorId: authResult.actorId,
      role: authResult.role,
      invoiceId: id,
    });
    if (!receipt) {
      return NextResponse.json({ success: false, error: "Sale not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, receipt });
  } catch (err) {
    if (err instanceof PosError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error("[pos/sales/[id]] GET error:", err);
    return NextResponse.json({ success: false, error: "Failed to load receipt" }, { status: 500 });
  }
}
