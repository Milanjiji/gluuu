import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createTableSchema = z.object({
  tableName: z.string().trim().min(1).max(60),
  seats: z.number().int().min(1).max(50).default(4),
});

const patchTableSchema = z.object({
  id: uuidSchema,
  status: z.enum(["available", "occupied"]),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT * FROM accounting_restaurant_tables
     WHERE user_id = $1
     ORDER BY table_name ASC`,
    [authResult.businessId]
  );

  return NextResponse.json({ success: true, tables: res.rows });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createTableSchema.safeParse(body);
  if (!parsed.success) return badRequest("Invalid table payload");

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const table = await withTransaction(async (client) => {
    const ins = await client.query(
      `INSERT INTO accounting_restaurant_tables (user_id, table_name, seats)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [businessId, parsed.data.tableName, parsed.data.seats]
    );
    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "restaurant.table_create",
      entityType: "restaurant_table",
      entityId: ins.rows[0].id,
      entityLabel: parsed.data.tableName,
      summary: `Added table ${parsed.data.tableName} (${parsed.data.seats} seats)`,
    });
    return ins.rows[0];
  });

  return NextResponse.json({ success: true, table }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchTableSchema.safeParse(body);
  if (!parsed.success) return badRequest("Invalid table status payload");

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const updated = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE accounting_restaurant_tables SET status = $1 WHERE id = $2 AND user_id = $3 RETURNING *`,
      [parsed.data.status, parsed.data.id, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "restaurant.table_status",
      entityType: "restaurant_table",
      entityId: res.rows[0].id,
      entityLabel: res.rows[0].table_name,
      summary: `Marked ${res.rows[0].table_name} as ${parsed.data.status}`,
    });
    return res.rows[0];
  });

  if (!updated) return notFound("Table");
  return NextResponse.json({ success: true, table: updated });
}

export async function DELETE(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid table id");

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const deleted = await withTransaction(async (client) => {
    const res = await client.query(
      `DELETE FROM accounting_restaurant_tables WHERE id = $1 AND user_id = $2 RETURNING id, table_name`,
      [id, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "restaurant.table_delete",
      entityType: "restaurant_table",
      entityId: id,
      entityLabel: res.rows[0].table_name,
      summary: `Removed table ${res.rows[0].table_name}`,
    });
    return res.rows[0];
  });

  if (!deleted) return notFound("Table");
  return NextResponse.json({ success: true });
}
