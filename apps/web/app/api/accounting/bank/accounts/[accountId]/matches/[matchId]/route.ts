import { NextResponse } from "next/server";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { removeBankMatch } from "@/lib/accounting/bank-match";
import { handleBankRouteError } from "@/lib/accounting/bank-http";
import { buildAuditContext } from "@/lib/accounting/audit";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ accountId: string; matchId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { accountId, matchId } = await context.params;
  if (!uuidSchema.safeParse(accountId).success || !uuidSchema.safeParse(matchId).success) {
    return badRequest("Invalid accountId or matchId");
  }

  try {
    await removeBankMatch(userId, accountId, matchId, await buildAuditContext(request));
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
