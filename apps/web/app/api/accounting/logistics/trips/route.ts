import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { createInvoiceInTx } from "@/lib/accounting/invoices";
import { createPaymentInTx } from "@/lib/accounting/payments";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createTripSchema = z.object({
  vehicleNumber: z.string().trim().min(2, "Vehicle number is required").max(40),
  driverName: z.string().trim().max(120).nullable().optional(),
  driverPhone: z.string().trim().max(40).nullable().optional(),
  consignorName: z.string().trim().min(1, "Consignor is required").max(160),
  consigneeName: z.string().trim().min(1, "Consignee is required").max(160),
  originCity: z.string().trim().min(1, "Origin is required").max(120),
  destinationCity: z.string().trim().min(1, "Destination is required").max(120),
  cargoDesc: z.string().trim().min(1, "Cargo description is required").max(240),
  weightKg: z.number().min(0).max(10000000).default(0),
  ewayBillNo: z.string().trim().max(60).nullable().optional(),
  freightAmount: z.number().min(0).max(100000000).default(0),
  advancePaid: z.number().min(0).max(100000000).default(0),
  gstRate: z.number().min(0).max(28).default(5),
  dispatchDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const patchTripSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_status"),
    id: uuidSchema,
    status: z.enum(["booked", "in_transit", "delivered", "settled"]),
    ewayBillNo: z.string().trim().max(60).nullable().optional(),
  }),
  z.object({
    action: z.literal("create_invoice"),
    id: uuidSchema,
    billTo: z.enum(["consignor", "consignee"]).default("consignor"),
    markPaid: z.boolean().default(false),
  }),
]);

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT t.*, inv.invoice_number
     FROM accounting_logistics_trips t
     LEFT JOIN accounting_invoices inv ON inv.id = t.invoice_id AND inv.user_id = t.user_id
     WHERE t.user_id = $1
     ORDER BY CASE t.status WHEN 'booked' THEN 0 WHEN 'in_transit' THEN 1 WHEN 'delivered' THEN 2 ELSE 3 END,
              t.dispatch_date DESC,
              t.created_at DESC
     LIMIT 150`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    trips: res.rows.map((t) => ({
      ...t,
      dispatch_date:
        t.dispatch_date instanceof Date
          ? t.dispatch_date.toISOString().slice(0, 10)
          : String(t.dispatch_date).slice(0, 10),
      weight_kg: Number(t.weight_kg),
      freight_amount: Number(t.freight_amount),
      advance_paid: Number(t.advance_paid),
      gst_rate: Number(t.gst_rate),
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createTripSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid trip / LR payload");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const trip = await withTransaction(async (client) => {
    const seqRes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM accounting_logistics_trips WHERE user_id = $1`,
      [authResult.businessId]
    );
    const lrNumber = `LR-${String(Number(seqRes.rows[0]?.cnt || "0") + 1).padStart(3, "0")}`;

    const ins = await client.query(
      `INSERT INTO accounting_logistics_trips (
         user_id, lr_number, vehicle_number, driver_name, driver_phone,
         consignor_name, consignee_name, origin_city, destination_city,
         cargo_desc, weight_kg, eway_bill_no, freight_amount, advance_paid, gst_rate, dispatch_date, status
       )
       VALUES (
         $1, $2, $3, $4, $5,
         $6, $7, $8, $9,
         $10, $11, $12, $13, $14, $15, COALESCE($16::date, CURRENT_DATE), 'booked'
       )
       RETURNING *`,
      [
        authResult.businessId,
        lrNumber,
        d.vehicleNumber.toUpperCase(),
        d.driverName ?? null,
        d.driverPhone ?? null,
        d.consignorName,
        d.consigneeName,
        d.originCity,
        d.destinationCity,
        d.cargoDesc,
        d.weightKg,
        d.ewayBillNo ?? null,
        d.freightAmount,
        d.advancePaid,
        d.gstRate,
        d.dispatchDate ?? null,
      ]
    );

    await recordAudit(client, {
      userId: authResult.businessId,
      actor: auditCtx,
      action: "logistics.lr_create",
      entityType: "logistics_trip",
      entityId: ins.rows[0].id,
      summary: `Created LR ${lrNumber} (${d.originCity} → ${d.destinationCity}, ₹${d.freightAmount})`,
    });

    return ins.rows[0];
  });

  return NextResponse.json({ success: true, trip }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchTripSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid trip update");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  if (d.action === "update_status") {
    const res = await query(
      `UPDATE accounting_logistics_trips
       SET status = $1,
           eway_bill_no = COALESCE($2, eway_bill_no),
           updated_at = NOW()
       WHERE id = $3 AND user_id = $4
       RETURNING *`,
      [
        d.status,
        d.ewayBillNo === undefined ? null : d.ewayBillNo,
        d.id,
        authResult.businessId,
      ]
    );
    if (res.rows.length === 0) return notFound("Trip not found");
    return NextResponse.json({ success: true, trip: res.rows[0] });
  }

  try {
    const result = await withTransaction(async (client) => {
      const tRes = await client.query<{
        id: string;
        lr_number: string;
        consignor_name: string;
        consignee_name: string;
        origin_city: string;
        destination_city: string;
        cargo_desc: string;
        freight_amount: string;
        gst_rate: string;
        invoice_id: string | null;
      }>(
        `SELECT * FROM accounting_logistics_trips WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [d.id, authResult.businessId]
      );
      if (tRes.rows.length === 0) throw new Error("NOT_FOUND");
      const tr = tRes.rows[0];
      if (tr.invoice_id) throw new Error("Invoice already exists for this LR");

      const partyName = d.billTo === "consignee" ? tr.consignee_name : tr.consignor_name;
      const contactRes = await client.query<{ id: string }>(
        `SELECT id FROM accounting_contacts
         WHERE user_id = $1 AND deleted_at IS NULL AND type IN ('customer', 'both')
           AND LOWER(name) = LOWER($2)
         LIMIT 1`,
        [authResult.businessId, partyName]
      );
      let contactId = contactRes.rows[0]?.id;
      if (!contactId) {
        const nc = await client.query<{ id: string }>(
          `INSERT INTO accounting_contacts (user_id, type, name) VALUES ($1, 'customer', $2) RETURNING id`,
          [authResult.businessId, partyName]
        );
        contactId = nc.rows[0].id;
      }

      const invOut = await createInvoiceInTx(client, {
        userId: authResult.businessId,
        data: {
          contact_id: contactId,
          status: "sent",
          discount: 0,
          discount_type: "flat",
          is_inter_state: false,
          notes: `Freight LR ${tr.lr_number} (${tr.origin_city} → ${tr.destination_city})`,
          items: [
            {
              description: `GTA Freight (${tr.lr_number}): ${tr.origin_city} → ${tr.destination_city} — ${tr.cargo_desc}`,
              hsn_code: "996511",
              quantity: 1,
              unit_price: Number(tr.freight_amount),
              gst_rate: Number(tr.gst_rate),
            },
          ],
        },
        audit: auditCtx,
      });

      if ("error" in invOut) throw new Error(invOut.error);
      const invoiceId = String(invOut.invoice.id);

      if (d.markPaid) {
        const total = Number(invOut.invoice.total ?? tr.freight_amount);
        await createPaymentInTx(client, {
          userId: authResult.businessId,
          data: {
            direction: "received",
            contact_id: contactId,
            invoice_id: invoiceId,
            amount: total,
            method: "bank_transfer",
            notes: `Freight Settlement (${tr.lr_number})`,
          },
          audit: auditCtx,
        });
      }

      await client.query(
        `UPDATE accounting_logistics_trips
         SET invoice_id = $1,
             status = CASE WHEN $2 THEN 'settled' ELSE status END,
             updated_at = NOW()
         WHERE id = $3 AND user_id = $4`,
        [invoiceId, d.markPaid, tr.id, authResult.businessId]
      );

      return { invoiceId };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "NOT_FOUND") return notFound("Trip not found");
      return badRequest(err.message);
    }
    throw err;
  }
}
