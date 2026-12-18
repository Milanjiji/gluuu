import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { getPurchaseOrderSummary } from "@/lib/accounting/orders";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

export async function GET(request?: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const summary = await getPurchaseOrderSummary(userId);
  return NextResponse.json({ success: true, summary });
}
