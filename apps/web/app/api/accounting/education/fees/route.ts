import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { createInvoiceInTx } from "@/lib/accounting/invoices";
import { createPaymentInTx } from "@/lib/accounting/payments";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createFeeSchema = z.object({
  studentId: uuidSchema,
  termLabel: z.string().trim().min(1, "Term / fee description is required").max(120),
  amount: z.number().min(1, "Amount must be greater than 0").max(10000000),
  paymentMode: z.string().trim().max(40).default("UPI"),
  paidDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  generateInvoice: z.boolean().default(true),
  notes: z.string().trim().max(400).nullable().optional(),
});

function mapPaymentMethod(mode: string): "cash" | "upi" | "card" | "bank_transfer" | "cheque" | "other" {
  const m = mode.toLowerCase();
  if (m === "cash") return "cash";
  if (m === "upi") return "upi";
  if (m === "card") return "card";
  if (m === "cheque") return "cheque";
  if (m.includes("bank")) return "bank_transfer";
  return "other";
}

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT r.*,
            s.roll_number,
            s.full_name AS student_name,
            s.batch_name,
            s.guardian_name,
            inv.invoice_number
     FROM accounting_edu_fee_receipts r
     JOIN accounting_edu_students s ON s.id = r.student_id AND s.user_id = r.user_id
     LEFT JOIN accounting_invoices inv ON inv.id = r.invoice_id AND inv.user_id = r.user_id
     WHERE r.user_id = $1
     ORDER BY r.paid_date DESC, r.created_at DESC
     LIMIT 200`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    receipts: res.rows.map((r) => ({
      ...r,
      paid_date:
        r.paid_date instanceof Date ? r.paid_date.toISOString().slice(0, 10) : String(r.paid_date).slice(0, 10),
      amount: Number(r.amount),
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createFeeSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid fee receipt");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  try {
    const receipt = await withTransaction(async (client) => {
      const sRes = await client.query<{
        id: string;
        roll_number: string;
        full_name: string;
        batch_name: string;
        phone: string | null;
      }>(
        `SELECT id, roll_number, full_name, batch_name, phone
         FROM accounting_edu_students
         WHERE id = $1 AND user_id = $2
         LIMIT 1`,
        [d.studentId, authResult.businessId]
      );
      if (sRes.rows.length === 0) throw new Error("STUDENT_NOT_FOUND");
      const st = sRes.rows[0];

      const seqRes = await client.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM accounting_edu_fee_receipts WHERE user_id = $1`,
        [authResult.businessId]
      );
      const receiptNumber = `FEE-${String(Number(seqRes.rows[0]?.cnt || "0") + 1).padStart(3, "0")}`;

      let invoiceId: string | null = null;
      if (d.generateInvoice) {
        const contactRes = await client.query<{ id: string }>(
          `SELECT id FROM accounting_contacts
           WHERE user_id = $1 AND deleted_at IS NULL AND type IN ('customer', 'both')
             AND LOWER(name) = LOWER($2)
           LIMIT 1`,
          [authResult.businessId, st.full_name]
        );
        let contactId = contactRes.rows[0]?.id;
        if (!contactId) {
          const nc = await client.query<{ id: string }>(
            `INSERT INTO accounting_contacts (user_id, type, name, phone) VALUES ($1, 'customer', $2, $3) RETURNING id`,
            [authResult.businessId, st.full_name, st.phone]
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
            notes: `Student Fee ${receiptNumber} — ${st.roll_number} (${st.batch_name})`,
            items: [
              {
                description: `${d.termLabel} — ${st.full_name} (${st.roll_number})`,
                hsn_code: "999293",
                quantity: 1,
                unit_price: d.amount,
                gst_rate: 0,
              },
            ],
          },
          audit: auditCtx,
        });

        if (!("error" in invOut)) {
          invoiceId = String(invOut.invoice.id);
          await createPaymentInTx(client, {
            userId: authResult.businessId,
            data: {
              direction: "received",
              contact_id: contactId,
              invoice_id: invoiceId,
              amount: d.amount,
              method: mapPaymentMethod(d.paymentMode),
              notes: `Fee Receipt ${receiptNumber}`,
            },
            audit: auditCtx,
          });
        }
      }

      const ins = await client.query(
        `INSERT INTO accounting_edu_fee_receipts
           (user_id, receipt_number, student_id, term_label, amount, payment_mode, paid_date, invoice_id, notes)
         VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7::date, CURRENT_DATE), $8, $9)
         RETURNING *`,
        [
          authResult.businessId,
          receiptNumber,
          d.studentId,
          d.termLabel,
          d.amount,
          d.paymentMode,
          d.paidDate ?? null,
          invoiceId,
          d.notes ?? null,
        ]
      );

      await recordAudit(client, {
        userId: authResult.businessId,
        actor: auditCtx,
        action: "education.fee_collect",
        entityType: "edu_fee_receipt",
        entityId: ins.rows[0].id,
        summary: `Collected ₹${d.amount} (${receiptNumber}) from ${st.full_name}`,
      });

      return ins.rows[0];
    });

    return NextResponse.json({ success: true, receipt }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "STUDENT_NOT_FOUND") {
      return notFound("Student not found");
    }
    throw err;
  }
}
