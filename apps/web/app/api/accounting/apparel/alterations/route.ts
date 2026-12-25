import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createAlterationSchema = z.object({
  customerName: z.string().trim().min(1, "Customer name is required").max(120),
  customerPhone: z.string().trim().max(30).nullable().optional(),
  itemName: z.string().trim().min(1, "Item name is required").max(200),
  instructions: z.string().trim().min(1, "Alteration instructions are required").max(400),
  dueDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  invoiceId: uuidSchema.nullable().optional(),
});

const patchAlterationSchema = z.object({
  id: uuidSchema,
  status: z.enum(["pending", "ready", "delivered"]),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const status = url.searchParams.get("status")?.trim() || "";
  const conditions = ["user_id = $1"];
  const params: unknown[] = [authResult.businessId];
  if (status && ["pending", "ready", "delivered"].includes(status)) {
    params.push(status);
    conditions.push(`status = $${params.length}`);
  }

  const res = await query(
    `SELECT * FROM accounting_apparel_alterations
     WHERE ${conditions.join(" AND ")}
     ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'ready' THEN 1 ELSE 2 END, created_at DESC
     LIMIT 100`,
    params
  );

  return NextResponse.json({ success: true, alterations: res.rows });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createAlterationSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid alteration payload");
  }

  const d = parsed.data;
  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const slip = await withTransaction(async (client) => {
    const countRes = await client.query<{ cnt: string | number }>(
      `SELECT COUNT(*)::int AS cnt FROM accounting_apparel_alterations WHERE user_id = $1`,
      [businessId]
    );
    const nextNum = Number(countRes.rows[0]?.cnt || 0) + 1;
    const slipNumber = `ALT-${String(nextNum).padStart(3, "0")}`;

    const ins = await client.query(
      `INSERT INTO accounting_apparel_alterations
         (user_id, slip_number, invoice_id, customer_name, customer_phone, item_name, instructions, due_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date)
       RETURNING *`,
      [
        businessId,
        slipNumber,
        d.invoiceId ?? null,
        d.customerName,
        d.customerPhone || null,
        d.itemName,
        d.instructions,
        d.dueDate || null,
      ]
    );

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "apparel.alteration_create",
      entityType: "apparel_alteration",
      entityId: ins.rows[0].id,
      entityLabel: slipNumber,
      summary: `Created alteration slip ${slipNumber} for ${d.customerName}`,
    });

    return ins.rows[0];
  });

  return NextResponse.json({ success: true, alteration: slip }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchAlterationSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid status update");
  }

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const updated = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE accounting_apparel_alterations
       SET status = $1, updated_at = now()
       WHERE id = $2 AND user_id = $3
       RETURNING *`,
      [parsed.data.status, parsed.data.id, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "apparel.alteration_status",
      entityType: "apparel_alteration",
      entityId: res.rows[0].id,
      entityLabel: res.rows[0].slip_number,
      summary: `Updated alteration ${res.rows[0].slip_number} to ${parsed.data.status}`,
    });

    return res.rows[0];
  });

  if (!updated) return notFound("Alteration slip");
  return NextResponse.json({ success: true, alteration: updated });
}
