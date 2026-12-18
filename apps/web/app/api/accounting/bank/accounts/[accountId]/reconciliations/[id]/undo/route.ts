import { NextResponse } from "next/server";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { undoReconciliation } from "@/lib/accounting/bank-reconcile";
import { handleBankRouteError } from "@/lib/accounting/bank-http";
import { buildAuditContext } from "@/lib/accounting/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ accountId: string; id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { accountId, id } = await context.params;
  if (!uuidSchema.safeParse(accountId).success || !uuidSchema.safeParse(id).success) {
    return badRequest("Invalid accountId or reconciliation id");
  }

  try {
    await undoReconciliation(userId, accountId, id, { undoneBy: actorId, audit: await buildAuditContext(request) });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
