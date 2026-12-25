import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createComboSchema = z.object({
  name: z.string().trim().min(1, "Combo name is required").max(160),
  salePrice: z.number().min(0),
  sku: z.string().trim().max(64).nullable().optional(),
  gstRate: z.number().min(0).max(100).default(5),
  components: z
    .array(
      z.object({
        itemId: uuidSchema,
        qty: z.number().positive().max(100).default(1),
      })
    )
    .min(2, "Select at least 2 items for a combo set"),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const combosRes = await query<{
    id: string;
    name: string;
    combo_item_id: string;
    sale_price: string | number;
    is_active: boolean;
    created_at: string;
    sku: string | null;
  }>(
    `SELECT c.*, i.sku
     FROM accounting_apparel_combos c
     JOIN accounting_items i ON i.id = c.combo_item_id
     WHERE c.user_id = $1 AND i.deleted_at IS NULL
     ORDER BY c.created_at DESC`,
    [authResult.businessId]
  );

  const comboIds = combosRes.rows.map((c) => c.id);
  const compMap = new Map<
    string,
    Array<{ itemId: string; name: string; sku: string | null; qty: number; stockQty: number }>
  >();

  if (comboIds.length > 0) {
    const compRes = await query<{
      combo_id: string;
      component_item_id: string;
      qty: string | number;
      name: string;
      sku: string | null;
      stock_qty: string | number;
    }>(
      `SELECT ci.combo_id, ci.component_item_id, ci.qty, i.name, i.sku, i.stock_qty
       FROM accounting_apparel_combo_items ci
       JOIN accounting_items i ON i.id = ci.component_item_id
       WHERE ci.combo_id = ANY($1::uuid[])`,
      [comboIds]
    );
    for (const r of compRes.rows) {
      const list = compMap.get(r.combo_id) ?? [];
      list.push({
        itemId: r.component_item_id,
        name: r.name,
        sku: r.sku,
        qty: Number(r.qty),
        stockQty: Number(r.stock_qty),
      });
      compMap.set(r.combo_id, list);
    }
  }

  return NextResponse.json({
    success: true,
    combos: combosRes.rows.map((c) => ({
      ...c,
      sale_price: Number(c.sale_price),
      components: compMap.get(c.id) ?? [],
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createComboSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid combo payload");
  }

  const d = parsed.data;
  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const created = await withTransaction(async (client) => {
    const itemIns = await client.query<{ id: string }>(
      `INSERT INTO accounting_items
         (user_id, name, type, unit, sale_price, gst_rate, sku, track_stock, stock_qty, apparel_style_code)
       VALUES ($1, $2, 'product', 'set', $3::numeric, $4::numeric, $5, false, 0, 'COMBO-SET')
       RETURNING id`,
      [businessId, d.name, d.salePrice, d.gstRate, d.sku || null]
    );
    const comboItemId = itemIns.rows[0].id;

    const comboIns = await client.query<{ id: string }>(
      `INSERT INTO accounting_apparel_combos (user_id, name, combo_item_id, sale_price)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [businessId, d.name, comboItemId, d.salePrice]
    );
    const comboId = comboIns.rows[0].id;

    for (const comp of d.components) {
      await client.query(
        `INSERT INTO accounting_apparel_combo_items (combo_id, component_item_id, qty)
         VALUES ($1, $2, $3)`,
        [comboId, comp.itemId, comp.qty]
      );
    }

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "apparel.combo_create",
      entityType: "apparel_combo",
      entityId: comboId,
      entityLabel: d.name,
      summary: `Created combo set "${d.name}" with ${d.components.length} items`,
    });

    return { id: comboId, combo_item_id: comboItemId };
  });

  return NextResponse.json({ success: true, combo: created }, { status: 201 });
}

export async function DELETE(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid combo id");

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const removed = await withTransaction(async (client) => {
    const res = await client.query<{ id: string; name: string; combo_item_id: string }>(
      `DELETE FROM accounting_apparel_combos WHERE id = $1 AND user_id = $2 RETURNING id, name, combo_item_id`,
      [id, businessId]
    );
    if (!res.rows[0]) return null;

    await client.query(
      `UPDATE accounting_items SET deleted_at = now(), is_active = false WHERE id = $1 AND user_id = $2`,
      [res.rows[0].combo_item_id, businessId]
    );

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "apparel.combo_delete",
      entityType: "apparel_combo",
      entityId: id,
      entityLabel: res.rows[0].name,
      summary: `Deleted combo set "${res.rows[0].name}"`,
    });
    return res.rows[0];
  });

  if (!removed) return notFound("Combo set");
  return NextResponse.json({ success: true });
}
