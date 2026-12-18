import { NextResponse } from "next/server";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { undoBankImport } from "@/lib/accounting/bank-import";
import { handleBankRouteError } from "@/lib/accounting/bank-http";
import { buildAuditContext } from "@/lib/accounting/audit";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ accountId: string; importId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { accountId, importId } = await context.params;
  if (!uuidSchema.safeParse(accountId).success || !uuidSchema.safeParse(importId).success) {
    return badRequest("Invalid accountId or importId");
  }

  try {
    await undoBankImport(userId, accountId, importId, await buildAuditContext(request));
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
