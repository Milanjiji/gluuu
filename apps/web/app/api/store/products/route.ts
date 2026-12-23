import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext, recordBlockedAttempt } from "@/lib/accounting/audit";
import {
  badRequest,
  optionalTrimmedString,
  requireAuthUser,
} from "@/lib/accounting/helpers";
import { createAccountingItem, ItemError } from "@/lib/accounting/items";
import { LedgerValidationError, PeriodLockedError } from "@/lib/accounting/ledger";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { ValuationLockError } from "@/lib/accounting/valuation";
import { listStoreProducts } from "@/lib/store/store";

const createStoreProductSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  sale_price: z.union([z.number().finite().min(0), z.string().trim().min(1)]).optional().default(0),
  purchase_price: z
    .union([z.number().finite().min(0), z.string().trim().min(1)])
    .nullable()
    .optional(),
  wholesale_price: z
    .union([z.number().finite().min(0), z.string().trim().min(1)])
    .nullable()
    .optional(),
  image_url: z.string().trim().max(500).nullable().optional(),
  image_urls: z.array(z.string().trim().max(500)).max(5).nullable().optional(),
  shop_description: z.string().trim().max(500).nullable().optional(),
  store_sort: z.number().int().min(0).max(100000).optional().default(0),
  unit: z.string().trim().min(1).max(30).optional().default("pcs"),
  gst_rate: z.union([z.number().finite().min(0).max(100), z.string().trim().min(1)]).optional().default(18),
  hsn_code: optionalTrimmedString,
  barcode: z.string().trim().max(64).nullable().optional(),
  sku: z.string().trim().max(64).nullable().optional(),
  bin_location: z.string().trim().max(80).nullable().optional(),
  show_in_store: z.boolean().optional().default(true),
  track_stock: z.boolean().optional().default(false),
  stock_qty: z.union([z.number().finite(), z.string().trim().min(1)]).optional().default(0),
  reorder_level: z.union([z.number().finite().min(0), z.string().trim().min(1)]).nullable().optional(),
  opening_unit_cost: z.union([z.number().finite().min(0), z.string().trim().min(1)]).optional().default(0),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const products = await listStoreProducts(authResult.businessId);
  const lowStockCount = products.filter((p) => p.is_low_stock).length;
  return NextResponse.json({ success: true, products, lowStockCount });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createStoreProductSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid product data");
  }

  try {
    const result = await createAccountingItem({
      userId: authResult.businessId,
      actorId: authResult.actorId,
      audit: await buildAuditContext(request, "web", authResult),
      data: {
        ...parsed.data,
        type: "product",
        is_active: true,
      },
    });
    return NextResponse.json(
      {
        success: true,
        product: result.item,
        duplicateNameWarning: result.duplicateNameWarning,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof ItemError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) {
        await recordBlockedAttempt(
          authResult.businessId,
          await buildAuditContext(request, "web", authResult),
          { entityType: "item", entityLabel: null, reason: "Blocked save in locked period (store product)" }
        );
      }
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof LedgerValidationError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.statusCode });
    }
    console.error("[store/products] POST error:", err);
    return NextResponse.json({ success: false, error: "Failed to create product" }, { status: 500 });
  }
}
