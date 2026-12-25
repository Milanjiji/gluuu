import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const exchangeSchema = z.object({
  returnedItemId: uuidSchema,
  replacementItemId: uuidSchema,
  qty: z.number().positive().max(1000).default(1),
  originalInvoiceId: uuidSchema.nullable().optional(),
  note: z.string().trim().max(300).nullable().optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT e.*,
            r.name AS returned_item_name,
            r.sku AS returned_item_sku,
            rep.name AS replacement_item_name,
            rep.sku AS replacement_item_sku,
            inv.invoice_number AS original_invoice_number
     FROM accounting_apparel_exchanges e
     JOIN accounting_items r ON r.id = e.returned_item_id
     JOIN accounting_items rep ON rep.id = e.replacement_item_id
     LEFT JOIN accounting_invoices inv ON inv.id = e.original_invoice_id
     WHERE e.user_id = $1
     ORDER BY e.created_at DESC
     LIMIT 50`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    exchanges: res.rows.map((row) => ({
      ...row,
      qty: Number(row.qty),
      price_difference: Number(row.price_difference),
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = exchangeSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid exchange payload");
  }

  const d = parsed.data;
  if (d.returnedItemId === d.replacementItemId) {
    return badRequest("Returned item and replacement item must be different");
  }

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const result = await withTransaction(async (client) => {
    const itemsRes = await client.query<{
      id: string;
      name: string;
      sale_price: string | number;
      average_cost: string | number | null;
      purchase_price: string | number | null;
      track_stock: boolean;
    }>(
      `SELECT id, name, sale_price, average_cost, purchase_price, track_stock
       FROM accounting_items
       WHERE user_id = $1 AND id = ANY($2::uuid[]) AND deleted_at IS NULL`,
      [businessId, [d.returnedItemId, d.replacementItemId]]
    );

    const returned = itemsRes.rows.find((i) => i.id === d.returnedItemId);
    const replacement = itemsRes.rows.find((i) => i.id === d.replacementItemId);
    if (!returned || !replacement) return null;

    const priceDifference = Number(
      ((Number(replacement.sale_price) - Number(returned.sale_price)) * d.qty).toFixed(2)
    );

    if (returned.track_stock) {
      await client.query(
        `UPDATE accounting_items SET stock_qty = stock_qty + $1, updated_at = now() WHERE id = $2`,
        [d.qty, returned.id]
      );
      const unitCostPaise = Math.round(
        Number(returned.average_cost ?? returned.purchase_price ?? 0) * 100
      );
      await client.query(
        `INSERT INTO accounting_stock_movements
           (user_id, item_id, qty_change, source_type, movement_date, note, value_paise, unit_cost_paise)
         VALUES ($1, $2, $3, 'adjustment', CURRENT_DATE, $4, $5, $6)`,
        [
          businessId,
          returned.id,
          d.qty,
          `Size exchange return${d.note ? `: ${d.note}` : ""}`,
          Math.round(unitCostPaise * d.qty),
          unitCostPaise,
        ]
      );
    }

    if (replacement.track_stock) {
      await client.query(
        `UPDATE accounting_items SET stock_qty = stock_qty - $1, updated_at = now() WHERE id = $2`,
        [d.qty, replacement.id]
      );
      const unitCostPaise = Math.round(
        Number(replacement.average_cost ?? replacement.purchase_price ?? 0) * 100
      );
      await client.query(
        `INSERT INTO accounting_stock_movements
           (user_id, item_id, qty_change, source_type, movement_date, note, value_paise, unit_cost_paise)
         VALUES ($1, $2, $3, 'adjustment', CURRENT_DATE, $4, $5, $6)`,
        [
          businessId,
          replacement.id,
          -d.qty,
          `Size exchange replacement${d.note ? `: ${d.note}` : ""}`,
          -Math.round(unitCostPaise * d.qty),
          unitCostPaise,
        ]
      );
    }

    const ins = await client.query(
      `INSERT INTO accounting_apparel_exchanges
         (user_id, original_invoice_id, returned_item_id, replacement_item_id, qty, price_difference, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        businessId,
        d.originalInvoiceId ?? null,
        d.returnedItemId,
        d.replacementItemId,
        d.qty,
        priceDifference,
        d.note ?? null,
      ]
    );

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "apparel.exchange_create",
      entityType: "apparel_exchange",
      entityId: ins.rows[0].id,
      summary: `Exchanged ${d.qty} x ${returned.name} -> ${replacement.name}`,
    });

    return {
      ...ins.rows[0],
      qty: Number(ins.rows[0].qty),
      price_difference: Number(ins.rows[0].price_difference),
      returned_item_name: returned.name,
      replacement_item_name: replacement.name,
    };
  });

  if (!result) return notFound("Item");
  return NextResponse.json({ success: true, exchange: result }, { status: 201 });
}
