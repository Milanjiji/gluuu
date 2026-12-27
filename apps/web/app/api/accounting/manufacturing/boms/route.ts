import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createBomSchema = z.object({
  finishedItemId: uuidSchema,
  outputQty: z.number().min(0.001).max(1000000).default(1),
  overheadCost: z.number().min(0).max(10000000).default(0),
  notes: z.string().trim().max(400).nullable().optional(),
  items: z
    .array(
      z.object({
        rawItemId: uuidSchema,
        qtyRequired: z.number().min(0.0001).max(1000000),
        wastagePct: z.number().min(0).max(99).default(0),
      })
    )
    .min(1, "Add at least one raw material"),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const [bomsRes, linesRes] = await Promise.all([
    query(
      `SELECT b.*,
              fi.name AS finished_item_name,
              fi.unit AS finished_item_unit,
              fi.stock_quantity AS finished_stock_qty,
              fi.purchase_price AS finished_purchase_price
       FROM accounting_mfg_boms b
       JOIN accounting_items fi ON fi.id = b.finished_item_id AND fi.user_id = b.user_id
       WHERE b.user_id = $1
       ORDER BY b.created_at DESC`,
      [authResult.businessId]
    ),
    query(
      `SELECT bi.*,
              ri.name AS raw_item_name,
              ri.unit AS raw_item_unit,
              ri.stock_quantity AS raw_stock_qty,
              ri.purchase_price AS raw_purchase_price
       FROM accounting_mfg_bom_items bi
       JOIN accounting_items ri ON ri.id = bi.raw_item_id AND ri.user_id = bi.user_id
       WHERE bi.user_id = $1
       ORDER BY bi.created_at ASC`,
      [authResult.businessId]
    ),
  ]);

  const linesByBom = new Map<string, Array<Record<string, unknown>>>();
  for (const l of linesRes.rows) {
    const arr = linesByBom.get(l.bom_id) ?? [];
    arr.push({
      ...l,
      qty_required: Number(l.qty_required),
      wastage_pct: Number(l.wastage_pct),
      raw_stock_qty: Number(l.raw_stock_qty),
      raw_purchase_price: Number(l.raw_purchase_price),
    });
    linesByBom.set(l.bom_id, arr);
  }

  const boms = bomsRes.rows.map((b) => {
    const items = linesByBom.get(b.id) ?? [];
    const outputQty = Number(b.output_qty);
    const overheadCost = Number(b.overhead_cost);
    const rawCost = items.reduce((sum, it) => {
      const qty = Number(it.qty_required);
      const waste = Number(it.wastage_pct);
      const price = Number(it.raw_purchase_price);
      return sum + qty * (1 + waste / 100) * price;
    }, 0);
    const estimatedUnitCost = outputQty > 0 ? Number(((rawCost + overheadCost) / outputQty).toFixed(2)) : 0;

    return {
      ...b,
      output_qty: outputQty,
      overhead_cost: overheadCost,
      finished_stock_qty: Number(b.finished_stock_qty),
      finished_purchase_price: Number(b.finished_purchase_price),
      estimated_raw_cost: Number(rawCost.toFixed(2)),
      estimated_unit_cost: estimatedUnitCost,
      items,
    };
  });

  return NextResponse.json({ success: true, boms });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createBomSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid BOM payload");
  }

  const d = parsed.data;
  if (d.items.some((i) => i.rawItemId === d.finishedItemId)) {
    return badRequest("Finished good cannot be its own raw material");
  }

  const bom = await withTransaction(async (client) => {
    const seqRes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM accounting_mfg_boms WHERE user_id = $1`,
      [authResult.businessId]
    );
    const bomCode = `BOM-${String(Number(seqRes.rows[0]?.cnt || "0") + 1).padStart(3, "0")}`;

    const ins = await client.query(
      `INSERT INTO accounting_mfg_boms
         (user_id, bom_code, finished_item_id, output_qty, overhead_cost, notes)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [authResult.businessId, bomCode, d.finishedItemId, d.outputQty, d.overheadCost, d.notes ?? null]
    );
    const created = ins.rows[0];

    for (const line of d.items) {
      await client.query(
        `INSERT INTO accounting_mfg_bom_items
           (user_id, bom_id, raw_item_id, qty_required, wastage_pct)
         VALUES ($1, $2, $3, $4, $5)`,
        [authResult.businessId, created.id, line.rawItemId, line.qtyRequired, line.wastagePct]
      );
    }

    return created;
  });

  return NextResponse.json({ success: true, bom }, { status: 201 });
}

export async function DELETE(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { searchParams } = new URL(request.url);
  const parsed = uuidSchema.safeParse(searchParams.get("id"));
  if (!parsed.success) return badRequest("Valid BOM id is required");

  try {
    const del = await query(
      `DELETE FROM accounting_mfg_boms WHERE id = $1 AND user_id = $2 RETURNING id`,
      [parsed.data, authResult.businessId]
    );
    if (del.rows.length === 0) return notFound("BOM not found");
    return NextResponse.json({ success: true });
  } catch {
    return badRequest("Cannot delete BOM that has production orders");
  }
}
