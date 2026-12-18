import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { convertEstimateInTx } from "@/lib/accounting/invoices";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError } from "@/lib/accounting/ledger";
import { ValuationLockError } from "@/lib/accounting/valuation";
import { buildAuditContext, recordBlockedAttempt } from "@/lib/accounting/audit";

const convertSchema = z
  .object({
    issue_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "issue_date must be YYYY-MM-DD")
      .optional(),
    due_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "due_date must be YYYY-MM-DD")
      .nullable()
      .optional(),
    status: z.enum(["draft", "sent"]).optional().default("draft"),
  })
  .optional()
  .default({ status: "draft" });

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid estimate id");

  const body = await request.json().catch(() => ({}));
  const parsed = convertSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid convert options");
  }

  const opts = parsed.data;

  try {
    const auditCtx = await buildAuditContext(request);
    const txResult = await withTransaction((client) =>
      convertEstimateInTx(client, {
        userId,
        estimateId: id,
        options: opts,
        audit: auditCtx,
      })
    );

    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json(
      {
        success: true,
        estimate_id: id,
        invoice_id: txResult.invoice.id,
        invoice: txResult.invoice,
        items: txResult.items,
        warnings: txResult.warnings,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'estimate', entityLabel: id, reason: 'Blocked save in locked period (estimate convert)' });
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof LedgerImbalanceError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
    if (err instanceof LedgerValidationError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.statusCode }
      );
    }
    throw err;
  }
}
