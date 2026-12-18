import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { createBankMatchInTx } from "@/lib/accounting/bank-match";
import { handleBankRouteError } from "@/lib/accounting/bank-http";
import { fromPaise } from "@/lib/accounting/money";
import { buildAuditContext } from "@/lib/accounting/audit";

const acceptSchema = z.object({
  matches: z
    .array(
      z.object({
        statementLineIds: z.array(z.string().uuid()).min(1),
        ledgerLineIds: z.array(z.string().uuid()).min(1) })
    )
    .min(1)
    .max(100),
});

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
  const parsed = acceptSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid suggestions payload");
  }

  try {
    const summary = await withTransaction(async (client) => {
      let totalPaise = 0;
      const matchIds: string[] = [];
      for (const m of parsed.data.matches) {
        const res = await createBankMatchInTx(client, {
          userId,
          accountId,
          kind: "suggested",
          statementLineIds: m.statementLineIds,
          ledgerLineIds: m.ledgerLineIds,
          createdBy: actorId,
          audit: await buildAuditContext(request),
        });
        matchIds.push(res.matchId);
        totalPaise += res.stmtTotalPaise;
      }
      return { count: matchIds.length, matchIds, total: fromPaise(totalPaise) };
    });

    return NextResponse.json({ success: true, ...summary }, { status: 201 });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
