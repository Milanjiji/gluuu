import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser,
  serializeItem,
} from "@/lib/accounting/helpers";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import { PeriodLockedError, LedgerValidationError } from "@/lib/accounting/ledger";
import { syncOpeningStock, ValuationLockError } from "@/lib/accounting/valuation";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";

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
  gst_rate: z.union([z.number().finite().min(0).max(100), z.string().trim().min(1)]).optional().default(18),
  hsn_code: optionalTrimmedString,
  track_stock: z.boolean().optional().default(false),
  stock_qty: z.union([z.number().finite(), z.string().trim().min(1)]).optional().default(0),
  opening_unit_cost: z.union([z.number().finite().min(0), z.string().trim().min(1)]).optional().default(0),
  is_active: z.boolean().optional().default(true),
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

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(name ILIKE $${idx} OR COALESCE(description, '') ILIKE $${idx} OR COALESCE(hsn_code, '') ILIKE $${idx})`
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

  const d = parsed.data;
  let salePriceStr = "0.00";
  let purchasePriceStr: string | null = null;
  let openingUnitCostPaise = 0;
  let openingUnitCostStr = "0.00";
  let gstRateStr = "18.00";
  try {
    salePriceStr = fromPaise(toPaise(d.sale_price));
    if (d.purchase_price !== undefined && d.purchase_price !== null) {
      purchasePriceStr = fromPaise(toPaise(d.purchase_price));
    }
    openingUnitCostPaise = toPaise(d.opening_unit_cost ?? 0);
    if (openingUnitCostPaise < 0) {
      return badRequest("Opening cost per unit cannot be negative");
    }
    openingUnitCostStr = fromPaise(openingUnitCostPaise);
    const gstPaise = toPaise(d.gst_rate);
    if (gstPaise < 0 || gstPaise > 10000) {
      return badRequest("GST rate must be between 0 and 100");
    }
    gstRateStr = fromPaise(gstPaise);
  } catch (err: unknown) {
    return badRequest(err instanceof Error ? err.message : "Invalid numeric field");
  }

  try {
    const item = await withTransaction(async (client) => {
      const res = await client.query(
        `INSERT INTO accounting_items (
           user_id, name, description, type, unit, sale_price,
           purchase_price, opening_unit_cost, gst_rate, hsn_code, track_stock, stock_qty, is_active
         )
         VALUES ($1, $2, $3, $4, $5, $6::numeric, $7::numeric, $8::numeric, $9::numeric, $10, $11, 0, $12)
         RETURNING *`,
        [
          userId,
          d.name,
          d.description ?? null,
          d.type,
          d.unit,
          salePriceStr,
          purchasePriceStr,
          openingUnitCostStr,
          gstRateStr,
          d.hsn_code ?? null,
          d.track_stock,
          d.is_active,
        ]
      );
      const created = res.rows[0];
      let finalRow = created;
      if (d.track_stock && d.stock_qty !== undefined && Number(d.stock_qty) !== 0) {
        await syncOpeningStock(client, {
          userId,
          itemId: String(created.id),
          itemName: d.name,
          quantity: d.stock_qty,
          openingUnitCostPaise,
          createdBy: actorId,
        });
        const updatedRes = await client.query(
          `SELECT * FROM accounting_items WHERE id = $1 AND user_id = $2`,
          [created.id, userId]
        );
        finalRow = updatedRes.rows[0];
      }
      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "item.create", entityType: "item", entityId: created.id, entityLabel: d.name, after: { ...finalRow }, summary: `Item ${d.name} created` });
      return finalRow;
    });

    return NextResponse.json(
      { success: true, item: serializeItem(item) },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'item', entityLabel: null, reason: 'Blocked save in locked period (item)' });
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
