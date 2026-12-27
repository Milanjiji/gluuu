import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { createInvoiceInTx } from "@/lib/accounting/invoices";
import { createPaymentInTx } from "@/lib/accounting/payments";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const jobLineInputSchema = z.object({
  lineType: z.enum(["part", "labour"]),
  itemId: uuidSchema.nullable().optional(),
  description: z.string().trim().min(1).max(240),
  quantity: z.number().min(0.01).max(10000).default(1),
  unitPrice: z.number().min(0).max(10000000),
  gstRate: z.number().min(0).max(28).default(18),
});

const createJobSchema = z.object({
  vehicleId: uuidSchema,
  odometerKm: z.number().int().min(0).max(5000000).default(0),
  fuelLevel: z.string().trim().max(20).default("1/2"),
  mechanicName: z.string().trim().max(120).nullable().optional(),
  complaints: z.string().trim().max(500).nullable().optional(),
  nextServiceKm: z.number().int().min(0).max(5000000).nullable().optional(),
  items: z.array(jobLineInputSchema).default([]),
});

const patchJobSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_status"),
    id: uuidSchema,
    status: z.enum(["received", "inspecting", "in_repair", "ready", "delivered", "cancelled"]),
    isPaid: z.boolean().optional(),
    paymentMode: z.string().trim().max(40).optional(),
    generateInvoice: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("add_item"),
    id: uuidSchema,
    item: jobLineInputSchema,
  }),
  z.object({
    action: z.literal("remove_item"),
    id: uuidSchema,
    lineId: uuidSchema,
  }),
]);

