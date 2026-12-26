import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createOrderSchema = z.object({
  customerName: z.string().trim().min(1, "Customer name is required").max(120),
  customerPhone: z.string().trim().max(30).nullable().optional(),
  itemDescription: z.string().trim().min(1, "Item description is required").max(300),
  targetWeightGrams: z.number().min(0).max(100000).nullable().optional(),
  advancePaid: z.number().min(0).max(10000000).default(0),
  dueDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

const patchOrderSchema = z.object({
  id: uuidSchema,
  status: z.enum(["pending", "making", "ready", "delivered"]),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT * FROM accounting_jewellery_orders
     WHERE user_id = $1
     ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'making' THEN 1 WHEN 'ready' THEN 2 ELSE 3 END, created_at DESC
     LIMIT 100`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    orders: res.rows.map((r) => ({
      ...r,
      target_weight_grams: r.target_weight_grams !== null ? Number(r.target_weight_grams) : null,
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
    return badRequest(parsed.error.issues[0]?.message || "Invalid jewellery order payload");
  }

  const d = parsed.data;
  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const order = await withTransaction(async (client) => {
    const cntRes = await client.query<{ cnt: string | number }>(
      `SELECT COUNT(*)::int AS cnt FROM accounting_jewellery_orders WHERE user_id = $1`,
      [businessId]
    );
    const orderNumber = `JWL-${String(Number(cntRes.rows[0]?.cnt || 0) + 1).padStart(3, "0")}`;

    const ins = await client.query(
      `INSERT INTO accounting_jewellery_orders
         (user_id, order_number, customer_name, customer_phone, item_description, target_weight_grams, advance_paid, due_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date)
       RETURNING *`,
      [
        businessId,
        orderNumber,
        d.customerName,
        d.customerPhone || null,
        d.itemDescription,
        d.targetWeightGrams ?? null,
        d.advancePaid,
        d.dueDate || null,
      ]
    );

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "jewellery.order_create",
      entityType: "jewellery_order",
      entityId: ins.rows[0].id,
      entityLabel: orderNumber,
      summary: `Created custom jewellery order ${orderNumber} for ${d.customerName}`,
    });

    return {
      ...ins.rows[0],
      target_weight_grams: ins.rows[0].target_weight_grams !== null ? Number(ins.rows[0].target_weight_grams) : null,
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
  if (!parsed.success) {
    return badRequest("Invalid order status payload");
  }

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const updated = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE accounting_jewellery_orders
       SET status = $1, updated_at = now()
       WHERE id = $2 AND user_id = $3
       RETURNING *`,
      [parsed.data.status, parsed.data.id, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "jewellery.order_status",
      entityType: "jewellery_order",
      entityId: res.rows[0].id,
      entityLabel: res.rows[0].order_number,
      summary: `Updated jewellery order ${res.rows[0].order_number} to ${parsed.data.status}`,
    });

    return {
      ...res.rows[0],
      target_weight_grams: res.rows[0].target_weight_grams !== null ? Number(res.rows[0].target_weight_grams) : null,
      advance_paid: Number(res.rows[0].advance_paid),
    };
  });

  if (!updated) return notFound("Jewellery order");
  return NextResponse.json({ success: true, order: updated });
}
