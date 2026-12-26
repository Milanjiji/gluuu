import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createBookingSchema = z.object({
  bookingType: z.enum(["appointment", "job_card"]).default("appointment"),
  customerName: z.string().trim().min(1, "Customer name is required").max(120),
  customerPhone: z.string().trim().max(30).nullable().optional(),
  serviceName: z.string().trim().min(1, "Service / job description is required").max(200),
  staffName: z.string().trim().max(80).nullable().optional(),
  scheduledAt: z.string().trim().max(80).nullable().optional(),
  advancePaid: z.number().min(0).max(10000000).default(0),
  notes: z.string().trim().max(300).nullable().optional(),
});

const patchBookingSchema = z.object({
  id: uuidSchema,
  status: z.enum(["booked", "in_progress", "ready", "completed", "cancelled"]),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const [bookingsRes, staffRes] = await Promise.all([
    query(
      `SELECT * FROM accounting_service_bookings
       WHERE user_id = $1
       ORDER BY CASE status WHEN 'booked' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'ready' THEN 2 WHEN 'completed' THEN 3 ELSE 4 END, created_at DESC
       LIMIT 100`,
      [authResult.businessId]
    ),
    query<{ staff_name: string; bill_count: string | number; total_sales: string | number }>(
      `SELECT COALESCE(NULLIF(TRIM(salesperson_name), ''), 'Unassigned') AS staff_name,
              COUNT(*)::int AS bill_count,
              COALESCE(SUM(total), 0)::numeric AS total_sales
       FROM accounting_invoices
       WHERE user_id = $1 AND deleted_at IS NULL AND status <> 'cancelled' AND source = 'pos'
       GROUP BY 1
       ORDER BY total_sales DESC`,
      [authResult.businessId]
    ),
  ]);

  return NextResponse.json({
    success: true,
    bookings: bookingsRes.rows.map((r) => ({ ...r, advance_paid: Number(r.advance_paid) })),
    staffRevenue: staffRes.rows.map((s) => ({
      staffName: s.staff_name,
      billCount: Number(s.bill_count),
      totalSales: Number(s.total_sales),
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createBookingSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid booking payload");
  }

  const d = parsed.data;
  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const booking = await withTransaction(async (client) => {
    const cntRes = await client.query<{ cnt: string | number }>(
      `SELECT COUNT(*)::int AS cnt FROM accounting_service_bookings WHERE user_id = $1`,
      [businessId]
    );
    const prefix = d.bookingType === "job_card" ? "JOB" : "APT";
    const bookingNumber = `${prefix}-${String(Number(cntRes.rows[0]?.cnt || 0) + 1).padStart(3, "0")}`;

    const ins = await client.query(
      `INSERT INTO accounting_service_bookings
         (user_id, booking_number, booking_type, customer_name, customer_phone, service_name, staff_name, scheduled_at, advance_paid, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        businessId,
        bookingNumber,
        d.bookingType,
        d.customerName,
        d.customerPhone || null,
        d.serviceName,
        d.staffName || null,
        d.scheduledAt || null,
        d.advancePaid,
        d.notes || null,
      ]
    );

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "services.booking_create",
      entityType: "service_booking",
      entityId: ins.rows[0].id,
      entityLabel: bookingNumber,
      summary: `Created ${d.bookingType} ${bookingNumber} for ${d.customerName}`,
    });

    return { ...ins.rows[0], advance_paid: Number(ins.rows[0].advance_paid) };
  });

  return NextResponse.json({ success: true, booking }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchBookingSchema.safeParse(body);
  if (!parsed.success) return badRequest("Invalid booking status");

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const updated = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE accounting_service_bookings
       SET status = $1, updated_at = now()
       WHERE id = $2 AND user_id = $3
       RETURNING *`,
      [parsed.data.status, parsed.data.id, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "services.booking_status",
      entityType: "service_booking",
      entityId: res.rows[0].id,
      entityLabel: res.rows[0].booking_number,
      summary: `Updated ${res.rows[0].booking_number} to ${parsed.data.status}`,
    });

    return { ...res.rows[0], advance_paid: Number(res.rows[0].advance_paid) };
  });

  if (!updated) return notFound("Booking");
  return NextResponse.json({ success: true, booking: updated });
}
