import { NextResponse } from "next/server";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { getBrs } from "@/lib/accounting/bank-reconcile";
import { handleBankRouteError } from "@/lib/accounting/bank-http";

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
  const asOf = url.searchParams.get("asOf")?.trim() || undefined;
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") || "1", 10) || 1);
  const pageSize = Math.min(
    200,
    Math.max(1, Number.parseInt(url.searchParams.get("pageSize") || "50", 10) || 50)
  );

  try {
    const brs = await getBrs(userId, accountId, { asOf, page, pageSize });
    return NextResponse.json({ success: true, brs });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
