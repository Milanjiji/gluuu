import { NextResponse } from "next/server";
import { z } from "zod";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { suggestMatchesForStatementLines } from "@/lib/accounting/bank-match";
import { handleBankRouteError } from "@/lib/accounting/bank-http";

const suggestSchema = z.object({
  statementLineIds: z.array(z.string().uuid()).max(100),
});

export async function POST(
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

  const body = await request.json().catch(() => null);
  const parsed = suggestSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid statementLineIds");
  }

  try {
    const suggestions = await suggestMatchesForStatementLines(
      userId,
      accountId,
      parsed.data.statementLineIds
    );
    return NextResponse.json({ success: true, suggestions });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
