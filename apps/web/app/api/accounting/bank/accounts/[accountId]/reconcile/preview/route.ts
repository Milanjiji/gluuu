import { NextResponse } from "next/server";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { getReconcilePreview } from "@/lib/accounting/bank-reconcile";
import { handleBankRouteError } from "@/lib/accounting/bank-http";
import { toPaise } from "@/lib/accounting/money";

export async function GET(
  request: Request,
  context: { params: Promise<{ accountId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { accountId } = await context.params;
  if (!uuidSchema.safeParse(accountId).success) {
    return badRequest("Invalid accountId");
  }

  const url = new URL(request.url);
  const endDate = url.searchParams.get("endDate")?.trim() || "";
  const closingStr = url.searchParams.get("closingBalance")?.trim() || "";
  if (!endDate || !closingStr) {
    return badRequest("endDate and closingBalance are required");
  }

  try {
    const closingBalancePaise = toPaise(closingStr);
    const preview = await getReconcilePreview(userId, accountId, {
      endDate,
      closingBalancePaise,
    });
    return NextResponse.json({ success: true, preview });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
