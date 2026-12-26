import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createRecipeSchema = z.object({
  dishItemId: uuidSchema,
  ingredientItemId: uuidSchema,
  qtyPerUnit: z.number().positive("Quantity must be > 0").max(10000),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query<{
    id: string;
    dish_item_id: string;
    dish_name: string;
    ingredient_item_id: string;
    ingredient_name: string;
    ingredient_unit: string;
    qty_per_unit: string | number;
  }>(
    `SELECT r.id, r.dish_item_id, d.name AS dish_name,
            r.ingredient_item_id, ing.name AS ingredient_name, ing.unit AS ingredient_unit,
            r.qty_per_unit
     FROM accounting_catering_recipes r
     JOIN accounting_items d ON d.id = r.dish_item_id
     JOIN accounting_items ing ON ing.id = r.ingredient_item_id
     WHERE r.user_id = $1 AND d.deleted_at IS NULL AND ing.deleted_at IS NULL
     ORDER BY d.name ASC, ing.name ASC`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    recipes: res.rows.map((r) => ({ ...r, qty_per_unit: Number(r.qty_per_unit) })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createRecipeSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid recipe BOM payload");
  }

  const d = parsed.data;
  if (d.dishItemId === d.ingredientItemId) {
    return badRequest("Dish and ingredient must be different items");
  }

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const recipe = await withTransaction(async (client) => {
    const ins = await client.query(
      `INSERT INTO accounting_catering_recipes
         (user_id, dish_item_id, ingredient_item_id, qty_per_unit)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [businessId, d.dishItemId, d.ingredientItemId, d.qtyPerUnit]
    );

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "catering.recipe_create",
      entityType: "catering_recipe",
      entityId: ins.rows[0].id,
      summary: `Linked ingredient BOM (${d.qtyPerUnit}) to dish`,
    });

    return ins.rows[0];
  });

  return NextResponse.json({ success: true, recipe }, { status: 201 });
}

export async function DELETE(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid recipe id");

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const deleted = await withTransaction(async (client) => {
    const res = await client.query(
      `DELETE FROM accounting_catering_recipes WHERE id = $1 AND user_id = $2 RETURNING id`,
      [id, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "catering.recipe_delete",
      entityType: "catering_recipe",
      entityId: id,
      summary: `Removed ingredient from recipe BOM`,
    });
    return res.rows[0];
  });

  if (!deleted) return notFound("Recipe line");
  return NextResponse.json({ success: true });
}
