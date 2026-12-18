import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { getSalesOrderSummary } from "@/lib/accounting/orders";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

export async function GET() {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const summary = await getSalesOrderSummary(userId);
  return NextResponse.json({ success: true, summary });
}
