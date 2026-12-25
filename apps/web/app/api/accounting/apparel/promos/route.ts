import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createPromoSchema = z.object({
  name: z.string().trim().min(1, "Promo name is required").max(120),
  promoType: z.enum(["percent_off", "buy_x_get_y"]),
  seasonFilter: z.string().trim().max(80).nullable().optional(),
  brandFilter: z.string().trim().max(80).nullable().optional(),
  discountPercent: z.number().min(0).max(100).default(0),
  buyQty: z.number().int().min(1).max(20).default(2),
  getQty: z.number().int().min(1).max(10).default(1),
});

const patchPromoSchema = z.object({
  id: uuidSchema,
  isActive: z.boolean(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const activeOnly = url.searchParams.get("active") === "true";
  const res = await query(
    `SELECT * FROM accounting_apparel_promos
     WHERE user_id = $1 ${activeOnly ? "AND is_active = true" : ""}
     ORDER BY is_active DESC, created_at DESC`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    promos: res.rows.map((r) => ({
      ...r,
      discount_percent: Number(r.discount_percent),
      buy_qty: Number(r.buy_qty),
      get_qty: Number(r.get_qty),
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createPromoSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid promo payload");
  }

  const d = parsed.data;
  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const promo = await withTransaction(async (client) => {
    const ins = await client.query(
      `INSERT INTO accounting_apparel_promos
         (user_id, name, promo_type, season_filter, brand_filter, discount_percent, buy_qty, get_qty)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        businessId,
        d.name,
        d.promoType,
        d.seasonFilter || null,
        d.brandFilter || null,
        d.discountPercent,
        d.buyQty,
        d.getQty,
      ]
    );

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "apparel.promo_create",
      entityType: "apparel_promo",
      entityId: ins.rows[0].id,
      entityLabel: d.name,
      summary: `Created apparel promo "${d.name}"`,
    });

    return ins.rows[0];
  });

  return NextResponse.json({ success: true, promo }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchPromoSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Invalid promo update");
  }

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const updated = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE accounting_apparel_promos
       SET is_active = $1
       WHERE id = $2 AND user_id = $3
       RETURNING *`,
      [parsed.data.isActive, parsed.data.id, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "apparel.promo_toggle",
      entityType: "apparel_promo",
      entityId: res.rows[0].id,
      entityLabel: res.rows[0].name,
      summary: `${parsed.data.isActive ? "Activated" : "Paused"} apparel promo "${res.rows[0].name}"`,
    });
    return res.rows[0];
  });

  if (!updated) return notFound("Promo");
  return NextResponse.json({ success: true, promo: updated });
}

export async function DELETE(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid promo id");

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const deleted = await withTransaction(async (client) => {
    const res = await client.query(
      `DELETE FROM accounting_apparel_promos WHERE id = $1 AND user_id = $2 RETURNING id, name`,
      [id, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "apparel.promo_delete",
      entityType: "apparel_promo",
      entityId: id,
      entityLabel: res.rows[0].name,
      summary: `Deleted apparel promo "${res.rows[0].name}"`,
    });
    return res.rows[0];
  });

  if (!deleted) return notFound("Promo");
  return NextResponse.json({ success: true });
}
