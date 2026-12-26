import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createKotSchema = z.object({
  tableName: z.string().trim().max(60).nullable().optional(),
  orderType: z.enum(["dine_in", "takeaway", "delivery"]).default("dine_in"),
  itemsSummary: z.string().trim().min(1, "Items summary is required").max(500),
  notes: z.string().trim().max(300).nullable().optional(),
});

const patchKotSchema = z.object({
  id: uuidSchema,
  status: z.enum(["queued", "preparing", "ready", "served"]),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT * FROM accounting_restaurant_kots
     WHERE user_id = $1
     ORDER BY CASE status WHEN 'queued' THEN 0 WHEN 'preparing' THEN 1 WHEN 'ready' THEN 2 ELSE 3 END, created_at DESC
     LIMIT 100`,
    [authResult.businessId]
  );

  return NextResponse.json({ success: true, kots: res.rows });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createKotSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid KOT payload");
  }

  const d = parsed.data;
  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const kot = await withTransaction(async (client) => {
    const cntRes = await client.query<{ cnt: string | number }>(
      `SELECT COUNT(*)::int AS cnt FROM accounting_restaurant_kots WHERE user_id = $1`,
      [businessId]
    );
    const kotNumber = `KOT-${String(Number(cntRes.rows[0]?.cnt || 0) + 1).padStart(3, "0")}`;

    const ins = await client.query(
      `INSERT INTO accounting_restaurant_kots
         (user_id, kot_number, table_name, order_type, items_summary, notes)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        businessId,
        kotNumber,
        d.tableName || null,
        d.orderType,
        d.itemsSummary,
        d.notes || null,
      ]
    );

    if (d.tableName && d.orderType === "dine_in") {
      await client.query(
        `UPDATE accounting_restaurant_tables
         SET status = 'occupied'
         WHERE user_id = $1 AND lower(table_name) = lower($2)`,
        [businessId, d.tableName]
      );
    }

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "restaurant.kot_create",
      entityType: "restaurant_kot",
      entityId: ins.rows[0].id,
      entityLabel: kotNumber,
      summary: `Sent ${kotNumber} (${d.orderType}${d.tableName ? ` · ${d.tableName}` : ""})`,
    });

    return ins.rows[0];
  });

  return NextResponse.json({ success: true, kot }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchKotSchema.safeParse(body);
  if (!parsed.success) return badRequest("Invalid KOT status payload");

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const updated = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE accounting_restaurant_kots
       SET status = $1, updated_at = now()
       WHERE id = $2 AND user_id = $3
       RETURNING *`,
      [parsed.data.status, parsed.data.id, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "restaurant.kot_status",
      entityType: "restaurant_kot",
      entityId: res.rows[0].id,
      entityLabel: res.rows[0].kot_number,
      summary: `Updated ${res.rows[0].kot_number} to ${parsed.data.status}`,
    });
    return res.rows[0];
  });

  if (!updated) return notFound("KOT");
  return NextResponse.json({ success: true, kot: updated });
}
