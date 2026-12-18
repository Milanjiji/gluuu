import { NextResponse } from "next/server";
import { z } from "zod";
import {
  badRequest,
  requireAuthUser,
  serializeCreditNote,
  serializeInvoice,
  uuidSchema } from "@/lib/accounting/helpers";
import { fromPaise, fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  isAfterTomorrow,
  recalculateCreditNoteStatePaise,
  recalculateInvoicePaymentStatePaise,
} from "@/lib/accounting/postings";
import { localTodayIso } from "@/lib/accounting/stock";
import { withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";

const allocationSchema = z.object({
  invoice_id: z.string().uuid("Valid invoice_id is required"),
  amount: z.number().finite().positive("Amount must be greater than 0"),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD")
    .optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid credit note id");

  const body = await request.json().catch(() => null);
  const parsed = allocationSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid allocation payload");
  }

  const d = parsed.data;
  const allocDate = d.date || localTodayIso();
  if (isAfterTomorrow(allocDate)) {
    return badRequest("Allocation date cannot be in the future (after tomorrow)");
  }

  const amountPaise = toPaise(d.amount);
  if (amountPaise <= 0) {
    return badRequest("Allocation amount must be greater than 0");
  }

  const txResult = await withTransaction(async (client) => {
    const cnRes = await client.query<{
      id: string;
      contact_id: string;
      status: string;
      total: string;
      amount_applied: string;
      amount_refunded: string;
    }>(
      `SELECT id, contact_id, status,
              total::text AS total,
              amount_applied::text AS amount_applied,
              amount_refunded::text AS amount_refunded
       FROM accounting_credit_notes
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [id, userId]
    );
    const cn = cnRes.rows[0];
    if (!cn) return { error: "Credit note not found", status: 404 as const };

    if (cn.status !== "open") {
      return {
        error: "Only open credit notes can be applied to invoices",
        status: 400 as const,
      };
    }

    const cnBalancePaise =
      toPaise(cn.total) - toPaise(cn.amount_applied) - toPaise(cn.amount_refunded);
    if (amountPaise > cnBalancePaise) {
      return {
        error: `Allocation amount (₹${fromPaise(amountPaise)}) exceeds credit note balance (₹${fromPaise(Math.max(0, cnBalancePaise))})`,
        status: 400 as const,
      };
    }

    const invRes = await client.query<{
      id: string;
      invoice_number: string;
      contact_id: string;
      status: string;
      total: string;
      amount_paid: string;
      credits_applied: string;
    }>(
      `SELECT id, invoice_number, contact_id, status,
              total::text AS total,
              amount_paid::text AS amount_paid,
              credits_applied::text AS credits_applied
       FROM accounting_invoices
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [d.invoice_id, userId]
    );
    const inv = invRes.rows[0];
    if (!inv) return { error: "Invoice not found", status: 404 as const };

    if (inv.contact_id !== cn.contact_id) {
      return {
        error: "Invoice customer must match credit note customer",
        status: 400 as const,
      };
    }
    if (inv.status !== "sent" && inv.status !== "partially_paid") {
      return {
        error: `Cannot apply credit to a ${inv.status} invoice`,
        status: 400 as const,
      };
    }

    const invDuePaise =
      toPaise(inv.total) - toPaise(inv.amount_paid) - toPaise(inv.credits_applied);
    if (amountPaise > invDuePaise) {
      return {
        error: `Allocation amount (₹${fromPaise(amountPaise)}) exceeds invoice amount due (₹${fromPaise(Math.max(0, invDuePaise))})`,
        status: 400 as const,
      };
    }

    const insRes = await client.query<{
      id: string;
      invoice_id: string;
      amount: string;
      allocation_date: string;
      created_at: string;
    }>(
      `INSERT INTO accounting_credit_note_allocations (
         user_id, credit_note_id, invoice_id, amount, allocation_date
       )
       VALUES ($1, $2, $3, $4::numeric, $5::date)
       RETURNING id, invoice_id, amount::text AS amount, allocation_date::text AS allocation_date, created_at`,
      [userId, id, d.invoice_id, fromPaise(amountPaise), allocDate]
    );

    await recalculateCreditNoteStatePaise(client, userId, id);
    await recalculateInvoicePaymentStatePaise(client, userId, d.invoice_id);

    const [updatedCn, updatedInv] = await Promise.all([
      client.query(
        `SELECT cn.*, c.name AS contact_name, c.gstin AS contact_gstin, inv.invoice_number
         FROM accounting_credit_notes cn
         LEFT JOIN accounting_contacts c ON c.id = cn.contact_id
         LEFT JOIN accounting_invoices inv ON inv.id = cn.invoice_id
         WHERE cn.id = $1 AND cn.user_id = $2 LIMIT 1`,
        [id, userId]
      ),
      client.query(
        `SELECT * FROM accounting_invoices WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [d.invoice_id, userId]
      ),
    ]);

    await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "credit_note.allocate", entityType: "credit_note", entityId: id, entityLabel: inv.invoice_number, summary: `Credit applied to ${inv.invoice_number}`, after: { ...insRes.rows[0] }, related: { invoice_id: d.invoice_id } });
    return {
      allocation: {
        ...insRes.rows[0],
        invoice_number: inv.invoice_number,
        amount: fromPaiseNumber(toPaise(insRes.rows[0].amount)),
      },
      credit_note: serializeCreditNote(updatedCn.rows[0]),
      invoice: serializeInvoice(updatedInv.rows[0]),
    };
  });

  if ("error" in txResult) {
    return NextResponse.json(
      { success: false, error: txResult.error },
      { status: txResult.status }
    );
  }

  return NextResponse.json(
    {
      success: true,
      allocation: txResult.allocation,
      credit_note: txResult.credit_note,
      invoice: txResult.invoice,
    },
    { status: 201 }
  );
}
