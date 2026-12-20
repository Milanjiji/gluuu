import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext } from "@/lib/accounting/audit";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { createPosHold, listPosHolds, PosError } from "@/lib/accounting/pos";
import { POS_HOLD_MAX_LINES, POS_MAX_QTY, POS_MIN_QTY } from "@/lib/accounting/pos-math";

const createHoldSchema = z.object({
  sessionId: z.string().uuid().nullable().optional(),
  label: z.string().trim().min(1).max(80).default("Held bill"),
  customerContactId: z.string().uuid().nullable().optional(),
  cart: z
    .array(
      z.object({
        itemId: z.string().uuid(),
        quantity: z.number().finite().min(POS_MIN_QTY).max(POS_MAX_QTY),
        unitPricePaise: z.number().int().min(0).nullable().optional(),
      })
    )
    .min(1, "Cart cannot be empty")
    .max(POS_HOLD_MAX_LINES, `Maximum ${POS_HOLD_MAX_LINES} lines allowed`),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const holds = await listPosHolds(authResult.businessId);
  return NextResponse.json({ success: true, holds });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createHoldSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid hold payload");
  }

  try {
    const audit = await buildAuditContext(request, "web", authResult);
    const hold = await createPosHold({
      userId: authResult.businessId,
      actorId: authResult.actorId,
      sessionId: parsed.data.sessionId ?? null,
      label: parsed.data.label,
      cart: parsed.data.cart,
      customerContactId: parsed.data.customerContactId ?? null,
      audit,
    });
    return NextResponse.json({ success: true, hold }, { status: 201 });
  } catch (err) {
    if (err instanceof PosError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error("[pos/holds] POST error:", err);
    return NextResponse.json({ success: false, error: "Failed to hold bill" }, { status: 500 });
  }
}
