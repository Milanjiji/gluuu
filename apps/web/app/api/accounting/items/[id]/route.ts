import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  notFound,
  optionalTrimmedString,
  requireAuthUser,
  serializeItem,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { LedgerValidationError, PeriodLockedError } from "@/lib/accounting/ledger";
import { ValuationLockError } from "@/lib/accounting/valuation";
import { buildAuditContext, recordBlockedAttempt } from "@/lib/accounting/audit";
import {
  deleteAccountingItem,
  ItemError,
  updateAccountingItem,
} from "@/lib/accounting/items";

const updateItemSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    description: optionalTrimmedString,
    type: z.enum(["product", "service"]).optional(),
    unit: z.string().trim().min(1).max(30).optional(),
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
    track_stock: z.boolean().optional(),
    stock_qty: z.union([z.number().finite(), z.string().trim().min(1)]).optional(),
    reorder_level: z.union([z.number().finite().min(0), z.string().trim().min(1)]).nullable().optional(),
    opening_unit_cost: z.union([z.number().finite().min(0), z.string().trim().min(1)]).optional(),
    image_url: z.string().trim().max(500).nullable().optional(),
    image_urls: z.array(z.string().trim().max(500)).max(5).nullable().optional(),
    is_active: z.boolean().optional(),
    mrp: z.union([z.number().finite().min(0), z.string().trim().min(1)]).nullable().optional(),
    apparel_brand: z.string().trim().max(80).nullable().optional(),
    apparel_season: z.string().trim().max(80).nullable().optional(),
    apparel_gender: z.string().trim().max(40).nullable().optional(),
    apparel_fabric: z.string().trim().max(80).nullable().optional(),
    apparel_style_code: z.string().trim().max(64).nullable().optional(),
    is_loose_item: z.boolean().optional(),
    pack_unit: z.string().trim().max(30).nullable().optional(),
    pack_size: z.union([z.number().finite().positive(), z.string().trim().min(1)]).nullable().optional(),
    requires_serial: z.boolean().optional(),
    warranty_months: z.union([z.number().int().min(0).max(120), z.string().trim().min(1)]).nullable().optional(),
    coverage_sqft_per_unit: z.union([z.number().finite().positive(), z.string().trim().min(1)]).nullable().optional(),
    jewellery_purity: z.string().trim().max(20).nullable().optional(),
    net_weight_grams: z.union([z.number().finite().min(0), z.string().trim().min(1)]).nullable().optional(),
    making_charge_per_gram: z.union([z.number().finite().min(0), z.string().trim().min(1)]).nullable().optional(),
    huid_code: z.string().trim().max(40).nullable().optional(),
    isbn_code: z.string().trim().max(40).nullable().optional(),
    book_author: z.string().trim().max(120).nullable().optional(),
    book_publisher: z.string().trim().max(120).nullable().optional(),
    is_schedule_h: z.boolean().optional(),
    drug_composition: z.string().trim().max(200).nullable().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field is required to update",
  });

export async function GET(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid item id");

  const res = await query(
    `SELECT * FROM accounting_items WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1`,
    [id, userId]
  );
  if (!res.rows[0]) return notFound("Item");

  return NextResponse.json({
    success: true,
    item: serializeItem(res.rows[0]),
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid item id");

  const body = await request.json().catch(() => null);
  const parsed = updateItemSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid item update");
  }

  try {
    const item = await updateAccountingItem({
      userId,
      actorId,
      itemId: id,
      audit: await buildAuditContext(request, "web", authResult),
      data: parsed.data,
    });
    if (!item) return notFound("Item");
    return NextResponse.json({ success: true, item });
  } catch (err: unknown) {
    if (err instanceof ItemError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(request, "web", authResult), { entityType: 'item', entityLabel: id, reason: 'Blocked save in locked period (item)' });
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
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

export async function DELETE(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId } = authResult;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid item id");

  try {
    const res = await deleteAccountingItem({
      userId,
      itemId: id,
      audit: await buildAuditContext(request, "web", authResult),
    });
    if (!res.deleted) return notFound("Item");
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof ItemError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    throw err;
  }
}
