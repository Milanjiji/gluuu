import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createOrderSchema = z.object({
  bomId: uuidSchema,
  batchesCount: z.number().min(0.01).max(100000).default(1),
  plannedDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().trim().max(400).nullable().optional(),
});

const patchOrderSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    id: uuidSchema,
    allowShortStock: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("complete"),
    id: uuidSchema,
    actualQty: z.number().min(0.001).max(10000000),
    scrapQty: z.number().min(0).max(10000000).default(0),
    overheadCost: z.number().min(0).max(100000000).default(0),
    updateItemCost: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("cancel"),
    id: uuidSchema,
  }),
]);

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT o.*,
            b.bom_code,
            fi.name AS finished_item_name,
            fi.unit AS finished_item_unit
     FROM accounting_mfg_orders o
     JOIN accounting_mfg_boms b ON b.id = o.bom_id AND b.user_id = o.user_id
     JOIN accounting_items fi ON fi.id = o.finished_item_id AND fi.user_id = o.user_id
     WHERE o.user_id = $1
     ORDER BY CASE o.status WHEN 'in_progress' THEN 0 WHEN 'planned' THEN 1 WHEN 'completed' THEN 2 ELSE 3 END,
              o.planned_date DESC,
              o.created_at DESC
     LIMIT 150`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    orders: res.rows.map((o) => ({
      ...o,
      planned_date:
        o.planned_date instanceof Date ? o.planned_date.toISOString().slice(0, 10) : String(o.planned_date).slice(0, 10),
      batches_count: Number(o.batches_count),
      target_qty: Number(o.target_qty),
      actual_qty: o.actual_qty !== null ? Number(o.actual_qty) : null,
      scrap_qty: Number(o.scrap_qty),
      overhead_cost: Number(o.overhead_cost),
      raw_cost_total: Number(o.raw_cost_total),
      unit_cost: Number(o.unit_cost),
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid production order");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  try {
    const order = await withTransaction(async (client) => {
      const bomRes = await client.query<{
        id: string;
        bom_code: string;
        finished_item_id: string;
        output_qty: string;
        overhead_cost: string;
      }>(
        `SELECT id, bom_code, finished_item_id, output_qty, overhead_cost
         FROM accounting_mfg_boms
         WHERE id = $1 AND user_id = $2
         LIMIT 1`,
        [d.bomId, authResult.businessId]
      );
      if (bomRes.rows.length === 0) throw new Error("BOM_NOT_FOUND");
      const bom = bomRes.rows[0];

      const seqRes = await client.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM accounting_mfg_orders WHERE user_id = $1`,
        [authResult.businessId]
      );
      const batchNumber = `MFG-${String(Number(seqRes.rows[0]?.cnt || "0") + 1).padStart(3, "0")}`;
      const targetQty = Number((d.batchesCount * Number(bom.output_qty)).toFixed(3));
      const overheadCost = Number((d.batchesCount * Number(bom.overhead_cost)).toFixed(2));

      const ins = await client.query(
        `INSERT INTO accounting_mfg_orders
           (user_id, batch_number, bom_id, finished_item_id, batches_count, target_qty, overhead_cost, planned_date, status, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::date, CURRENT_DATE), 'planned', $9)
         RETURNING *`,
        [
          authResult.businessId,
          batchNumber,
          bom.id,
          bom.finished_item_id,
          d.batchesCount,
          targetQty,
          overheadCost,
          d.plannedDate ?? null,
          d.notes ?? null,
        ]
      );

      await recordAudit(client, {
        userId: authResult.businessId,
        actor: auditCtx,
        action: "mfg.order_create",
        entityType: "mfg_order",
        entityId: ins.rows[0].id,
        summary: `Planned production batch ${batchNumber} (${bom.bom_code}, target ${targetQty})`,
      });

      return ins.rows[0];
    });

    return NextResponse.json({ success: true, order }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "BOM_NOT_FOUND") {
      return notFound("BOM not found");
    }
    throw err;
  }
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchOrderSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid production action");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  try {
    const updated = await withTransaction(async (client) => {
      const ordRes = await client.query<{
        id: string;
        batch_number: string;
        bom_id: string;
        finished_item_id: string;
        batches_count: string;
        raw_cost_total: string;
        status: string;
      }>(
        `SELECT id, batch_number, bom_id, finished_item_id, batches_count, raw_cost_total, status
         FROM accounting_mfg_orders
         WHERE id = $1 AND user_id = $2
         LIMIT 1`,
        [d.id, authResult.businessId]
      );
      if (ordRes.rows.length === 0) throw new Error("ORDER_NOT_FOUND");
      const ord = ordRes.rows[0];

      if (d.action === "cancel") {
        if (ord.status !== "planned") throw new Error("Only planned batches can be cancelled");
        const r = await client.query(
          `UPDATE accounting_mfg_orders SET status = 'cancelled', updated_at = NOW() WHERE id = $1 AND user_id = $2 RETURNING *`,
          [ord.id, authResult.businessId]
        );
        return r.rows[0];
      }

      if (d.action === "start") {
        if (ord.status !== "planned") throw new Error("Only planned batches can be started");

        const bomItemsRes = await client.query<{
          raw_item_id: string;
          qty_required: string;
          wastage_pct: string;
          item_name: string;
          stock_quantity: string;
          purchase_price: string;
        }>(
          `SELECT bi.raw_item_id, bi.qty_required, bi.wastage_pct,
                  ri.name AS item_name, ri.stock_quantity, ri.purchase_price
           FROM accounting_mfg_bom_items bi
           JOIN accounting_items ri ON ri.id = bi.raw_item_id
           WHERE bi.bom_id = $1 AND bi.user_id = $2`,
          [ord.bom_id, authResult.businessId]
        );

        const batches = Number(ord.batches_count);
        let rawCostTotal = 0;

        for (const item of bomItemsRes.rows) {
          const consumeQty = Number(
            (Number(item.qty_required) * (1 + Number(item.wastage_pct) / 100) * batches).toFixed(4)
          );
          const inStock = Number(item.stock_quantity);
          if (!d.allowShortStock && inStock < consumeQty) {
            throw new Error(
              `Insufficient stock for ${item.item_name}: need ${consumeQty}, in stock ${inStock}`
            );
          }

          rawCostTotal += consumeQty * Number(item.purchase_price);

          await client.query(
            `UPDATE accounting_items
             SET stock_quantity = stock_quantity - $1, updated_at = NOW()
             WHERE id = $2 AND user_id = $3`,
            [consumeQty, item.raw_item_id, authResult.businessId]
          );

          await client.query(
            `INSERT INTO accounting_stock_movements
               (user_id, item_id, quantity_delta, source_type, note)
             VALUES ($1, $2, $3, 'adjustment', $4)`,
            [
              authResult.businessId,
              item.raw_item_id,
              -consumeQty,
              `Mfg Consume: ${ord.batch_number}`,
            ]
          );
        }

        const r = await client.query(
          `UPDATE accounting_mfg_orders
           SET status = 'in_progress',
               started_at = NOW(),
               raw_cost_total = $1,
               updated_at = NOW()
           WHERE id = $2 AND user_id = $3
           RETURNING *`,
          [Number(rawCostTotal.toFixed(2)), ord.id, authResult.businessId]
        );

        await recordAudit(client, {
          userId: authResult.businessId,
          actor: auditCtx,
          action: "mfg.order_start",
          entityType: "mfg_order",
          entityId: ord.id,
          summary: `Started production batch ${ord.batch_number} & consumed raw materials`,
        });

        return r.rows[0];
      }

      // action === "complete"
      if (ord.status !== "in_progress") {
        throw new Error("Only in-progress batches can be completed");
      }

      const rawCostTotal = Number(ord.raw_cost_total);
      const totalBatchCost = rawCostTotal + d.overheadCost;
      const unitCost = Number((totalBatchCost / d.actualQty).toFixed(2));

      await client.query(
        `UPDATE accounting_items
         SET stock_quantity = stock_quantity + $1,
             purchase_price = CASE WHEN $2 THEN $3 ELSE purchase_price END,
             updated_at = NOW()
         WHERE id = $4 AND user_id = $5`,
        [d.actualQty, d.updateItemCost, unitCost, ord.finished_item_id, authResult.businessId]
      );

      await client.query(
        `INSERT INTO accounting_stock_movements
           (user_id, item_id, quantity_delta, source_type, note)
         VALUES ($1, $2, $3, 'adjustment', $4)`,
        [authResult.businessId, ord.finished_item_id, d.actualQty, `Mfg Output: ${ord.batch_number}`]
      );

      const r = await client.query(
        `UPDATE accounting_mfg_orders
         SET status = 'completed',
             actual_qty = $1,
             scrap_qty = $2,
             overhead_cost = $3,
             unit_cost = $4,
             completed_at = NOW(),
             updated_at = NOW()
         WHERE id = $5 AND user_id = $6
         RETURNING *`,
        [d.actualQty, d.scrapQty, d.overheadCost, unitCost, ord.id, authResult.businessId]
      );

      await recordAudit(client, {
        userId: authResult.businessId,
        actor: auditCtx,
        action: "mfg.order_complete",
        entityType: "mfg_order",
        entityId: ord.id,
        summary: `Completed batch ${ord.batch_number}: produced ${d.actualQty} units @ ₹${unitCost}/unit`,
      });

      return r.rows[0];
    });

    return NextResponse.json({ success: true, order: updated });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "ORDER_NOT_FOUND") return notFound("Production order not found");
      return badRequest(err.message);
    }
    throw err;
  }
}
