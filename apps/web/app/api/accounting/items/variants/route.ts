import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext, recordBlockedAttempt } from "@/lib/accounting/audit";
import { badRequest, optionalTrimmedString, requireAuthUser } from "@/lib/accounting/helpers";
import { createProductWithVariants, ItemError } from "@/lib/accounting/items";
import { LedgerValidationError, PeriodLockedError } from "@/lib/accounting/ledger";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { ValuationLockError } from "@/lib/accounting/valuation";

const numOrStr = z.union([z.number().finite().min(0), z.string().trim().min(1)]);

export const createVariantsSchema = z.object({
  parent: z.object({
    name: z.string().trim().min(1, "Product name is required").max(200),
    description: optionalTrimmedString,
    type: z.enum(["product", "service"]).optional().default("product"),
    unit: z.string().trim().min(1).max(30).optional().default("pcs"),
    sale_price: numOrStr.optional().default(0),
    purchase_price: numOrStr.nullable().optional(),
    wholesale_price: numOrStr.nullable().optional(),
    gst_rate: z.union([z.number().finite().min(0).max(100), z.string().trim().min(1)]).optional().default(18),
    hsn_code: optionalTrimmedString,
    image_url: z.string().trim().max(500).nullable().optional(),
    image_urls: z.array(z.string().trim().max(500)).max(5).nullable().optional(),
    shop_description: z.string().trim().max(500).nullable().optional(),
    show_in_store: z.boolean().optional().default(false),
    store_sort: z.number().int().min(0).max(100000).optional().default(0),
    is_active: z.boolean().optional().default(true),
  }),
  optionDefinitions: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(40),
        values: z.array(z.string().trim().min(1).max(40)).min(1).max(20),
      })
    )
    .min(1)
    .max(3),
  variants: z
    .array(
      z.object({
        options: z.record(z.string().trim().min(1), z.string().trim().min(1).max(60)),
        sku: z.string().trim().max(64).nullable().optional(),
        barcode: z.string().trim().max(64).nullable().optional(),
        bin_location: z.string().trim().max(80).nullable().optional(),
        sale_price: numOrStr,
        purchase_price: numOrStr.nullable().optional(),
        wholesale_price: numOrStr.nullable().optional(),
        track_stock: z.boolean().optional().default(true),
        stock_qty: z.union([z.number().finite(), z.string().trim().min(1)]).optional().default(0),
        opening_unit_cost: numOrStr.optional().default(0),
        reorder_level: numOrStr.nullable().optional(),
      })
    )
    .min(1)
    .max(50),
});

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createVariantsSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid variant product data");
  }

  try {
    const result = await createProductWithVariants({
      userId,
      actorId,
      audit: await buildAuditContext(request, "web", authResult),
      data: parsed.data,
    });
    return NextResponse.json(
      {
        success: true,
        parent: result.parent,
        variants: result.variants,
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
        await recordBlockedAttempt(userId, await buildAuditContext(request, "web", authResult), {
          entityType: "item",
          entityLabel: null,
          reason: "Blocked save in locked period (item variants)",
        });
      }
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
