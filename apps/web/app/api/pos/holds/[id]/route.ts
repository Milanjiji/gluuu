import { NextResponse } from "next/server";
import { buildAuditContext } from "@/lib/accounting/audit";
import { requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { deletePosHold } from "@/lib/accounting/pos";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ success: false, error: "Held bill not found" }, { status: 404 });
  }

  const audit = await buildAuditContext(request, "web", authResult);
  const removed = await deletePosHold({
    userId: authResult.businessId,
    holdId: id,
    audit,
  });
  if (!removed) {
    return NextResponse.json({ success: false, error: "Held bill not found" }, { status: 404 });
  }
  return NextResponse.json({ success: true });
}
