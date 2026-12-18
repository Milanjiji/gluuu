import { NextResponse } from "next/server";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { listBankAccountsSummary } from "@/lib/accounting/bank-reconcile";
import { handleBankRouteError } from "@/lib/accounting/bank-http";

export async function GET(request?: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  try {
    const accounts = await listBankAccountsSummary(userId);
    return NextResponse.json({ success: true, accounts });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
