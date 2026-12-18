import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { badRequest, optionalTrimmedString, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { createEntryFromStatementLineInTx } from "@/lib/accounting/bank-match";
import { handleBankRouteError } from "@/lib/accounting/bank-http";
import { buildAuditContext } from "@/lib/accounting/audit";

const createEntrySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("expense"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    expense_account_id: z.string().uuid(),
    vendor_id: z.string().uuid().nullable().optional(),
    amount: z.union([z.number().finite().positive(), z.string().trim().min(1)]),
    gst_amount: z.union([z.number().finite().min(0), z.string().trim().min(1)]).optional().default(0),
    is_inter_state: z.boolean().optional().default(false),
    notes: optionalTrimmedString }),
  z.object({
    kind: z.literal("payment_received"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    contact_id: z.string().uuid(),
    invoice_id: z.string().uuid().nullable().optional(),
    reference: optionalTrimmedString,
    notes: optionalTrimmedString,
  }),
  z.object({
    kind: z.literal("payment_paid"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    contact_id: z.string().uuid(),
    bill_id: z.string().uuid().nullable().optional(),
    reference: optionalTrimmedString,
    notes: optionalTrimmedString,
  }),
  z.object({
    kind: z.literal("transfer"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    counter_account_id: z.string().uuid(),
    notes: optionalTrimmedString,
  }),
  z.object({
    kind: z.literal("journal"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    counter_account_id: z.string().uuid(),
    contact_id: z.string().uuid().nullable().optional(),
    narration: z.string().trim().min(1, "Narration is required").max(500),
  }),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ accountId: string; lineId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { accountId, lineId } = await context.params;
  if (!uuidSchema.safeParse(accountId).success || !uuidSchema.safeParse(lineId).success) {
    return badRequest("Invalid accountId or lineId");
  }

  const body = await request.json().catch(() => null);
  const parsed = createEntrySchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid entry payload");
  }

  try {
    const auditCtx = await buildAuditContext(request);
    const result = await withTransaction((client) =>
      createEntryFromStatementLineInTx(client, {
        userId,
        accountId,
        statementLineId: lineId,
        input: parsed.data,
        createdBy: actorId,
        audit: auditCtx,
      })
    );
    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
