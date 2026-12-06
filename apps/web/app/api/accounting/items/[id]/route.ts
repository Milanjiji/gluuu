import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  notFound,
  optionalTrimmedString,
  requireAuthUser,
  serializeItem,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import { setOpeningStockMovement } from "@/lib/accounting/stock";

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
    gst_rate: z.union([z.number().finite().min(0).max(100), z.string().trim().min(1)]).optional(),
    hsn_code: optionalTrimmedString,
    track_stock: z.boolean().optional(),
    stock_qty: z.union([z.number().finite(), z.string().trim().min(1)]).optional(),
    is_active: z.boolean().optional(),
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

  const roleCheck = await requireRole(["owner", "accountant", "staff"]);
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

  try {
    if (d.name !== undefined) pushField("name", d.name);
    if (d.description !== undefined) pushField("description", d.description);
    if (d.type !== undefined) pushField("type", d.type);
    if (d.unit !== undefined) pushField("unit", d.unit);
    if (d.sale_price !== undefined) {
      pushField("sale_price", fromPaise(toPaise(d.sale_price)));
    }
    if (d.purchase_price !== undefined) {
      pushField(
        "purchase_price",
        d.purchase_price === null ? null : fromPaise(toPaise(d.purchase_price))
      );
    }
    if (d.gst_rate !== undefined) {
      const gstPaise = toPaise(d.gst_rate);
      if (gstPaise < 0 || gstPaise > 10000) {
        return badRequest("GST rate must be between 0 and 100");
      }
      pushField("gst_rate", fromPaise(gstPaise));
    }
    if (d.hsn_code !== undefined) pushField("hsn_code", d.hsn_code);
    if (d.track_stock !== undefined) pushField("track_stock", d.track_stock);
    if (d.is_active !== undefined) pushField("is_active", d.is_active);
  } catch (err: unknown) {
    return badRequest(err instanceof Error ? err.message : "Invalid numeric field");
  }

  sets.push("updated_at = NOW()");

  const updated = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE accounting_items
       SET ${sets.join(", ")}
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       RETURNING *`,
      params
    );
    const row = res.rows[0];
    if (!row) return null;

    if (d.stock_qty !== undefined && row.track_stock) {
      await setOpeningStockMovement(client, {
        userId,
        itemId: id,
        quantity: d.stock_qty,
      });
      const refreshed = await client.query(
        `SELECT * FROM accounting_items WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );
      return refreshed.rows[0];
    }
    return row;
  });

  if (!updated) return notFound("Item");

  return NextResponse.json({
    success: true,
    item: serializeItem(updated),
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

  const usedRes = await query<{ id: string }>(
    `SELECT ii.id
     FROM accounting_invoice_items ii
     INNER JOIN accounting_invoices inv ON inv.id = ii.invoice_id
     WHERE ii.item_id = $1
       AND ii.deleted_at IS NULL
       AND inv.user_id = $2
       AND inv.deleted_at IS NULL
     LIMIT 1`,
    [id, userId]
  );

  if (usedRes.rows.length > 0) {
    return NextResponse.json(
      {
        success: false,
        error: "This item is used on invoices. Deactivate it instead.",
      },
      { status: 409 }
    );
  }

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
