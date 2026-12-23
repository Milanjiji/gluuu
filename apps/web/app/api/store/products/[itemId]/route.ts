import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext, recordBlockedAttempt } from "@/lib/accounting/audit";
import {
  badRequest,
  notFound,
  optionalTrimmedString,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import {
  deleteAccountingItem,
  ItemError,
  updateAccountingItem,
} from "@/lib/accounting/items";
import { LedgerValidationError, PeriodLockedError } from "@/lib/accounting/ledger";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { ValuationLockError } from "@/lib/accounting/valuation";

const patchProductSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    sale_price: z.union([z.number().finite().min(0), z.string().trim().min(1)]).optional(),
    purchase_price: z
      .union([z.number().finite().min(0), z.string().trim().min(1)])
      .nullable()
      .optional(),
    wholesale_price: z
      .union([z.number().finite().min(0), z.string().trim().min(1)])
      .nullable()
      .optional(),
    gst_rate: z.union([z.number().finite().min(0).max(100), z.string().trim().min(1)]).optional(),
    hsn_code: optionalTrimmedString,
    barcode: z.string().trim().max(64).nullable().optional(),
    sku: z.string().trim().max(64).nullable().optional(),
    bin_location: z.string().trim().max(80).nullable().optional(),
    unit: z.string().trim().min(1).max(30).optional(),
    image_url: z.string().trim().max(500).nullable().optional(),
    image_urls: z.array(z.string().trim().max(500)).max(5).nullable().optional(),
    shop_description: z.string().trim().max(500).nullable().optional(),
    show_in_store: z.boolean().optional(),
    store_sort: z.number().int().min(0).max(100000).optional(),
    is_active: z.boolean().optional(),
    track_stock: z.boolean().optional(),
    reorder_level: z.union([z.number().finite().min(0), z.string().trim().min(1)]).nullable().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field is required to update",
  });

export async function PATCH(
  request: Request,
  context: { params: Promise<{ itemId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { itemId } = await context.params;
  if (!uuidSchema.safeParse(itemId).success) {
    return badRequest("Invalid itemId");
  }

  const body = await request.json().catch(() => null);
  const parsed = patchProductSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid store product fields");
  }

  try {
    const product = await updateAccountingItem({
      userId: authResult.businessId,
      actorId: authResult.actorId,
      itemId,
      audit: await buildAuditContext(request, "web", authResult),
      data: parsed.data,
    });
    if (!product) return notFound("Item");
    return NextResponse.json({ success: true, product });
  } catch (err: unknown) {
    if (err instanceof ItemError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) {
        await recordBlockedAttempt(
          authResult.businessId,
          await buildAuditContext(request, "web", authResult),
          { entityType: "item", entityLabel: itemId, reason: "Blocked save in locked period (store product)" }
        );
      }
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof LedgerValidationError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.statusCode });
    }
    console.error("[store/products/[itemId]] PATCH error:", err);
    return NextResponse.json({ success: false, error: "Failed to update store product" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ itemId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { itemId } = await context.params;
  if (!uuidSchema.safeParse(itemId).success) {
    return badRequest("Invalid itemId");
  }

  try {
    const res = await deleteAccountingItem({
      userId: authResult.businessId,
      itemId,
      audit: await buildAuditContext(request, "web", authResult),
    });
    if (!res.deleted) return notFound("Item");
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof ItemError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error("[store/products/[itemId]] DELETE error:", err);
    return NextResponse.json({ success: false, error: "Failed to delete product" }, { status: 500 });
  }
}
