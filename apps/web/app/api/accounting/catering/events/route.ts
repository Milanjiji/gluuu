import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createEventSchema = z.object({
  clientName: z.string().trim().min(1, "Client name is required").max(120),
  clientPhone: z.string().trim().max(30).nullable().optional(),
  eventDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  guestCount: z.number().int().min(1).max(100000).default(50),
  pricePerPlate: z.number().min(0).max(100000).default(0),
  menuSummary: z.string().trim().min(1, "Menu summary is required").max(500),
  advancePaid: z.number().min(0).max(10000000).default(0),
});

const patchEventSchema = z.object({
  id: uuidSchema,
  status: z.enum(["quoted", "confirmed", "prepping", "completed"]),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT * FROM accounting_catering_events
     WHERE user_id = $1
     ORDER BY CASE status WHEN 'quoted' THEN 0 WHEN 'confirmed' THEN 1 WHEN 'prepping' THEN 2 ELSE 3 END, created_at DESC
     LIMIT 100`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    events: res.rows.map((r) => ({
      ...r,
      guest_count: Number(r.guest_count),
      price_per_plate: Number(r.price_per_plate),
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
  const parsed = createEventSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid catering event payload");
  }

  const d = parsed.data;
  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const event = await withTransaction(async (client) => {
    const cntRes = await client.query<{ cnt: string | number }>(
      `SELECT COUNT(*)::int AS cnt FROM accounting_catering_events WHERE user_id = $1`,
      [businessId]
    );
    const eventNumber = `CAT-${String(Number(cntRes.rows[0]?.cnt || 0) + 1).padStart(3, "0")}`;

    const ins = await client.query(
      `INSERT INTO accounting_catering_events
         (user_id, event_number, client_name, client_phone, event_date, guest_count, price_per_plate, menu_summary, advance_paid)
       VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8, $9)
       RETURNING *`,
      [
        businessId,
        eventNumber,
        d.clientName,
        d.clientPhone || null,
        d.eventDate || null,
        d.guestCount,
        d.pricePerPlate,
        d.menuSummary,
        d.advancePaid,
      ]
    );

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "catering.event_create",
      entityType: "catering_event",
      entityId: ins.rows[0].id,
      entityLabel: eventNumber,
      summary: `Created catering quote ${eventNumber} for ${d.clientName}`,
    });

    return {
      ...ins.rows[0],
      guest_count: Number(ins.rows[0].guest_count),
      price_per_plate: Number(ins.rows[0].price_per_plate),
      advance_paid: Number(ins.rows[0].advance_paid),
    };
  });

  return NextResponse.json({ success: true, event }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchEventSchema.safeParse(body);
  if (!parsed.success) return badRequest("Invalid status update");

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const updated = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE accounting_catering_events
       SET status = $1, updated_at = now()
       WHERE id = $2 AND user_id = $3
       RETURNING *`,
      [parsed.data.status, parsed.data.id, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "catering.event_status",
      entityType: "catering_event",
      entityId: res.rows[0].id,
      entityLabel: res.rows[0].event_number,
      summary: `Updated catering event ${res.rows[0].event_number} to ${parsed.data.status}`,
    });

    return {
      ...res.rows[0],
      guest_count: Number(res.rows[0].guest_count),
      price_per_plate: Number(res.rows[0].price_per_plate),
      advance_paid: Number(res.rows[0].advance_paid),
    };
  });

  if (!updated) return notFound("Catering event");
  return NextResponse.json({ success: true, event: updated });
}
