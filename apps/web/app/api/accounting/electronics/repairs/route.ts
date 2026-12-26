import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createRepairSchema = z.object({
  customerName: z.string().trim().min(1, "Customer name is required").max(120),
  customerPhone: z.string().trim().max(30).nullable().optional(),
  deviceName: z.string().trim().min(1, "Device name is required").max(160),
  serialOrImei: z.string().trim().max(80).nullable().optional(),
  issueDescription: z.string().trim().min(1, "Issue description is required").max(400),
  estimatedCost: z.number().min(0).max(10000000).default(0),
});

const patchRepairSchema = z.object({
  id: uuidSchema,
  status: z.enum(["received", "diagnosing", "ready", "delivered"]),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT * FROM accounting_electronics_repairs
     WHERE user_id = $1
     ORDER BY CASE status WHEN 'received' THEN 0 WHEN 'diagnosing' THEN 1 WHEN 'ready' THEN 2 ELSE 3 END, created_at DESC
     LIMIT 100`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    repairs: res.rows.map((r) => ({ ...r, estimated_cost: Number(r.estimated_cost) })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createRepairSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid repair job payload");
  }

  const d = parsed.data;
  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const repair = await withTransaction(async (client) => {
    const cntRes = await client.query<{ cnt: string | number }>(
      `SELECT COUNT(*)::int AS cnt FROM accounting_electronics_repairs WHERE user_id = $1`,
      [businessId]
    );
    const jobNumber = `REP-${String(Number(cntRes.rows[0]?.cnt || 0) + 1).padStart(3, "0")}`;

    const ins = await client.query(
      `INSERT INTO accounting_electronics_repairs
         (user_id, job_number, customer_name, customer_phone, device_name, serial_or_imei, issue_description, estimated_cost)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        businessId,
        jobNumber,
        d.customerName,
        d.customerPhone || null,
        d.deviceName,
        d.serialOrImei || null,
        d.issueDescription,
        d.estimatedCost,
      ]
    );

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "electronics.repair_create",
      entityType: "electronics_repair",
      entityId: ins.rows[0].id,
      entityLabel: jobNumber,
      summary: `Created repair job ${jobNumber} (${d.deviceName})`,
    });

    return { ...ins.rows[0], estimated_cost: Number(ins.rows[0].estimated_cost) };
  });

  return NextResponse.json({ success: true, repair }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchRepairSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Invalid repair status payload");
  }

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const updated = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE accounting_electronics_repairs
       SET status = $1, updated_at = now()
       WHERE id = $2 AND user_id = $3
       RETURNING *`,
      [parsed.data.status, parsed.data.id, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "electronics.repair_status",
      entityType: "electronics_repair",
      entityId: res.rows[0].id,
      entityLabel: res.rows[0].job_number,
      summary: `Updated repair job ${res.rows[0].job_number} to ${parsed.data.status}`,
    });
    return { ...res.rows[0], estimated_cost: Number(res.rows[0].estimated_cost) };
  });

  if (!updated) return notFound("Repair job");
  return NextResponse.json({ success: true, repair: updated });
}
