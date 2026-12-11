import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { getAuditFilters } from "@/lib/accounting/audit";

export async function GET() {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;
  const roleCheck = await requireRole(["owner"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const filters = await getAuditFilters(userId);
  return NextResponse.json({ success: true, ...filters });
}
