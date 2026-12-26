import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext, recordBlockedAttempt } from "@/lib/accounting/audit";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { LedgerValidationError, PeriodLockedError } from "@/lib/accounting/ledger";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { completePosSale, listPosSalesPaginated, PosError } from "@/lib/accounting/pos";
import { POS_MAX_LINES, POS_MAX_QTY, POS_MIN_QTY } from "@/lib/accounting/pos-math";
import { ValuationLockError } from "@/lib/accounting/valuation";

const completeSaleSchema = z.object({
  sessionId: z.string().uuid("Invalid sessionId"),
  lines: z
    .array(
      z.object({
        itemId: z.string().uuid("Invalid itemId"),
        quantity: z.number().finite().min(POS_MIN_QTY).max(POS_MAX_QTY),
        unitPricePaise: z.number().int().min(0).nullable().optional(),
        serialNumbers: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
      })
    )
    .min(1, "At least one item is required")
    .max(POS_MAX_LINES, `Maximum ${POS_MAX_LINES} lines allowed`),
  discount: z.number().finite().min(0).optional().default(0),
  discountType: z.enum(["flat", "percent"]).optional().default("flat"),
  customerContactId: z.string().uuid().nullable().optional(),
  payments: z
    .array(
      z.object({
        method: z.enum(["cash", "upi", "card"]),
        amountPaise: z.number().int().positive("Payment amount must be positive"),
        reference: z.string().trim().max(120).nullable().optional(),
      })
    )
    .default([]),
  placeOfSupply: z.string().trim().max(80).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  idempotencyKey: z.string().trim().min(8).max(128).nullable().optional(),
  overrideMpin: z.string().trim().regex(/^\d{4}$/).nullable().optional(),
  salespersonName: z.string().trim().max(80).nullable().optional(),
  contractorName: z.string().trim().max(80).nullable().optional(),
  contractorCommissionPct: z.number().min(0).max(50).nullable().optional(),
  siteDelivery: z
    .object({
      siteAddress: z.string().trim().min(1).max(300),
      vehicleInfo: z.string().trim().max(120).nullable().optional(),
    })
    .nullable()
    .optional(),
  tradeIn: z
    .object({
      deviceName: z.string().trim().min(1).max(160),
      serialOrImei: z.string().trim().max(80).nullable().optional(),
      valueRupees: z.number().min(0).max(1000000),
    })
    .nullable()
    .optional(),
  oldGold: z
    .object({
      description: z.string().trim().min(1).max(160),
      weightGrams: z.number().min(0).max(100000),
      purity: z.string().trim().max(20).nullable().optional(),
      valueRupees: z.number().min(0).max(10000000),
    })
    .nullable()
    .optional(),
  voucherCode: z.string().trim().max(40).nullable().optional(),
  voucherAmountRupees: z.number().min(0).max(1000000).nullable().optional(),
  doctorName: z.string().trim().max(120).nullable().optional(),
  patientName: z.string().trim().max(120).nullable().optional(),
  prescriptionNumber: z.string().trim().max(60).nullable().optional(),
  staffChangePocket: z
    .object({
      amountPaise: z.number().int().positive("Staff change amount must be positive"),
      staffName: z.string().trim().max(120).nullable().optional(),
    })
    .nullable()
    .optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const sessionId = url.searchParams.get("sessionId");
  const q = url.searchParams.get("q");
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") || "1", 10) || 1);
  const pageSize = Math.min(
    50,
    Math.max(1, Number.parseInt(url.searchParams.get("pageSize") || "20", 10) || 20)
  );
  const result = await listPosSalesPaginated({
    userId: authResult.businessId,
    actorId: authResult.actorId,
    role: authResult.role,
    sessionId,
    q,
    page,
    pageSize,
  });
  return NextResponse.json({ success: true, ...result });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = completeSaleSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid POS sale payload");
  }

  const audit = await buildAuditContext(request, "web", authResult);
  try {
    const result = await completePosSale({
      userId: authResult.businessId,
      actorId: authResult.actorId,
      role: authResult.role,
      audit,
      input: parsed.data,
    });
    return NextResponse.json(
      { success: true, ...result },
      { status: result.idempotentReplay ? 200 : 201 }
    );
  } catch (err) {
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) {
        await recordBlockedAttempt(authResult.businessId, audit, {
          entityType: "invoice",
          reason: "Blocked POS sale in locked period",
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
    console.error("[pos/sales] POST error:", err);
    return NextResponse.json({ success: false, error: "Failed to complete sale" }, { status: 500 });
  }
}
