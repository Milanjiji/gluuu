import { NextResponse } from "next/server";
import { z } from "zod";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import {
  getBankAccountSettings,
  requireBankOrUpiAccount,
  upsertBankAccountSettings } from "@/lib/accounting/bank-import";
import { handleBankRouteError } from "@/lib/accounting/bank-http";
import { toPaise } from "@/lib/accounting/money";
import { parseValidDate } from "@/lib/accounting/reports";
import { buildAuditContext } from "@/lib/accounting/audit";

const settingsSchema = z.object({
  start_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "start_date must be YYYY-MM-DD"),
  opening_statement_balance: z.union([
    z.string().trim().min(1),
    z.number().finite(),
  ]),
});

export async function GET(request: Request,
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

  try {
    const account = await requireBankOrUpiAccount(userId, accountId);
    const settings = await getBankAccountSettings(userId, accountId);
    return NextResponse.json({ success: true, account, settings });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}

export async function PUT(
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
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid bank settings");
  }

  let openingPaise: number;
  try {
    const validDate = parseValidDate(parsed.data.start_date, "start_date");
    openingPaise = toPaise(parsed.data.opening_statement_balance);
    const settings = await upsertBankAccountSettings(userId, accountId, {
      startDate: validDate,
      openingStatementBalancePaise: openingPaise,
      isOwner: roleCheck.role === "owner",
      audit: await buildAuditContext(request),
    });
    return NextResponse.json({ success: true, settings });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
