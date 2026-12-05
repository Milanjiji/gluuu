import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  notFound,
  optionalTrimmedString,
  requireAuthUser,
  round2,
  serializeItem,
  uuidSchema,
} from "@/lib/accounting/helpers";

const updateItemSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    description: optionalTrimmedString,
    type: z.enum(["product", "service"]).optional(),
    unit: z.string().trim().min(1).max(30).optional(),
    sale_price: z.number().finite().min(0).optional(),
    purchase_price: z.number().finite().min(0).nullable().optional(),
    gst_rate: z.number().finite().min(0).max(100).optional(),
    hsn_code: optionalTrimmedString,
    track_stock: z.boolean().optional(),
    stock_qty: z.number().finite().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field is required to update",
  });

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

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
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid item id");

  const body = await request.json().catch(() => null);
  const parsed = updateItemSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid item update");
  }

  const d = parsed.data;
  const sets: string[] = [];
  const params: unknown[] = [id, userId];

  const pushField = (col: string, val: unknown) => {
    params.push(val);
    sets.push(`${col} = $${params.length}`);
  };

  if (d.name !== undefined) pushField("name", d.name);
  if (d.description !== undefined) pushField("description", d.description);
  if (d.type !== undefined) pushField("type", d.type);
  if (d.unit !== undefined) pushField("unit", d.unit);
  if (d.sale_price !== undefined) pushField("sale_price", round2(d.sale_price));
  if (d.purchase_price !== undefined) {
    pushField(
      "purchase_price",
      d.purchase_price === null ? null : round2(d.purchase_price)
    );
  }
  if (d.gst_rate !== undefined) pushField("gst_rate", round2(d.gst_rate));
  if (d.hsn_code !== undefined) pushField("hsn_code", d.hsn_code);
  if (d.track_stock !== undefined) pushField("track_stock", d.track_stock);
  if (d.stock_qty !== undefined) pushField("stock_qty", round2(d.stock_qty));

  sets.push("updated_at = NOW()");

  const res = await query(
    `UPDATE accounting_items
     SET ${sets.join(", ")}
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING *`,
    params
  );

  if (!res.rows[0]) return notFound("Item");

  return NextResponse.json({
    success: true,
    item: serializeItem(res.rows[0]),
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid item id");

  const res = await query(
    `UPDATE accounting_items
     SET deleted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [id, userId]
  );

  if (!res.rows[0]) return notFound("Item");

  return NextResponse.json({ success: true });
}
