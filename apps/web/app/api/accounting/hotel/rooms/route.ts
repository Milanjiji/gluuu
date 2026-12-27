import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createRoomSchema = z.object({
  roomNumber: z.string().trim().min(1, "Room number is required").max(40),
  floor: z.string().trim().max(40).default("Ground"),
  roomType: z.string().trim().min(1).max(60).default("Deluxe"),
  nightlyRate: z.number().min(0).max(10000000),
  extraBedRate: z.number().min(0).max(1000000).default(0),
  maxGuests: z.number().int().min(1).max(50).default(2),
  gstRate: z.number().min(0).max(28).default(12),
  amenities: z.string().trim().max(300).nullable().optional(),
});

const patchRoomSchema = z.object({
  id: uuidSchema,
  status: z.enum(["available", "occupied", "dirty", "maintenance"]).optional(),
  nightlyRate: z.number().min(0).max(10000000).optional(),
  extraBedRate: z.number().min(0).max(1000000).optional(),
  roomType: z.string().trim().min(1).max(60).optional(),
  gstRate: z.number().min(0).max(28).optional(),
  amenities: z.string().trim().max(300).nullable().optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT r.*,
            s.id AS active_stay_id,
            s.booking_number AS active_booking_number,
            s.guest_name AS active_guest_name,
            s.check_out_date AS active_check_out_date
     FROM accounting_hotel_rooms r
     LEFT JOIN accounting_hotel_stays s
       ON s.room_id = r.id
      AND s.user_id = r.user_id
      AND s.status = 'checked_in'
     WHERE r.user_id = $1
     ORDER BY r.floor ASC, r.room_number ASC`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    rooms: res.rows.map((r) => ({
      ...r,
      nightly_rate: Number(r.nightly_rate),
      extra_bed_rate: Number(r.extra_bed_rate),
      max_guests: Number(r.max_guests),
      gst_rate: Number(r.gst_rate),
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createRoomSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid room payload");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  try {
    const room = await withTransaction(async (client) => {
      const ins = await client.query(
        `INSERT INTO accounting_hotel_rooms
           (user_id, room_number, floor, room_type, nightly_rate, extra_bed_rate, max_guests, gst_rate, amenities)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          authResult.businessId,
          d.roomNumber,
          d.floor,
          d.roomType,
          d.nightlyRate,
          d.extraBedRate,
          d.maxGuests,
          d.gstRate,
          d.amenities ?? null,
        ]
      );

      await recordAudit(client, {
        userId: authResult.businessId,
        actor: auditCtx,
        action: "hotel.room_create",
        entityType: "hotel_room",
        entityId: ins.rows[0].id,
        summary: `Added Room ${d.roomNumber} (${d.roomType})`,
        after: { roomNumber: d.roomNumber, roomType: d.roomType, nightlyRate: d.nightlyRate },
      });

      return ins.rows[0];
    });

    return NextResponse.json(
      {
        success: true,
        room: {
          ...room,
          nightly_rate: Number(room.nightly_rate),
          extra_bed_rate: Number(room.extra_bed_rate),
          max_guests: Number(room.max_guests),
          gst_rate: Number(room.gst_rate),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create room";
    if (message.includes("unique") || message.includes("duplicate")) {
      return badRequest(`Room ${d.roomNumber} already exists`);
    }
    throw err;
  }
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchRoomSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid room update");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const updated = await withTransaction(async (client) => {
    const existing = await client.query<{ id: string; status: string; room_number: string }>(
      `SELECT id, status, room_number FROM accounting_hotel_rooms WHERE id = $1 AND user_id = $2 LIMIT 1`,
      [d.id, authResult.businessId]
    );
    if (existing.rows.length === 0) return null;

    if (d.status && existing.rows[0].status === "occupied" && d.status !== "occupied") {
      throw new Error("CHECKED_IN_ROOM");
    }

    const res = await client.query(
      `UPDATE accounting_hotel_rooms
       SET status = COALESCE($1, status),
           nightly_rate = COALESCE($2, nightly_rate),
           extra_bed_rate = COALESCE($3, extra_bed_rate),
           room_type = COALESCE($4, room_type),
           gst_rate = COALESCE($5, gst_rate),
           amenities = COALESCE($6, amenities),
           updated_at = NOW()
       WHERE id = $7 AND user_id = $8
       RETURNING *`,
      [
        d.status ?? null,
        d.nightlyRate ?? null,
        d.extraBedRate ?? null,
        d.roomType ?? null,
        d.gstRate ?? null,
        d.amenities === undefined ? null : d.amenities,
        d.id,
        authResult.businessId,
      ]
    );

    await recordAudit(client, {
      userId: authResult.businessId,
      actor: auditCtx,
      action: "hotel.room_update",
      entityType: "hotel_room",
      entityId: d.id,
      summary: `Updated Room ${existing.rows[0].room_number}${d.status ? ` → ${d.status}` : ""}`,
      before: { status: existing.rows[0].status },
      after: { status: res.rows[0].status },
    });

    return res.rows[0];
  }).catch((err) => {
    if (err instanceof Error && err.message === "CHECKED_IN_ROOM") {
      return "CHECKED_IN_ROOM" as const;
    }
    throw err;
  });

  if (updated === "CHECKED_IN_ROOM") {
    return badRequest("Cannot change room status while a guest is checked in. Check out the guest first.");
  }
  if (!updated) return notFound("Room not found");

  return NextResponse.json({
    success: true,
    room: {
      ...updated,
      nightly_rate: Number(updated.nightly_rate),
      extra_bed_rate: Number(updated.extra_bed_rate),
      max_guests: Number(updated.max_guests),
      gst_rate: Number(updated.gst_rate),
    },
  });
}

export async function DELETE(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { searchParams } = new URL(request.url);
  const parsed = uuidSchema.safeParse(searchParams.get("id"));
  if (!parsed.success) return badRequest("Valid room id is required");

  try {
    const del = await query(
      `DELETE FROM accounting_hotel_rooms WHERE id = $1 AND user_id = $2 RETURNING id`,
      [parsed.data, authResult.businessId]
    );
    if (del.rows.length === 0) return notFound("Room not found");
    return NextResponse.json({ success: true });
  } catch {
    return badRequest("Cannot delete room with existing bookings or stay history");
  }
}
