import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createOrderSchema = z.object({
  customerName: z.string().trim().min(1, "Customer name is required").max(120),
  customerPhone: z.string().trim().max(30).nullable().optional(),
  cakeDetails: z.string().trim().min(1, "Cake / sweet details required").max(300),
  weightKg: z.number().positive().max(100).nullable().optional(),
  cakeMessage: z.string().trim().max(200).nullable().optional(),
  pickupAt: z.string().trim().max(80).nullable().optional(),
  advancePaid: z.number().min(0).max(1000000).default(0),
});

const patchOrderSchema = z.object({
  id: uuidSchema,
  status: z.enum(["booked", "baking", "ready", "delivered"]),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT * FROM accounting_bakery_orders
     WHERE user_id = $1
     ORDER BY CASE status WHEN 'booked' THEN 0 WHEN 'baking' THEN 1 WHEN 'ready' THEN 2 ELSE 3 END, created_at DESC
     LIMIT 100`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    orders: res.rows.map((r) => ({
      ...r,
      weight_kg: r.weight_kg !== null ? Number(r.weight_kg) : null,
      advance_paid: Number(r.advance_paid),
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid cake order payload");
  }

  const d = parsed.data;
  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const order = await withTransaction(async (client) => {
    const cntRes = await client.query<{ cnt: string | number }>(
      `SELECT COUNT(*)::int AS cnt FROM accounting_bakery_orders WHERE user_id = $1`,
      [businessId]
    );
    const orderNumber = `CAK-${String(Number(cntRes.rows[0]?.cnt || 0) + 1).padStart(3, "0")}`;

    const ins = await client.query(
      `INSERT INTO accounting_bakery_orders
         (user_id, order_number, customer_name, customer_phone, cake_details, weight_kg, cake_message, pickup_at, advance_paid)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        businessId,
        orderNumber,
        d.customerName,
        d.customerPhone || null,
        d.cakeDetails,
        d.weightKg ?? null,
        d.cakeMessage || null,
        d.pickupAt || null,
        d.advancePaid,
      ]
    );

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "bakery.order_create",
      entityType: "bakery_order",
      entityId: ins.rows[0].id,
      entityLabel: orderNumber,
      summary: `Created cake pre-order ${orderNumber} for ${d.customerName}`,
    });

    return {
      ...ins.rows[0],
      weight_kg: ins.rows[0].weight_kg !== null ? Number(ins.rows[0].weight_kg) : null,
      advance_paid: Number(ins.rows[0].advance_paid),
    };
  });

  return NextResponse.json({ success: true, order }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchOrderSchema.safeParse(body);
  if (!parsed.success) return badRequest("Invalid order status");

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const updated = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE accounting_bakery_orders
       SET status = $1, updated_at = now()
       WHERE id = $2 AND user_id = $3
       RETURNING *`,
      [parsed.data.status, parsed.data.id, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "bakery.order_status",
      entityType: "bakery_order",
      entityId: res.rows[0].id,
      entityLabel: res.rows[0].order_number,
      summary: `Updated cake order ${res.rows[0].order_number} to ${parsed.data.status}`,
    });

    return {
      ...res.rows[0],
      weight_kg: res.rows[0].weight_kg !== null ? Number(res.rows[0].weight_kg) : null,
      advance_paid: Number(res.rows[0].advance_paid),
    };
  });

  if (!updated) return notFound("Cake order");
  return NextResponse.json({ success: true, order: updated });
}
