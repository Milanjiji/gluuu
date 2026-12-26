import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createDispatchSchema = z.object({
  customerName: z.string().trim().min(1, "Customer name is required").max(120),
  siteAddress: z.string().trim().min(1, "Site address is required").max(300),
  vehicleInfo: z.string().trim().max(120).nullable().optional(),
  itemsSummary: z.string().trim().min(1, "Items summary is required").max(500),
  invoiceId: uuidSchema.nullable().optional(),
});

const patchDispatchSchema = z.object({
  id: uuidSchema,
  status: z.enum(["pending", "dispatched", "delivered"]),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT d.*, inv.invoice_number
     FROM accounting_hardware_dispatches d
     LEFT JOIN accounting_invoices inv ON inv.id = d.invoice_id
     WHERE d.user_id = $1
     ORDER BY CASE d.status WHEN 'pending' THEN 0 WHEN 'dispatched' THEN 1 ELSE 2 END, d.created_at DESC
     LIMIT 100`,
    [authResult.businessId]
  );

  return NextResponse.json({ success: true, dispatches: res.rows });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createDispatchSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid dispatch payload");
  }

  const d = parsed.data;
  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const dispatch = await withTransaction(async (client) => {
    const cntRes = await client.query<{ cnt: string | number }>(
      `SELECT COUNT(*)::int AS cnt FROM accounting_hardware_dispatches WHERE user_id = $1`,
      [businessId]
    );
    const challanNumber = `DC-${String(Number(cntRes.rows[0]?.cnt || 0) + 1).padStart(3, "0")}`;

    const ins = await client.query(
      `INSERT INTO accounting_hardware_dispatches
         (user_id, challan_number, invoice_id, customer_name, site_address, vehicle_info, items_summary)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        businessId,
        challanNumber,
        d.invoiceId ?? null,
        d.customerName,
        d.siteAddress,
        d.vehicleInfo || null,
        d.itemsSummary,
      ]
    );

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "hardware.dispatch_create",
      entityType: "hardware_dispatch",
      entityId: ins.rows[0].id,
      entityLabel: challanNumber,
      summary: `Created site dispatch ${challanNumber} for ${d.customerName}`,
    });

    return ins.rows[0];
  });

  return NextResponse.json({ success: true, dispatch }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchDispatchSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Invalid dispatch status payload");
  }

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const updated = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE accounting_hardware_dispatches
       SET status = $1, updated_at = now()
       WHERE id = $2 AND user_id = $3
       RETURNING *`,
      [parsed.data.status, parsed.data.id, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "hardware.dispatch_status",
      entityType: "hardware_dispatch",
      entityId: res.rows[0].id,
      entityLabel: res.rows[0].challan_number,
      summary: `Updated dispatch ${res.rows[0].challan_number} to ${parsed.data.status}`,
    });

    return res.rows[0];
  });

  if (!updated) return notFound("Dispatch challan");
  return NextResponse.json({ success: true, dispatch: updated });
}
