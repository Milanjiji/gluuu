import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { createInvoiceInTx } from "@/lib/accounting/invoices";
import { createPaymentInTx } from "@/lib/accounting/payments";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createStaySchema = z.object({
  roomId: uuidSchema,
  guestName: z.string().trim().min(1, "Guest name is required").max(160),
  guestPhone: z.string().trim().max(40).nullable().optional(),
  guestEmail: z.string().trim().max(160).nullable().optional(),
  idProofType: z.string().trim().max(40).nullable().optional(),
  idProofNumber: z.string().trim().max(80).nullable().optional(),
  bookingSource: z.string().trim().max(40).default("Walk-In"),
  companyName: z.string().trim().max(160).nullable().optional(),
  companyGstin: z.string().trim().max(20).nullable().optional(),
  adults: z.number().int().min(1).max(30).default(1),
  children: z.number().int().min(0).max(30).default(0),
  extraBeds: z.number().int().min(0).max(10).default(0),
  checkInDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOutDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  nightlyRate: z.number().min(0).max(10000000).optional(),
  extraBedRate: z.number().min(0).max(1000000).optional(),
  gstRate: z.number().min(0).max(28).optional(),
  advancePaid: z.number().min(0).max(10000000).default(0),
  paymentMode: z.string().trim().max(40).default("Cash"),
  immediateCheckIn: z.boolean().default(false),
  notes: z.string().trim().max(500).nullable().optional(),
});

const patchStaySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("check_in"),
    id: uuidSchema,
  }),
  z.object({
    action: z.literal("check_out"),
    id: uuidSchema,
    settlementAmount: z.number().min(-100000000).max(100000000).default(0),
    paymentMode: z.string().trim().max(40).default("Cash"),
    createInvoice: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("cancel"),
    id: uuidSchema,
  }),
  z.object({
    action: z.literal("no_show"),
    id: uuidSchema,
  }),
  z.object({
    action: z.literal("transfer_room"),
    id: uuidSchema,
    newRoomId: uuidSchema,
  }),
  z.object({
    action: z.literal("update_stay"),
    id: uuidSchema,
    checkOutDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    extraBeds: z.number().int().min(0).max(10).optional(),
    nightlyRate: z.number().min(0).max(10000000).optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  }),
]);

