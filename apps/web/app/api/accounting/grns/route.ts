import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/lib/db";
import { buildAuditContext, recordBlockedAttempt } from "@/lib/accounting/audit";
import { createGrnInTx, listGrns } from "@/lib/accounting/grn";
import {
  badRequest,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser,
} from "@/lib/accounting/helpers";
import { LedgerValidationError, PeriodLockedError } from "@/lib/accounting/ledger";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { ValuationLockError } from "@/lib/accounting/valuation";

const createGrnSchema = z.object({
  contact_id: z.string().uuid("Valid vendor is required"),
  purchase_order_id: z.string().uuid().nullable().optional(),
  challan_number: optionalTrimmedString,
  grn_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "grn_date must be YYYY-MM-DD")
    .optional(),
  notes: optionalTrimmedString,
  lines: z
    .array(
      z.object({
        purchase_order_item_id: z.string().uuid().nullable().optional(),
        item_id: z.string().uuid().nullable().optional(),
        description: z.string().trim().min(1, "Description is required").max(500),
        hsn_code: optionalTrimmedString,
        quantity_received: z.number().finite().positive("Quantity must be greater than 0"),
        unit_price: z.number().finite().min(0, "Unit price cannot be negative"),
      })
    )
    .min(1, "At least one item is required"),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const { page, limit } = parsePagination(url);
  const status = url.searchParams.get("status")?.trim() || undefined;
  const q = url.searchParams.get("q")?.trim() || undefined;

  if (status && !["all", "received", "billed", "cancelled"].includes(status)) {
    return badRequest("Invalid GRN status filter");
  }

  const result = await listGrns(authResult.businessId, {
    status,
    q,
    page,
    pageSize: limit,
  });
  return NextResponse.json({ success: true, ...result });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createGrnSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid GRN data");
  }

  const auditCtx = await buildAuditContext(request);
  try {
    const txResult = await withTransaction((client) =>
      createGrnInTx(client, {
        userId: authResult.businessId,
        data: parsed.data,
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
      { success: true, grn: txResult.grn, lines: txResult.lines },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
      await recordBlockedAttempt(authResult.businessId, auditCtx, {
        action: "grn.create",
        entityType: "grn",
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
    console.error("[accounting/grns] POST error:", err);
    return NextResponse.json({ success: false, error: "Failed to create GRN" }, { status: 500 });
  }
}
