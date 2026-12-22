import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/lib/db";
import { buildAuditContext, recordBlockedAttempt } from "@/lib/accounting/audit";
import { convertGrnToBillInTx } from "@/lib/accounting/grn";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { LedgerValidationError, PeriodLockedError } from "@/lib/accounting/ledger";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { ValuationLockError } from "@/lib/accounting/valuation";

const convertGrnSchema = z.object({
  bill_number: z.string().trim().min(1, "Supplier bill number is required").max(100),
  bill_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "bill_date must be YYYY-MM-DD")
    .optional(),
  due_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "due_date must be YYYY-MM-DD")
    .nullable()
    .optional(),
  status: z.enum(["draft", "open"]).optional().default("open"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid GRN id");

  const body = await request.json().catch(() => null);
  const parsed = convertGrnSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid bill conversion data");
  }

  const auditCtx = await buildAuditContext(request);
  try {
    const txResult = await withTransaction((client) =>
      convertGrnToBillInTx(client, {
        userId: authResult.businessId,
        grnId: id,
        billNumber: parsed.data.bill_number,
        billDate: parsed.data.bill_date,
        dueDate: parsed.data.due_date,
        status: parsed.data.status,
        audit: auditCtx,
      })
    );
    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }
    return NextResponse.json({ success: true, ...txResult }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
      await recordBlockedAttempt(authResult.businessId, auditCtx, {
        action: "grn.convert_to_bill",
        entityType: "grn",
        entityId: id,
        reason: err.message,
      });
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof ValuationLockError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof LedgerValidationError) {
      return badRequest(err.message);
    }
    console.error("[accounting/grns/[id]/convert] POST error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to convert GRN to bill" },
      { status: 500 }
    );
  }
}
