import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext, recordBlockedAttempt } from "@/lib/accounting/audit";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { LedgerValidationError, PeriodLockedError } from "@/lib/accounting/ledger";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { PosError, voidPosSale } from "@/lib/accounting/pos";
import { ValuationLockError } from "@/lib/accounting/valuation";

const voidSchema = z.object({
  reason: z.string().trim().min(1, "Void reason is required").max(500),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ success: false, error: "Sale not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const parsed = voidSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Void reason is required");
  }

  const audit = await buildAuditContext(request, "web", authResult);
  try {
    const result = await voidPosSale({
      userId: authResult.businessId,
      actorId: authResult.actorId,
      role: authResult.role,
      invoiceId: id,
      reason: parsed.data.reason,
      audit,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) {
        await recordBlockedAttempt(authResult.businessId, audit, {
          entityType: "invoice",
          entityId: id,
          reason: "Blocked POS void in locked period",
        });
      }
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof LedgerValidationError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.statusCode });
    }
    if (err instanceof PosError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error("[pos/sales/void] POST error:", err);
    return NextResponse.json({ success: false, error: "Failed to void sale" }, { status: 500 });
  }
}