function calcNights(checkIn: string, checkOut: string): number {
  const start = new Date(`${checkIn}T00:00:00Z`).getTime();
  const end = new Date(`${checkOut}T00:00:00Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 1;
  return Math.max(1, Math.round((end - start) / 86400000));
}

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT s.*,
            r.room_number,
            r.room_type,
            r.floor,
            inv.invoice_number,
            COALESCE(f.incidentals_subtotal, 0) AS incidentals_subtotal,
            COALESCE(f.incidentals_gst, 0) AS incidentals_gst,
            COALESCE(f.folio_payments, 0) AS folio_payments
     FROM accounting_hotel_stays s
     JOIN accounting_hotel_rooms r ON r.id = s.room_id AND r.user_id = s.user_id
     LEFT JOIN accounting_invoices inv ON inv.id = s.invoice_id AND inv.user_id = s.user_id
     LEFT JOIN (
       SELECT stay_id,
              SUM(CASE WHEN is_payment = FALSE THEN amount ELSE 0 END) AS incidentals_subtotal,
              SUM(CASE WHEN is_payment = FALSE THEN ROUND(amount * gst_rate / 100.0, 2) ELSE 0 END) AS incidentals_gst,
              SUM(CASE WHEN is_payment = TRUE THEN amount ELSE 0 END) AS folio_payments
       FROM accounting_hotel_folio_items
       WHERE user_id = $1
       GROUP BY stay_id
     ) f ON f.stay_id = s.id
     WHERE s.user_id = $1
     ORDER BY CASE s.status
                WHEN 'checked_in' THEN 0
                WHEN 'reserved' THEN 1
                WHEN 'checked_out' THEN 2
                ELSE 3
              END,
              s.check_in_date ASC,
              s.created_at DESC
     LIMIT 150`,
    [authResult.businessId]
  );

  const stays = res.rows.map((s) => {
    const checkInStr =
      s.check_in_date instanceof Date ? s.check_in_date.toISOString().slice(0, 10) : String(s.check_in_date).slice(0, 10);
    const checkOutStr =
      s.check_out_date instanceof Date ? s.check_out_date.toISOString().slice(0, 10) : String(s.check_out_date).slice(0, 10);
    const nights = calcNights(checkInStr, checkOutStr);
    const nightlyRate = Number(s.nightly_rate);
    const extraBedRate = Number(s.extra_bed_rate);
    const gstRate = Number(s.gst_rate);
    const extraBeds = Number(s.extra_beds);
    const roomSubtotal = nights * (nightlyRate + extraBeds * extraBedRate);
    const roomGst = Number(((roomSubtotal * gstRate) / 100).toFixed(2));
    const incidentalsSubtotal = Number(s.incidentals_subtotal);
    const incidentalsGst = Number(s.incidentals_gst);
    const advancePaid = Number(s.advance_paid);
    const folioPayments = Number(s.folio_payments);
    const totalPaid = advancePaid + folioPayments;
    const grossTotal = Number((roomSubtotal + roomGst + incidentalsSubtotal + incidentalsGst).toFixed(2));
    const balanceDue = Number((grossTotal - totalPaid).toFixed(2));

    return {
      ...s,
      check_in_date: checkInStr,
      check_out_date: checkOutStr,
      nights,
      nightly_rate: nightlyRate,
      extra_bed_rate: extraBedRate,
      gst_rate: gstRate,
      advance_paid: advancePaid,
      folio_payments: folioPayments,
      total_paid: totalPaid,
      room_subtotal: roomSubtotal,
      room_gst: roomGst,
      incidentals_subtotal: incidentalsSubtotal,
      incidentals_gst: incidentalsGst,
      gross_total: grossTotal,
      balance_due: balanceDue,
    };
  });

  return NextResponse.json({ success: true, stays });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createStaySchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid booking payload");
  }

  const d = parsed.data;
  if (d.checkOutDate < d.checkInDate) {
    return badRequest("Check-out date cannot be before check-in date");
  }

  const auditCtx = await buildAuditContext(request, "web", authResult);

  try {
    const stay = await withTransaction(async (client) => {
      const roomRes = await client.query<{
        id: string;
        room_number: string;
        nightly_rate: string;
        extra_bed_rate: string;
        gst_rate: string;
        status: string;
      }>(
        `SELECT id, room_number, nightly_rate, extra_bed_rate, gst_rate, status
         FROM accounting_hotel_rooms
         WHERE id = $1 AND user_id = $2
         LIMIT 1`,
        [d.roomId, authResult.businessId]
      );
      if (roomRes.rows.length === 0) throw new Error("ROOM_NOT_FOUND");
      const room = roomRes.rows[0];

      if (d.immediateCheckIn && room.status !== "available") {
        throw new Error(`Room ${room.room_number} is currently ${room.status} and cannot be checked in`);
      }

      const overlapRes = await client.query<{ booking_number: string; guest_name: string }>(
        `SELECT booking_number, guest_name
         FROM accounting_hotel_stays
         WHERE user_id = $1
           AND room_id = $2
           AND status IN ('reserved', 'checked_in')
           AND check_in_date < $4::date
           AND check_out_date > $3::date
         LIMIT 1`,
        [authResult.businessId, d.roomId, d.checkInDate, d.checkOutDate]
      );
      if (overlapRes.rows.length > 0) {
        const clash = overlapRes.rows[0];
        throw new Error(
          `Room ${room.room_number} is already booked (${clash.booking_number} — ${clash.guest_name}) for overlapping dates`
        );
      }

      const seqRes = await client.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM accounting_hotel_stays WHERE user_id = $1`,
        [authResult.businessId]
      );
      const nextNum = Number(seqRes.rows[0]?.cnt || "0") + 1;
      const bookingNumber = `HTL-${String(nextNum).padStart(3, "0")}`;

      const nightlyRate = d.nightlyRate ?? Number(room.nightly_rate);
      const extraBedRate = d.extraBedRate ?? Number(room.extra_bed_rate);
      const gstRate = d.gstRate ?? Number(room.gst_rate);
      const status = d.immediateCheckIn ? "checked_in" : "reserved";

      const ins = await client.query(
        `INSERT INTO accounting_hotel_stays (
           user_id, booking_number, room_id, guest_name, guest_phone, guest_email,
           id_proof_type, id_proof_number, booking_source, company_name, company_gstin,
           adults, children, extra_beds,
           check_in_date, check_out_date, checked_in_at,
           nightly_rate, extra_bed_rate, gst_rate, advance_paid, payment_mode, status, notes
         )
         VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $11,
           $12, $13, $14,
           $15, $16, $17,
           $18, $19, $20, $21, $22, $23, $24
         )
         RETURNING *`,
        [
          authResult.businessId,
          bookingNumber,
          d.roomId,
          d.guestName,
          d.guestPhone ?? null,
          d.guestEmail ?? null,
          d.idProofType ?? null,
          d.idProofNumber ?? null,
          d.bookingSource,
          d.companyName ?? null,
          d.companyGstin ? d.companyGstin.toUpperCase() : null,
          d.adults,
          d.children,
          d.extraBeds,
          d.checkInDate,
          d.checkOutDate,
          d.immediateCheckIn ? new Date().toISOString() : null,
          nightlyRate,
          extraBedRate,
          gstRate,
          d.advancePaid,
          d.paymentMode,
          status,
          d.notes ?? null,
        ]
      );

      if (d.immediateCheckIn) {
        await client.query(
          `UPDATE accounting_hotel_rooms SET status = 'occupied', updated_at = NOW() WHERE id = $1 AND user_id = $2`,
          [d.roomId, authResult.businessId]
        );
      }

      await recordAudit(client, {
        userId: authResult.businessId,
        actor: auditCtx,
        action: d.immediateCheckIn ? "hotel.walkin_checkin" : "hotel.reservation_create",
        entityType: "hotel_stay",
        entityId: ins.rows[0].id,
        summary: `${d.immediateCheckIn ? "Checked in" : "Reserved"} Room ${room.room_number} for ${d.guestName} (${bookingNumber})`,
        after: { bookingNumber, roomNumber: room.room_number, guestName: d.guestName, status },
      });

      return ins.rows[0];
    });

    return NextResponse.json({ success: true, stay }, { status: 201 });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "ROOM_NOT_FOUND") return notFound("Selected room not found");
      if (err.message.includes("currently")) return badRequest(err.message);
    }
    throw err;
  }
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchStaySchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid stay action");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  try {
    const result = await withTransaction(async (client) => {
      const stayRes = await client.query<{
        id: string;
        booking_number: string;
        room_id: string;
        guest_name: string;
        guest_phone: string | null;
        guest_email: string | null;
        company_name: string | null;
        company_gstin: string | null;
        check_in_date: Date | string;
        check_out_date: Date | string;
        nightly_rate: string;
        extra_bed_rate: string;
        extra_beds: number;
        gst_rate: string;
        status: string;
        invoice_id: string | null;
      }>(
        `SELECT id, booking_number, room_id, guest_name, guest_phone, guest_email,
                company_name, company_gstin, check_in_date, check_out_date,
                nightly_rate, extra_bed_rate, extra_beds, gst_rate, status, invoice_id
         FROM accounting_hotel_stays
         WHERE id = $1 AND user_id = $2
         LIMIT 1`,
        [d.id, authResult.businessId]
      );
      if (stayRes.rows.length === 0) throw new Error("STAY_NOT_FOUND");
      const stay = stayRes.rows[0];

      if (d.action === "check_in") {
        if (stay.status !== "reserved") {
          throw new Error("Only reserved bookings can be checked in");
        }
        const roomRes = await client.query<{ status: string; room_number: string }>(
          `SELECT status, room_number FROM accounting_hotel_rooms WHERE id = $1 AND user_id = $2 LIMIT 1`,
          [stay.room_id, authResult.businessId]
        );
        const room = roomRes.rows[0];
        if (!room || room.status !== "available") {
          throw new Error(`Room ${room?.room_number ?? ""} is currently ${room?.status ?? "unavailable"}`);
        }

        await client.query(
          `UPDATE accounting_hotel_stays
           SET status = 'checked_in', checked_in_at = NOW(), updated_at = NOW()
           WHERE id = $1 AND user_id = $2`,
          [stay.id, authResult.businessId]
        );
        await client.query(
          `UPDATE accounting_hotel_rooms SET status = 'occupied', updated_at = NOW() WHERE id = $1 AND user_id = $2`,
          [stay.room_id, authResult.businessId]
        );

        await recordAudit(client, {
          userId: authResult.businessId,
          actor: auditCtx,
          action: "hotel.check_in",
          entityType: "hotel_stay",
          entityId: stay.id,
          summary: `Checked in ${stay.guest_name} (${stay.booking_number}) to Room ${room.room_number}`,
        });
      } else if (d.action === "check_out") {
        if (stay.status !== "checked_in") {
          throw new Error("Only checked-in guests can be checked out");
        }

        if (d.settlementAmount !== 0) {
          await client.query(
            `INSERT INTO accounting_hotel_folio_items
               (user_id, stay_id, category, description, quantity, unit_price, gst_rate, amount, is_payment, payment_mode)
             VALUES ($1, $2, 'payment', $3, 1, $4, 0, $4, TRUE, $5)`,
            [
              authResult.businessId,
              stay.id,
              d.settlementAmount > 0
                ? `Check-out settlement (${d.paymentMode})`
                : `Check-out refund (${d.paymentMode})`,
              d.settlementAmount,
              d.paymentMode,
            ]
          );
        }

        let createdInvoiceId: string | null = stay.invoice_id;
        if (d.createInvoice && !stay.invoice_id) {
          const roomInfo = await client.query<{ room_number: string; room_type: string }>(
            `SELECT room_number, room_type FROM accounting_hotel_rooms WHERE id = $1 LIMIT 1`,
            [stay.room_id]
          );
          const rm = roomInfo.rows[0];
          const contactName = stay.company_name || stay.guest_name;
          const contactRes = await client.query<{ id: string }>(
            `SELECT id FROM accounting_contacts
             WHERE user_id = $1 AND deleted_at IS NULL AND type IN ('customer', 'both')
               AND LOWER(name) = LOWER($2)
             LIMIT 1`,
            [authResult.businessId, contactName]
          );
          let contactId = contactRes.rows[0]?.id;
          if (!contactId) {
            const newContact = await client.query<{ id: string }>(
              `INSERT INTO accounting_contacts (user_id, type, name, phone, email, gstin)
               VALUES ($1, 'customer', $2, $3, $4, $5)
               RETURNING id`,
              [
                authResult.businessId,
                contactName,
                stay.guest_phone,
                stay.guest_email,
                stay.company_gstin,
              ]
            );
            contactId = newContact.rows[0].id;
          }

          const checkInStr =
            stay.check_in_date instanceof Date
              ? stay.check_in_date.toISOString().slice(0, 10)
              : String(stay.check_in_date).slice(0, 10);
          const checkOutStr =
            stay.check_out_date instanceof Date
              ? stay.check_out_date.toISOString().slice(0, 10)
              : String(stay.check_out_date).slice(0, 10);
          const nights = calcNights(checkInStr, checkOutStr);
          const perNightRate = Number(stay.nightly_rate) + Number(stay.extra_beds) * Number(stay.extra_bed_rate);

          const folioRes = await client.query<{
            description: string;
            quantity: string;
            unit_price: string;
            gst_rate: string;
          }>(
            `SELECT description, quantity, unit_price, gst_rate
             FROM accounting_hotel_folio_items
             WHERE stay_id = $1 AND user_id = $2 AND is_payment = FALSE`,
            [stay.id, authResult.businessId]
          );

          const invoiceItems = [
            {
              description: `Room ${rm?.room_number ?? ""} (${rm?.room_type ?? "Stay"}) — ${checkInStr} to ${checkOutStr}${
                stay.extra_beds > 0 ? ` (+${stay.extra_beds} Extra Bed)` : ""
              }`,
              hsn_code: "996311",
              quantity: nights,
              unit_price: perNightRate,
              gst_rate: Number(stay.gst_rate),
            },
            ...folioRes.rows.map((fi) => ({
              description: fi.description,
              hsn_code: "996331",
              quantity: Number(fi.quantity),
              unit_price: Number(fi.unit_price),
              gst_rate: Number(fi.gst_rate),
            })),
          ];

          const invOut = await createInvoiceInTx(client, {
            userId: authResult.businessId,
            data: {
              contact_id: contactId,
              status: "sent",
              discount: 0,
              discount_type: "flat",
              is_inter_state: false,
              notes: `Hotel Folio ${stay.booking_number} — Guest: ${stay.guest_name}`,
              items: invoiceItems,
            },
            customerGstinSnapshotOverride: stay.company_gstin,
            audit: auditCtx,
          });
          if (!("error" in invOut)) {
            createdInvoiceId = String(invOut.invoice.id);
            const stayPaidRes = await client.query<{ advance_paid: string; folio_paid: string }>(
              `SELECT s.advance_paid::text,
                      COALESCE(SUM(CASE WHEN f.is_payment = TRUE THEN f.amount ELSE 0 END), 0)::text AS folio_paid
               FROM accounting_hotel_stays s
               LEFT JOIN accounting_hotel_folio_items f ON f.stay_id = s.id AND f.user_id = s.user_id
               WHERE s.id = $1 AND s.user_id = $2
               GROUP BY s.advance_paid`,
              [stay.id, authResult.businessId]
            );
            const adv = Number(stayPaidRes.rows[0]?.advance_paid ?? "0");
            const fol = Number(stayPaidRes.rows[0]?.folio_paid ?? "0");
            const invTotal = Number(invOut.invoice.total ?? "0");
            const settlePay = Math.min(Math.max(0, adv + fol), invTotal);
            if (settlePay > 0) {
              const modeNorm = d.paymentMode.toLowerCase();
              const method =
                modeNorm === "cash"
                  ? "cash"
                  : modeNorm === "upi"
                    ? "upi"
                    : modeNorm === "card"
                      ? "card"
                      : modeNorm.includes("bank")
                        ? "bank_transfer"
                        : "other";
              await createPaymentInTx(client, {
                userId: authResult.businessId,
                data: {
                  direction: "received",
                  contact_id: contactId,
                  invoice_id: createdInvoiceId,
                  amount: settlePay,
                  method,
                  notes: `Hotel Check-out settlement (${stay.booking_number})`,
                },
                audit: auditCtx,
              });
            }
          }
        }

        await client.query(
          `UPDATE accounting_hotel_stays
           SET status = 'checked_out',
               checked_out_at = NOW(),
               invoice_id = COALESCE($3, invoice_id),
               updated_at = NOW()
           WHERE id = $1 AND user_id = $2`,
          [stay.id, authResult.businessId, createdInvoiceId]
        );
        await client.query(
          `UPDATE accounting_hotel_rooms SET status = 'dirty', updated_at = NOW() WHERE id = $1 AND user_id = $2`,
          [stay.room_id, authResult.businessId]
        );

        await recordAudit(client, {
          userId: authResult.businessId,
          actor: auditCtx,
          action: "hotel.check_out",
          entityType: "hotel_stay",
          entityId: stay.id,
          summary: `Checked out ${stay.guest_name} (${stay.booking_number}); room marked dirty`,
        });

        return { id: stay.id, invoiceId: createdInvoiceId };
      } else if (d.action === "cancel") {
        if (stay.status !== "reserved") {
          throw new Error("Only reserved bookings can be cancelled");
        }
        await client.query(
          `UPDATE accounting_hotel_stays SET status = 'cancelled', updated_at = NOW() WHERE id = $1 AND user_id = $2`,
          [stay.id, authResult.businessId]
        );
      } else if (d.action === "no_show") {
        if (stay.status !== "reserved") {
          throw new Error("Only reserved bookings can be marked No-Show");
        }
        await client.query(
          `UPDATE accounting_hotel_stays SET status = 'no_show', updated_at = NOW() WHERE id = $1 AND user_id = $2`,
          [stay.id, authResult.businessId]
        );
        await recordAudit(client, {
          userId: authResult.businessId,
          actor: auditCtx,
          action: "hotel.no_show",
          entityType: "hotel_stay",
          entityId: stay.id,
          summary: `Marked ${stay.guest_name} (${stay.booking_number}) as No-Show`,
        });
      } else if (d.action === "transfer_room") {
        if (stay.status !== "reserved" && stay.status !== "checked_in") {
          throw new Error("Cannot transfer a completed or cancelled stay");
        }
        const newRoomRes = await client.query<{ id: string; room_number: string; status: string }>(
          `SELECT id, room_number, status FROM accounting_hotel_rooms WHERE id = $1 AND user_id = $2 LIMIT 1`,
          [d.newRoomId, authResult.businessId]
        );
        const newRoom = newRoomRes.rows[0];
        if (!newRoom) throw new Error("Target room not found");
        if (newRoom.status !== "available") {
          throw new Error(`Target Room ${newRoom.room_number} is ${newRoom.status}`);
        }

        if (stay.status === "checked_in") {
          await client.query(
            `UPDATE accounting_hotel_rooms SET status = 'dirty', updated_at = NOW() WHERE id = $1 AND user_id = $2`,
            [stay.room_id, authResult.businessId]
          );
          await client.query(
            `UPDATE accounting_hotel_rooms SET status = 'occupied', updated_at = NOW() WHERE id = $1 AND user_id = $2`,
            [newRoom.id, authResult.businessId]
          );
        }

        await client.query(
          `UPDATE accounting_hotel_stays SET room_id = $1, updated_at = NOW() WHERE id = $2 AND user_id = $3`,
          [newRoom.id, stay.id, authResult.businessId]
        );
      } else if (d.action === "update_stay") {
        if (stay.status !== "reserved" && stay.status !== "checked_in") {
          throw new Error("Cannot edit a checked-out or cancelled stay");
        }
        const checkInStr =
          stay.check_in_date instanceof Date
            ? stay.check_in_date.toISOString().slice(0, 10)
            : String(stay.check_in_date).slice(0, 10);
        if (d.checkOutDate && d.checkOutDate < checkInStr) {
          throw new Error("Check-out date cannot be before check-in date");
        }
        await client.query(
          `UPDATE accounting_hotel_stays
           SET check_out_date = COALESCE($1::date, check_out_date),
               extra_beds = COALESCE($2, extra_beds),
               nightly_rate = COALESCE($3, nightly_rate),
               notes = COALESCE($4, notes),
               updated_at = NOW()
           WHERE id = $5 AND user_id = $6`,
          [
            d.checkOutDate ?? null,
            d.extraBeds ?? null,
            d.nightlyRate ?? null,
            d.notes === undefined ? null : d.notes,
            stay.id,
            authResult.businessId,
          ]
        );
      }

      return { id: stay.id };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "STAY_NOT_FOUND") return notFound("Stay not found");
      return badRequest(err.message);
    }
    throw err;
  }
}
