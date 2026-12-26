import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser,
  serializeItem,
} from "@/lib/accounting/helpers";
import { PeriodLockedError, LedgerValidationError } from "@/lib/accounting/ledger";
import { ValuationLockError } from "@/lib/accounting/valuation";
import { buildAuditContext, recordBlockedAttempt } from "@/lib/accounting/audit";
import { createAccountingItem, ItemError } from "@/lib/accounting/items";

const createItemSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  description: optionalTrimmedString,
  type: z.enum(["product", "service"]),
  unit: z.string().trim().min(1).max(30).optional().default("pcs"),
  sale_price: z.union([z.number().finite().min(0), z.string().trim().min(1)]).optional().default(0),
  purchase_price: z
    .union([z.number().finite().min(0), z.string().trim().min(1)])
    .nullable()
    .optional(),
  wholesale_price: z
    .union([z.number().finite().min(0), z.string().trim().min(1)])
    .nullable()
    .optional(),
  gst_rate: z.union([z.number().finite().min(0).max(100), z.string().trim().min(1)]).optional().default(18),
  hsn_code: optionalTrimmedString,
  barcode: z.string().trim().max(64).nullable().optional(),
  sku: z.string().trim().max(64).nullable().optional(),
  bin_location: z.string().trim().max(80).nullable().optional(),
  track_stock: z.boolean().optional().default(false),
  stock_qty: z.union([z.number().finite(), z.string().trim().min(1)]).optional().default(0),
  reorder_level: z.union([z.number().finite().min(0), z.string().trim().min(1)]).nullable().optional(),
  opening_unit_cost: z.union([z.number().finite().min(0), z.string().trim().min(1)]).optional().default(0),
  image_url: z.string().trim().max(500).nullable().optional(),
  image_urls: z.array(z.string().trim().max(500)).max(5).nullable().optional(),
  is_active: z.boolean().optional().default(true),
  mrp: z.union([z.number().finite().min(0), z.string().trim().min(1)]).nullable().optional(),
  apparel_brand: z.string().trim().max(80).nullable().optional(),
  apparel_season: z.string().trim().max(80).nullable().optional(),
  apparel_gender: z.string().trim().max(40).nullable().optional(),
  apparel_fabric: z.string().trim().max(80).nullable().optional(),
  apparel_style_code: z.string().trim().max(64).nullable().optional(),
  is_loose_item: z.boolean().optional().default(false),
  pack_unit: z.string().trim().max(30).nullable().optional(),
  pack_size: z.union([z.number().finite().positive(), z.string().trim().min(1)]).nullable().optional(),
  requires_serial: z.boolean().optional().default(false),
  warranty_months: z.union([z.number().int().min(0).max(120), z.string().trim().min(1)]).nullable().optional(),
  coverage_sqft_per_unit: z.union([z.number().finite().positive(), z.string().trim().min(1)]).nullable().optional(),
  jewellery_purity: z.string().trim().max(20).nullable().optional(),
  net_weight_grams: z.union([z.number().finite().min(0), z.string().trim().min(1)]).nullable().optional(),
  making_charge_per_gram: z.union([z.number().finite().min(0), z.string().trim().min(1)]).nullable().optional(),
  huid_code: z.string().trim().max(40).nullable().optional(),
  isbn_code: z.string().trim().max(40).nullable().optional(),
  book_author: z.string().trim().max(120).nullable().optional(),
  book_publisher: z.string().trim().max(120).nullable().optional(),
  is_schedule_h: z.boolean().optional().default(false),
  drug_composition: z.string().trim().max(200).nullable().optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);
  const typeParam = url.searchParams.get("type")?.trim() || "";
  const activeParam = url.searchParams.get("active")?.trim() || "";
  const inStoreParam = url.searchParams.get("in_store")?.trim() || "";
  const search = url.searchParams.get("search")?.trim() || "";

  const conditions = ["user_id = $1", "deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (typeParam && ["product", "service"].includes(typeParam)) {
    params.push(typeParam);
    conditions.push(`type = $${params.length}`);
  }

  if (activeParam === "true") {
    conditions.push("is_active = TRUE");
  } else if (activeParam === "false") {
    conditions.push("is_active = FALSE");
  }

  if (inStoreParam === "true") {
    conditions.push("show_in_store = TRUE");
  } else if (inStoreParam === "false") {
    conditions.push("show_in_store = FALSE");
  }

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(name ILIKE $${idx} OR COALESCE(description, '') ILIKE $${idx} OR COALESCE(hsn_code, '') ILIKE $${idx} OR COALESCE(sku, '') ILIKE $${idx} OR COALESCE(barcode, '') ILIKE $${idx} OR COALESCE(bin_location, '') ILIKE $${idx})`
    );
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total FROM accounting_items WHERE ${where}`,
      params
    ),
    query(
      `SELECT * FROM accounting_items
       WHERE ${where}
       ORDER BY created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);

  return NextResponse.json({
    success: true,
    items: listRes.rows.map(serializeItem),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createItemSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid item data");
  }

  try {
    const result = await createAccountingItem({
      userId,
      actorId,
      audit: await buildAuditContext(request, "web", authResult),
      data: parsed.data,
    });

    return NextResponse.json(
      {
        success: true,
        item: result.item,
        duplicateNameWarning: result.duplicateNameWarning,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof ItemError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(request, "web", authResult), { entityType: 'item', entityLabel: null, reason: 'Blocked save in locked period (item)' });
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
