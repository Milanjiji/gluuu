import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { createInvoiceInTx } from "@/lib/accounting/invoices";
import { createPaymentInTx } from "@/lib/accounting/payments";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createVisitSchema = z.object({
  patientId: uuidSchema,
  doctorId: uuidSchema.nullable().optional(),
  visitDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  complaints: z.string().trim().max(500).nullable().optional(),
  vitals: z.string().trim().max(200).nullable().optional(),
  consultationFee: z.number().min(0).max(1000000).default(300),
  paymentMode: z.string().trim().max(40).default("Cash"),
  isPaid: z.boolean().default(false),
});

const patchVisitSchema = z.object({
  id: uuidSchema,
  status: z.enum(["waiting", "in_consultation", "completed", "cancelled"]).optional(),
  vitals: z.string().trim().max(200).nullable().optional(),
  diagnosis: z.string().trim().max(1000).nullable().optional(),
  prescription: z.string().trim().max(2000).nullable().optional(),
  followUpDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  consultationFee: z.number().min(0).max(1000000).optional(),
  paymentMode: z.string().trim().max(40).optional(),
  isPaid: z.boolean().optional(),
  generateInvoice: z.boolean().optional(),
});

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

  const res = await query(
    `SELECT v.*,
            p.patient_code,
            p.full_name AS patient_name,
            p.phone AS patient_phone,
            p.age AS patient_age,
            p.gender AS patient_gender,
            p.allergies AS patient_allergies,
            d.name AS doctor_name,
            d.specialization AS doctor_specialization,
            inv.invoice_number
     FROM accounting_clinic_visits v
     JOIN accounting_clinic_patients p ON p.id = v.patient_id AND p.user_id = v.user_id
     LEFT JOIN accounting_clinic_doctors d ON d.id = v.doctor_id AND d.user_id = v.user_id
     LEFT JOIN accounting_invoices inv ON inv.id = v.invoice_id AND inv.user_id = v.user_id
     WHERE v.user_id = $1
     ORDER BY CASE v.status WHEN 'waiting' THEN 0 WHEN 'in_consultation' THEN 1 WHEN 'completed' THEN 2 ELSE 3 END,
              v.visit_date DESC,
              v.created_at DESC
     LIMIT 150`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    visits: res.rows.map((v) => ({
      ...v,
      visit_date: v.visit_date instanceof Date ? v.visit_date.toISOString().slice(0, 10) : String(v.visit_date).slice(0, 10),
      follow_up_date: v.follow_up_date
        ? v.follow_up_date instanceof Date
          ? v.follow_up_date.toISOString().slice(0, 10)
          : String(v.follow_up_date).slice(0, 10)
        : null,
      consultation_fee: Number(v.consultation_fee),
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createVisitSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid visit payload");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  try {
    const visit = await withTransaction(async (client) => {
      const pRes = await client.query<{ id: string; full_name: string; phone: string | null }>(
        `SELECT id, full_name, phone FROM accounting_clinic_patients WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [d.patientId, authResult.businessId]
      );
      if (pRes.rows.length === 0) throw new Error("PATIENT_NOT_FOUND");
      const patient = pRes.rows[0];

      const seqRes = await client.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM accounting_clinic_visits WHERE user_id = $1`,
        [authResult.businessId]
      );
      const visitNumber = `OPD-${String(Number(seqRes.rows[0]?.cnt || "0") + 1).padStart(3, "0")}`;

      const ins = await client.query(
        `INSERT INTO accounting_clinic_visits
           (user_id, visit_number, patient_id, doctor_id, visit_date, complaints, vitals, consultation_fee, payment_mode, is_paid, status)
         VALUES ($1, $2, $3, $4, COALESCE($5::date, CURRENT_DATE), $6, $7, $8, $9, $10, 'waiting')
         RETURNING *`,
        [
          authResult.businessId,
          visitNumber,
          d.patientId,
          d.doctorId ?? null,
          d.visitDate ?? null,
          d.complaints ?? null,
          d.vitals ?? null,
          d.consultationFee,
          d.paymentMode,
          d.isPaid,
        ]
      );

      await recordAudit(client, {
        userId: authResult.businessId,
        actor: auditCtx,
        action: "clinic.visit_create",
        entityType: "clinic_visit",
        entityId: ins.rows[0].id,
        summary: `Created OPD Visit ${visitNumber} for ${patient.full_name}`,
      });

      return ins.rows[0];
    });

    return NextResponse.json({ success: true, visit }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "PATIENT_NOT_FOUND") {
      return notFound("Patient not found");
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
  const parsed = patchVisitSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid visit update");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const updated = await withTransaction(async (client) => {
    const existingRes = await client.query<{
      id: string;
      visit_number: string;
      patient_id: string;
      consultation_fee: string;
      payment_mode: string | null;
      is_paid: boolean;
      invoice_id: string | null;
      patient_name: string;
      patient_phone: string | null;
      doctor_name: string | null;
    }>(
      `SELECT v.*, p.full_name AS patient_name, p.phone AS patient_phone, doc.name AS doctor_name
       FROM accounting_clinic_visits v
       JOIN accounting_clinic_patients p ON p.id = v.patient_id
       LEFT JOIN accounting_clinic_doctors doc ON doc.id = v.doctor_id
       WHERE v.id = $1 AND v.user_id = $2
       LIMIT 1`,
      [d.id, authResult.businessId]
    );
    if (existingRes.rows.length === 0) return null;
    const ex = existingRes.rows[0];

    const finalFee = d.consultationFee ?? Number(ex.consultation_fee);
    const finalPaid = d.isPaid ?? ex.is_paid;
    const finalMode = d.paymentMode ?? ex.payment_mode ?? "Cash";
    let invoiceId = ex.invoice_id;

    if ((d.generateInvoice || (d.status === "completed" && finalPaid)) && !invoiceId && finalFee > 0) {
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

      const invOut = await createInvoiceInTx(client, {
        userId: authResult.businessId,
        data: {
          contact_id: contactId,
          status: "sent",
          discount: 0,
          discount_type: "flat",
          is_inter_state: false,
          notes: `OPD Consultation ${ex.visit_number}${ex.doctor_name ? ` — Dr. ${ex.doctor_name}` : ""}`,
          items: [
            {
              description: `OPD Consultation (${ex.visit_number})${ex.doctor_name ? ` — Dr. ${ex.doctor_name}` : ""}`,
              hsn_code: "999312",
              quantity: 1,
              unit_price: finalFee,
              gst_rate: 0,
            },
          ],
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
              amount: finalFee,
              method: mapPaymentMethod(finalMode),
              notes: `OPD Consultation Fee (${ex.visit_number})`,
            },
            audit: auditCtx,
          });
        }
      }
    }

    const res = await client.query(
      `UPDATE accounting_clinic_visits
       SET status = COALESCE($1, status),
           vitals = COALESCE($2, vitals),
           diagnosis = COALESCE($3, diagnosis),
           prescription = COALESCE($4, prescription),
           follow_up_date = COALESCE($5::date, follow_up_date),
           consultation_fee = COALESCE($6, consultation_fee),
           payment_mode = COALESCE($7, payment_mode),
           is_paid = COALESCE($8, is_paid),
           invoice_id = COALESCE($9, invoice_id),
           updated_at = NOW()
       WHERE id = $10 AND user_id = $11
       RETURNING *`,
      [
        d.status ?? null,
        d.vitals === undefined ? null : d.vitals,
        d.diagnosis === undefined ? null : d.diagnosis,
        d.prescription === undefined ? null : d.prescription,
        d.followUpDate ?? null,
        d.consultationFee ?? null,
        d.paymentMode ?? null,
        d.isPaid ?? null,
        invoiceId,
        d.id,
        authResult.businessId,
      ]
    );

    return res.rows[0];
  });

  if (!updated) return notFound("Visit not found");
  return NextResponse.json({ success: true, visit: updated });
}
