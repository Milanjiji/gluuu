import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext } from "@/lib/accounting/audit";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { LedgerValidationError, PeriodLockedError } from "@/lib/accounting/ledger";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { PosError, settleStaffChange } from "@/lib/accounting/pos";

const settleSchema = z.object({
  method: z.enum(["cash", "bank", "upi"]).default("cash"),
  sessionId: z.string().uuid().nullable().optional(),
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
    return badRequest("Invalid staff change id");
  }

  const body = await request.json().catch(() => null);
  const parsed = settleSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid settle payload");
  }

  const audit = await buildAuditContext(request, "web", authResult);
  try {
    const result = await settleStaffChange({
      userId: authResult.businessId,
      actorId: authResult.actorId,
      staffChangeId: id,
      method: parsed.data.method,
      sessionId: parsed.data.sessionId ?? null,
      audit,
    });
    return NextResponse.json({ success: true, item: result });
  } catch (err) {
    if (err instanceof PeriodLockedError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof LedgerValidationError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.statusCode });
    }
    if (err instanceof PosError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    throw err;
  }
}
