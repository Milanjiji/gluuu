import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createRouteSchema = z.object({
  routeName: z.string().trim().min(1, "Route / beat name is required").max(120),
  driverOrRep: z.string().trim().max(80).nullable().optional(),
  dealerName: z.string().trim().min(1, "Dealer name is required").max(120),
  itemsSummary: z.string().trim().min(1, "Items summary is required").max(500),
});

const patchRouteSchema = z.object({
  id: uuidSchema,
  status: z.enum(["pending", "dispatched", "delivered"]),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const [routesRes, dealersRes] = await Promise.all([
    query(
      `SELECT * FROM accounting_wholesale_routes
       WHERE user_id = $1
       ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'dispatched' THEN 1 ELSE 2 END, created_at DESC
       LIMIT 100`,
      [authResult.businessId]
    ),
    query<{
      id: string;
      name: string;
      phone: string | null;
      unpaid_amount: string | number;
      unpaid_bills: string | number;
      oldest_due_date: string | null;
    }>(
      `SELECT c.id,
              c.name,
              c.phone,
              COALESCE(SUM(GREATEST(0, i.total - i.amount_paid - i.credits_applied)), 0)::numeric AS unpaid_amount,
              COUNT(i.id)::int AS unpaid_bills,
              MIN(i.due_date)::text AS oldest_due_date
       FROM accounting_contacts c
       JOIN accounting_invoices i
         ON i.contact_id = c.id
        AND i.user_id = c.user_id
        AND i.deleted_at IS NULL
        AND i.status IN ('sent', 'partially_paid')
        AND (i.total - i.amount_paid - i.credits_applied) > 0
       WHERE c.user_id = $1
         AND c.deleted_at IS NULL
         AND c.is_walk_in = false
       GROUP BY c.id, c.name, c.phone
       ORDER BY unpaid_amount DESC
       LIMIT 100`,
      [authResult.businessId]
    ),
  ]);

  return NextResponse.json({
    success: true,
    dispatches: routesRes.rows,
    dealerBalances: dealersRes.rows.map((d) => ({
      id: d.id,
      name: d.name,
      phone: d.phone,
      unpaidAmount: Number(d.unpaid_amount),
      unpaidBills: Number(d.unpaid_bills),
      oldestDueDate: d.oldest_due_date,
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createRouteSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid route dispatch payload");
  }

  const d = parsed.data;
  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const dispatch = await withTransaction(async (client) => {
    const cntRes = await client.query<{ cnt: string | number }>(
      `SELECT COUNT(*)::int AS cnt FROM accounting_wholesale_routes WHERE user_id = $1`,
      [businessId]
    );
    const dispatchNumber = `RT-${String(Number(cntRes.rows[0]?.cnt || 0) + 1).padStart(3, "0")}`;

    const ins = await client.query(
      `INSERT INTO accounting_wholesale_routes
         (user_id, dispatch_number, route_name, driver_or_rep, dealer_name, items_summary)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        businessId,
        dispatchNumber,
        d.routeName,
        d.driverOrRep || null,
        d.dealerName,
        d.itemsSummary,
      ]
    );

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "wholesale.route_create",
      entityType: "wholesale_route",
      entityId: ins.rows[0].id,
      entityLabel: dispatchNumber,
      summary: `Created wholesale dispatch ${dispatchNumber} (${d.routeName} · ${d.dealerName})`,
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
  const parsed = patchRouteSchema.safeParse(body);
  if (!parsed.success) return badRequest("Invalid status update");

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const updated = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE accounting_wholesale_routes
       SET status = $1, updated_at = now()
       WHERE id = $2 AND user_id = $3
       RETURNING *`,
      [parsed.data.status, parsed.data.id, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "wholesale.route_status",
      entityType: "wholesale_route",
      entityId: res.rows[0].id,
      entityLabel: res.rows[0].dispatch_number,
      summary: `Updated ${res.rows[0].dispatch_number} to ${parsed.data.status}`,
    });

    return res.rows[0];
  });

  if (!updated) return notFound("Route dispatch");
  return NextResponse.json({ success: true, dispatch: updated });
}
