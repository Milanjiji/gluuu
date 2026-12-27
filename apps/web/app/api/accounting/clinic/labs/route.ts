import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { createInvoiceInTx } from "@/lib/accounting/invoices";
import { createPaymentInTx } from "@/lib/accounting/payments";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createLabOrderSchema = z.object({
  patientId: uuidSchema,
  doctorId: uuidSchema.nullable().optional(),
  visitId: uuidSchema.nullable().optional(),
  testIds: z.array(uuidSchema).min(1, "Select at least one test"),
  paymentMode: z.string().trim().max(40).default("Cash"),
  isPaid: z.boolean().default(false),
  notes: z.string().trim().max(400).nullable().optional(),
});

const patchLabOrderSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("status"),
    id: uuidSchema,
    status: z.enum(["ordered", "sample_collected", "processing", "ready", "delivered"]),
    isPaid: z.boolean().optional(),
    paymentMode: z.string().trim().max(40).optional(),
    generateInvoice: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("save_result"),
    resultId: uuidSchema,
    observedValue: z.string().trim().min(1, "Result value is required").max(120),
    flag: z.enum(["normal", "high", "low"]).default("normal"),
    remarks: z.string().trim().max(240).nullable().optional(),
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

  const [ordersRes, resultsRes] = await Promise.all([
    query(
      `SELECT o.*,
              p.patient_code,
              p.full_name AS patient_name,
              p.phone AS patient_phone,
              p.age AS patient_age,
              p.gender AS patient_gender,
              d.name AS doctor_name,
              inv.invoice_number
       FROM accounting_clinic_lab_orders o
       JOIN accounting_clinic_patients p ON p.id = o.patient_id AND p.user_id = o.user_id
       LEFT JOIN accounting_clinic_doctors d ON d.id = o.doctor_id AND d.user_id = o.user_id
       LEFT JOIN accounting_invoices inv ON inv.id = o.invoice_id AND inv.user_id = o.user_id
       WHERE o.user_id = $1
       ORDER BY CASE o.status WHEN 'ordered' THEN 0 WHEN 'sample_collected' THEN 1 WHEN 'processing' THEN 2 WHEN 'ready' THEN 3 ELSE 4 END,
                o.created_at DESC
       LIMIT 100`,
      [authResult.businessId]
    ),
    query(
      `SELECT * FROM accounting_clinic_lab_results WHERE user_id = $1 ORDER BY created_at ASC`,
      [authResult.businessId]
    ),
  ]);

  const resultsByOrder = new Map<string, Array<Record<string, unknown>>>();
  for (const r of resultsRes.rows) {
    const list = resultsByOrder.get(r.lab_order_id) ?? [];
    list.push({ ...r, price: Number(r.price) });
    resultsByOrder.set(r.lab_order_id, list);
  }

  return NextResponse.json({
    success: true,
    orders: ordersRes.rows.map((o) => ({
      ...o,
      order_date: o.order_date instanceof Date ? o.order_date.toISOString().slice(0, 10) : String(o.order_date).slice(0, 10),
      total_amount: Number(o.total_amount),
      results: resultsByOrder.get(o.id) ?? [],
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createLabOrderSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid lab order");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  try {
    const order = await withTransaction(async (client) => {
      const pRes = await client.query<{ id: string; full_name: string }>(
        `SELECT id, full_name FROM accounting_clinic_patients WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [d.patientId, authResult.businessId]
      );
      if (pRes.rows.length === 0) throw new Error("PATIENT_NOT_FOUND");

      const testsRes = await client.query<{
        id: string;
        test_name: string;
        sample_type: string | null;
        normal_range: string | null;
        unit: string | null;
        price: string;
      }>(
        `SELECT id, test_name, sample_type, normal_range, unit, price
         FROM accounting_clinic_tests
         WHERE id = ANY($1::uuid[]) AND user_id = $2`,
        [d.testIds, authResult.businessId]
      );
      if (testsRes.rows.length === 0) throw new Error("No valid tests found");

      const totalAmount = testsRes.rows.reduce((sum, t) => sum + Number(t.price), 0);

      const seqRes = await client.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM accounting_clinic_lab_orders WHERE user_id = $1`,
        [authResult.businessId]
      );
      const orderNumber = `LAB-${String(Number(seqRes.rows[0]?.cnt || "0") + 1).padStart(3, "0")}`;

      const ins = await client.query(
        `INSERT INTO accounting_clinic_lab_orders
           (user_id, order_number, patient_id, doctor_id, visit_id, total_amount, payment_mode, is_paid, status, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ordered', $9)
         RETURNING *`,
        [
          authResult.businessId,
          orderNumber,
          d.patientId,
          d.doctorId ?? null,
          d.visitId ?? null,
          totalAmount,
          d.paymentMode,
          d.isPaid,
          d.notes ?? null,
        ]
      );
      const ord = ins.rows[0];

      for (const t of testsRes.rows) {
        await client.query(
          `INSERT INTO accounting_clinic_lab_results
             (user_id, lab_order_id, test_id, test_name, sample_type, normal_range, unit, price)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            authResult.businessId,
            ord.id,
            t.id,
            t.test_name,
            t.sample_type,
            t.normal_range,
            t.unit,
            Number(t.price),
          ]
        );
      }

      await recordAudit(client, {
        userId: authResult.businessId,
        actor: auditCtx,
        action: "clinic.lab_order_create",
        entityType: "clinic_lab_order",
        entityId: ord.id,
        summary: `Created Lab Order ${orderNumber} for ${pRes.rows[0].full_name} (${testsRes.rows.length} tests)`,
      });

      return ord;
    });

    return NextResponse.json({ success: true, order }, { status: 201 });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "PATIENT_NOT_FOUND") return notFound("Patient not found");
      return badRequest(err.message);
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
  const parsed = patchLabOrderSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid lab update");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  if (d.action === "save_result") {
    const upd = await query(
      `UPDATE accounting_clinic_lab_results
       SET observed_value = $1,
           flag = $2,
           remarks = COALESCE($3, remarks)
       WHERE id = $4 AND user_id = $5
       RETURNING *`,
      [d.observedValue, d.flag, d.remarks ?? null, d.resultId, authResult.businessId]
    );
    if (upd.rows.length === 0) return notFound("Lab test result not found");
    return NextResponse.json({ success: true, result: upd.rows[0] });
  }

  const updated = await withTransaction(async (client) => {
    const exRes = await client.query<{
      id: string;
      order_number: string;
      total_amount: string;
      payment_mode: string | null;
      is_paid: boolean;
      invoice_id: string | null;
      patient_name: string;
      patient_phone: string | null;
    }>(
      `SELECT o.*, p.full_name AS patient_name, p.phone AS patient_phone
       FROM accounting_clinic_lab_orders o
       JOIN accounting_clinic_patients p ON p.id = o.patient_id
       WHERE o.id = $1 AND o.user_id = $2
       LIMIT 1`,
      [d.id, authResult.businessId]
    );
    if (exRes.rows.length === 0) return null;
    const ex = exRes.rows[0];

    const finalPaid = d.isPaid ?? ex.is_paid;
    const finalMode = d.paymentMode ?? ex.payment_mode ?? "Cash";
    const totalAmt = Number(ex.total_amount);
    let invoiceId = ex.invoice_id;

    if ((d.generateInvoice || (finalPaid && d.status === "delivered")) && !invoiceId && totalAmt > 0) {
      const contactRes = await client.query<{ id: string }>(
        `SELECT id FROM accounting_contacts
         WHERE user_id = $1 AND deleted_at IS NULL AND type IN ('customer', 'both')
           AND LOWER(name) = LOWER($2)
         LIMIT 1`,
        [authResult.businessId, ex.patient_name]
      );
      let contactId = contactRes.rows[0]?.id;
      if (!contactId) {
        const newContact = await client.query<{ id: string }>(
          `INSERT INTO accounting_contacts (user_id, type, name, phone)
           VALUES ($1, 'customer', $2, $3)
           RETURNING id`,
          [authResult.businessId, ex.patient_name, ex.patient_phone]
        );
        contactId = newContact.rows[0].id;
      }

      const itemsRes = await client.query<{ test_name: string; price: string }>(
        `SELECT test_name, price FROM accounting_clinic_lab_results WHERE lab_order_id = $1 AND user_id = $2`,
        [ex.id, authResult.businessId]
      );

      const invOut = await createInvoiceInTx(client, {
        userId: authResult.businessId,
        data: {
          contact_id: contactId,
          status: "sent",
          discount: 0,
          discount_type: "flat",
          is_inter_state: false,
          notes: `Diagnostic Lab Order ${ex.order_number} — ${ex.patient_name}`,
          items: itemsRes.rows.map((r) => ({
            description: r.test_name,
            hsn_code: "999316",
            quantity: 1,
            unit_price: Number(r.price),
            gst_rate: 0,
          })),
        },
        audit: auditCtx,
      });

      if (!("error" in invOut)) {
        invoiceId = String(invOut.invoice.id);
        if (finalPaid) {
          await createPaymentInTx(client, {
            userId: authResult.businessId,
            data: {
              direction: "received",
              contact_id: contactId,
              invoice_id: invoiceId,
              amount: totalAmt,
              method: mapPaymentMethod(finalMode),
              notes: `Lab Order Payment (${ex.order_number})`,
            },
            audit: auditCtx,
          });
        }
      }
    }

    const res = await client.query(
      `UPDATE accounting_clinic_lab_orders
       SET status = $1,
           is_paid = COALESCE($2, is_paid),
           payment_mode = COALESCE($3, payment_mode),
           invoice_id = COALESCE($4, invoice_id),
           updated_at = NOW()
       WHERE id = $5 AND user_id = $6
       RETURNING *`,
      [d.status, d.isPaid ?? null, d.paymentMode ?? null, invoiceId, d.id, authResult.businessId]
    );
    return res.rows[0];
  });

  if (!updated) return notFound("Lab order not found");
  return NextResponse.json({ success: true, order: updated });
}
