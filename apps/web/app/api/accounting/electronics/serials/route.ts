import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const addSerialsSchema = z.object({
  itemId: uuidSchema,
  serialNumbers: z.array(z.string().trim().min(1).max(80)).min(1).max(50),
  addStock: z.boolean().default(true),
  notes: z.string().trim().max(200).nullable().optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const itemId = url.searchParams.get("itemId")?.trim() || "";
  const status = url.searchParams.get("status")?.trim() || "";
  const q = url.searchParams.get("q")?.trim() || "";

  const conds = ["s.user_id = $1", "i.deleted_at IS NULL"];
  const params: unknown[] = [authResult.businessId];

  if (itemId && uuidSchema.safeParse(itemId).success) {
    params.push(itemId);
    conds.push(`s.item_id = $${params.length}`);
  }
  if (status && ["in_stock", "sold", "returned"].includes(status)) {
    params.push(status);
    conds.push(`s.status = $${params.length}`);
  }
  if (q) {
    params.push(`%${q}%`);
    const idx = params.length;
    conds.push(`(s.serial_number ILIKE $${idx} OR i.name ILIKE $${idx})`);
  }

  const res = await query(
    `SELECT s.*, i.name AS item_name, i.warranty_months, inv.invoice_number
     FROM accounting_item_serials s
     JOIN accounting_items i ON i.id = s.item_id
     LEFT JOIN accounting_invoices inv ON inv.id = s.invoice_id
     WHERE ${conds.join(" AND ")}
     ORDER BY CASE s.status WHEN 'in_stock' THEN 0 ELSE 1 END, s.created_at DESC
     LIMIT 200`,
    params
  );

  return NextResponse.json({ success: true, serials: res.rows });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = addSerialsSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid serials payload");
  }

  const d = parsed.data;
  const uniqueSerials = Array.from(new Set(d.serialNumbers.map((s) => s.trim()).filter(Boolean)));
  if (uniqueSerials.length === 0) return badRequest("Provide at least one IMEI / Serial #");

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  try {
    const result = await withTransaction(async (client) => {
      const itemRes = await client.query<{
        id: string;
        name: string;
        track_stock: boolean;
        purchase_price: string | number | null;
      }>(
        `SELECT id, name, track_stock, purchase_price
         FROM accounting_items
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [d.itemId, businessId]
      );
      const item = itemRes.rows[0];
      if (!item) return null;

      for (const sn of uniqueSerials) {
        await client.query(
          `INSERT INTO accounting_item_serials (user_id, item_id, serial_number, notes)
           VALUES ($1, $2, $3, $4)`,
          [businessId, d.itemId, sn, d.notes || null]
        );
      }

      if (d.addStock && item.track_stock) {
        await client.query(
          `UPDATE accounting_items SET stock_qty = stock_qty + $1, updated_at = now() WHERE id = $2`,
          [uniqueSerials.length, d.itemId]
        );
        const unitCostPaise = Math.round(Number(item.purchase_price ?? 0) * 100);
        await client.query(
          `INSERT INTO accounting_stock_movements
             (user_id, item_id, qty_change, source_type, movement_date, note, value_paise, unit_cost_paise)
           VALUES ($1, $2, $3, 'adjustment', CURRENT_DATE, $4, $5, $6)`,
          [
            businessId,
            d.itemId,
            uniqueSerials.length,
            `IMEI/Serial intake (${uniqueSerials.length} units)`,
            Math.round(unitCostPaise * uniqueSerials.length),
            unitCostPaise,
          ]
        );
      }

      await recordAudit(client, {
        userId: businessId,
        actor: auditCtx,
        action: "electronics.serial_add",
        entityType: "item_serial",
        entityId: d.itemId,
        entityLabel: item.name,
        summary: `Added ${uniqueSerials.length} IMEI/Serial(s) to ${item.name}`,
      });

      return { added: uniqueSerials.length };
    });

    if (!result) return notFound("Item");
    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("idx_item_serials_unique") || msg.includes("duplicate key")) {
      return NextResponse.json(
        { success: false, error: "One or more IMEI / Serial numbers already exist." },
        { status: 409 }
      );
    }
    throw err;
  }
}

export async function DELETE(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid serial id");

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const deleted = await withTransaction(async (client) => {
    const res = await client.query<{ id: string; serial_number: string; status: string }>(
      `DELETE FROM accounting_item_serials
       WHERE id = $1 AND user_id = $2 AND status = 'in_stock'
       RETURNING id, serial_number, status`,
      [id, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "electronics.serial_delete",
      entityType: "item_serial",
      entityId: id,
      entityLabel: res.rows[0].serial_number,
      summary: `Removed unused IMEI/Serial ${res.rows[0].serial_number}`,
    });
    return res.rows[0];
  });

  if (!deleted) return notFound("In-stock serial");
  return NextResponse.json({ success: true });
}