function mapPaymentMethod(mode: string): "cash" | "upi" | "card" | "bank_transfer" | "other" {
  const m = mode.toLowerCase();
  if (m === "cash") return "cash";
  if (m === "upi") return "upi";
  if (m === "card") return "card";
  if (m.includes("bank")) return "bank_transfer";
  return "other";
}

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const [jobsRes, itemsRes] = await Promise.all([
    query(
      `SELECT j.*,
              v.reg_number,
              v.make_model,
              v.fuel_type,
              v.owner_name,
              v.owner_phone,
              inv.invoice_number
       FROM accounting_garage_jobs j
       JOIN accounting_garage_vehicles v ON v.id = j.vehicle_id AND v.user_id = j.user_id
       LEFT JOIN accounting_invoices inv ON inv.id = j.invoice_id AND inv.user_id = j.user_id
       WHERE j.user_id = $1
       ORDER BY CASE j.status
                  WHEN 'received' THEN 0
                  WHEN 'inspecting' THEN 1
                  WHEN 'in_repair' THEN 2
                  WHEN 'ready' THEN 3
                  WHEN 'delivered' THEN 4
                  ELSE 5
                END,
                j.created_at DESC
       LIMIT 150`,
      [authResult.businessId]
    ),
    query(
      `SELECT * FROM accounting_garage_job_items WHERE user_id = $1 ORDER BY created_at ASC`,
      [authResult.businessId]
    ),
  ]);

  const linesByJob = new Map<string, Array<Record<string, unknown>>>();
  for (const it of itemsRes.rows) {
    const arr = linesByJob.get(it.job_id) ?? [];
    arr.push({
      ...it,
      quantity: Number(it.quantity),
      unit_price: Number(it.unit_price),
      gst_rate: Number(it.gst_rate),
      line_total: Number(it.line_total),
    });
    linesByJob.set(it.job_id, arr);
  }

  return NextResponse.json({
    success: true,
    jobs: jobsRes.rows.map((j) => ({
      ...j,
      odometer_km: Number(j.odometer_km),
      next_service_km: j.next_service_km !== null ? Number(j.next_service_km) : null,
      parts_subtotal: Number(j.parts_subtotal),
      labour_subtotal: Number(j.labour_subtotal),
      gst_total: Number(j.gst_total),
      grand_total: Number(j.grand_total),
      items: linesByJob.get(j.id) ?? [],
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createJobSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid job card payload");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  try {
    const job = await withTransaction(async (client) => {
      const vRes = await client.query<{ id: string; reg_number: string }>(
        `SELECT id, reg_number FROM accounting_garage_vehicles WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [d.vehicleId, authResult.businessId]
      );
      if (vRes.rows.length === 0) throw new Error("VEHICLE_NOT_FOUND");

      const seqRes = await client.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM accounting_garage_jobs WHERE user_id = $1`,
        [authResult.businessId]
      );
      const jobNumber = `JOB-${String(Number(seqRes.rows[0]?.cnt || "0") + 1).padStart(3, "0")}`;

      let partsSub = 0;
      let labourSub = 0;
      let gstTotal = 0;
      const computed = d.items.map((it) => {
        const base = Number((it.quantity * it.unitPrice).toFixed(2));
        const gst = Number(((base * it.gstRate) / 100).toFixed(2));
        if (it.lineType === "part") partsSub += base;
        else labourSub += base;
        gstTotal += gst;
        return { ...it, lineTotal: Number((base + gst).toFixed(2)) };
      });
      const grandTotal = Number((partsSub + labourSub + gstTotal).toFixed(2));

      const ins = await client.query(
        `INSERT INTO accounting_garage_jobs (
           user_id, job_number, vehicle_id, odometer_km, fuel_level, mechanic_name,
           complaints, next_service_km, parts_subtotal, labour_subtotal, gst_total, grand_total, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'received')
         RETURNING *`,
        [
          authResult.businessId,
          jobNumber,
          d.vehicleId,
          d.odometerKm,
          d.fuelLevel,
          d.mechanicName ?? null,
          d.complaints ?? null,
          d.nextServiceKm ?? null,
          Number(partsSub.toFixed(2)),
          Number(labourSub.toFixed(2)),
          Number(gstTotal.toFixed(2)),
          grandTotal,
        ]
      );
      const created = ins.rows[0];

      for (const it of computed) {
        await client.query(
          `INSERT INTO accounting_garage_job_items
             (user_id, job_id, line_type, item_id, description, quantity, unit_price, gst_rate, line_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            authResult.businessId,
            created.id,
            it.lineType,
            it.itemId ?? null,
            it.description,
            it.quantity,
            it.unitPrice,
            it.gstRate,
            it.lineTotal,
          ]
        );
      }

      await recordAudit(client, {
        userId: authResult.businessId,
        actor: auditCtx,
        action: "garage.job_create",
        entityType: "garage_job",
        entityId: created.id,
        summary: `Opened Job Card ${jobNumber} for ${vRes.rows[0].reg_number}`,
      });

      return created;
    });

    return NextResponse.json({ success: true, job }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "VEHICLE_NOT_FOUND") {
      return notFound("Vehicle not found");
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
  const parsed = patchJobSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid job card action");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const recalcJobTotals = async (client: Parameters<Parameters<typeof withTransaction>[0]>[0], jobId: string) => {
    const lines = await client.query<{
      line_type: string;
      quantity: string;
      unit_price: string;
      gst_rate: string;
    }>(
      `SELECT line_type, quantity, unit_price, gst_rate
       FROM accounting_garage_job_items
       WHERE job_id = $1 AND user_id = $2`,
      [jobId, authResult.businessId]
    );
    let partsSub = 0;
    let labourSub = 0;
    let gstTotal = 0;
    for (const l of lines.rows) {
      const base = Number((Number(l.quantity) * Number(l.unit_price)).toFixed(2));
      const gst = Number(((base * Number(l.gst_rate)) / 100).toFixed(2));
      if (l.line_type === "part") partsSub += base;
      else labourSub += base;
      gstTotal += gst;
    }
    const grandTotal = Number((partsSub + labourSub + gstTotal).toFixed(2));
    await client.query(
      `UPDATE accounting_garage_jobs
       SET parts_subtotal = $1, labour_subtotal = $2, gst_total = $3, grand_total = $4, updated_at = NOW()
       WHERE id = $5 AND user_id = $6`,
      [
        Number(partsSub.toFixed(2)),
        Number(labourSub.toFixed(2)),
        Number(gstTotal.toFixed(2)),
        grandTotal,
        jobId,
        authResult.businessId,
      ]
    );
  };

  try {
    const out = await withTransaction(async (client) => {
      const jobRes = await client.query<{
        id: string;
        job_number: string;
        status: string;
        grand_total: string;
        is_paid: boolean;
        payment_mode: string | null;
        invoice_id: string | null;
        reg_number: string;
        owner_name: string;
        owner_phone: string | null;
      }>(
        `SELECT j.*, v.reg_number, v.owner_name, v.owner_phone
         FROM accounting_garage_jobs j
         JOIN accounting_garage_vehicles v ON v.id = j.vehicle_id
         WHERE j.id = $1 AND j.user_id = $2
         LIMIT 1`,
        [d.id, authResult.businessId]
      );
      if (jobRes.rows.length === 0) throw new Error("NOT_FOUND");
      const job = jobRes.rows[0];

      if (d.action === "add_item") {
        const it = d.item;
        const base = Number((it.quantity * it.unitPrice).toFixed(2));
        const gst = Number(((base * it.gstRate) / 100).toFixed(2));
        await client.query(
          `INSERT INTO accounting_garage_job_items
             (user_id, job_id, line_type, item_id, description, quantity, unit_price, gst_rate, line_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            authResult.businessId,
            job.id,
            it.lineType,
            it.itemId ?? null,
            it.description,
            it.quantity,
            it.unitPrice,
            it.gstRate,
            Number((base + gst).toFixed(2)),
          ]
        );
        await recalcJobTotals(client, job.id);
        return { id: job.id };
      }

      if (d.action === "remove_item") {
        await client.query(
          `DELETE FROM accounting_garage_job_items WHERE id = $1 AND job_id = $2 AND user_id = $3`,
          [d.lineId, job.id, authResult.businessId]
        );
        await recalcJobTotals(client, job.id);
        return { id: job.id };
      }

      // action === "update_status"
      const finalPaid = d.isPaid ?? job.is_paid;
      const finalMode = d.paymentMode ?? job.payment_mode ?? "Cash";
      let invoiceId = job.invoice_id;

      if (d.status === "delivered" && job.status !== "delivered") {
        const linesRes = await client.query<{
          line_type: string;
          item_id: string | null;
          description: string;
          quantity: string;
          unit_price: string;
          gst_rate: string;
        }>(
          `SELECT line_type, item_id, description, quantity, unit_price, gst_rate
           FROM accounting_garage_job_items
           WHERE job_id = $1 AND user_id = $2`,
          [job.id, authResult.businessId]
        );

        // Deduct linked spare parts from inventory
        for (const l of linesRes.rows) {
          if (l.line_type === "part" && l.item_id) {
            const qty = Number(l.quantity);
            await client.query(
              `UPDATE accounting_items SET stock_quantity = stock_quantity - $1, updated_at = NOW() WHERE id = $2 AND user_id = $3`,
              [qty, l.item_id, authResult.businessId]
            );
            await client.query(
              `INSERT INTO accounting_stock_movements (user_id, item_id, quantity_delta, source_type, note)
               VALUES ($1, $2, $3, 'invoice', $4)`,
              [authResult.businessId, l.item_id, -qty, `Garage Job: ${job.job_number}`]
            );
          }
        }

        if (d.generateInvoice !== false && !invoiceId && linesRes.rows.length > 0) {
          const contactRes = await client.query<{ id: string }>(
            `SELECT id FROM accounting_contacts
             WHERE user_id = $1 AND deleted_at IS NULL AND type IN ('customer', 'both')
               AND LOWER(name) = LOWER($2)
             LIMIT 1`,
            [authResult.businessId, job.owner_name]
          );
          let contactId = contactRes.rows[0]?.id;
          if (!contactId) {
            const nc = await client.query<{ id: string }>(
              `INSERT INTO accounting_contacts (user_id, type, name, phone) VALUES ($1, 'customer', $2, $3) RETURNING id`,
              [authResult.businessId, job.owner_name, job.owner_phone]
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
              notes: `Auto Garage Job Card ${job.job_number} — Vehicle ${job.reg_number}`,
              items: linesRes.rows.map((l) => ({
                item_id: l.item_id,
                description: `[${l.line_type.toUpperCase()}] ${l.description}`,
                hsn_code: l.line_type === "part" ? "8708" : "998729",
                quantity: Number(l.quantity),
                unit_price: Number(l.unit_price),
                gst_rate: Number(l.gst_rate),
              })),
            },
            audit: auditCtx,
          });

          if (!("error" in invOut)) {
            invoiceId = String(invOut.invoice.id);
            const invTotal = Number(invOut.invoice.total ?? job.grand_total);
            if (finalPaid && invTotal > 0) {
              await createPaymentInTx(client, {
                userId: authResult.businessId,
                data: {
                  direction: "received",
                  contact_id: contactId,
                  invoice_id: invoiceId,
                  amount: invTotal,
                  method: mapPaymentMethod(finalMode),
                  notes: `Garage Job Settlement (${job.job_number})`,
                },
                audit: auditCtx,
              });
            }
          }
        }
      }

      await client.query(
        `UPDATE accounting_garage_jobs
         SET status = $1,
             is_paid = COALESCE($2, is_paid),
             payment_mode = COALESCE($3, payment_mode),
             invoice_id = COALESCE($4, invoice_id),
             updated_at = NOW()
         WHERE id = $5 AND user_id = $6`,
        [d.status, d.isPaid ?? null, d.paymentMode ?? null, invoiceId, job.id, authResult.businessId]
      );

      return { id: job.id, invoiceId };
    });

    return NextResponse.json({ success: true, ...out });
  } catch (err) {
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return notFound("Job card not found");
    }
    throw err;
  }
}
