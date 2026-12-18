import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { createBankMatchInTx } from "@/lib/accounting/bank-match";
import { handleBankRouteError } from "@/lib/accounting/bank-http";
import { fromPaise } from "@/lib/accounting/money";
import { buildAuditContext } from "@/lib/accounting/audit";

const matchSchema = z.object({
  statementLineIds: z.array(z.string().uuid()).min(1),
  ledgerLineIds: z.array(z.string().uuid()).min(1) });

export async function POST(
  request: Request,
  context: { params: Promise<{ accountId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { accountId } = await context.params;
  if (!uuidSchema.safeParse(accountId).success) {
    return badRequest("Invalid accountId");
  }

  const body = await request.json().catch(() => null);
  const parsed = matchSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid match payload");
  }

  try {
    const auditCtx = await buildAuditContext(request);
    const res = await withTransaction((client) =>
      createBankMatchInTx(client, {
        userId,
        accountId,
        kind: "manual",
        statementLineIds: parsed.data.statementLineIds,
        ledgerLineIds: parsed.data.ledgerLineIds,
        createdBy: actorId,
        audit: auditCtx,
      })
    );
    return NextResponse.json(
      {
        success: true,
        matchId: res.matchId,
        matchedTotal: fromPaise(res.stmtTotalPaise),
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
