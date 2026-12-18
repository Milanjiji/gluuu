import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  notFound,
  optionalTrimmedString,
  PAYMENT_METHODS,
  requireAuthUser,
  serializePayment,
  uuidSchema,
} from "@/lib/accounting/helpers";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import {
  buildPaymentPosting,
  checkSourceHasReconciledLines,
  RECONCILED_EDIT_WARNING,
  recalculateBillPaymentStatePaise,
  recalculateCreditNoteStatePaise,
  recalculateInvoicePaymentStatePaise,
  recalculateVendorCreditStatePaise,
  repostSource,
  validateCashBankUpiAccount,
} from "@/lib/accounting/postings";

const updatePaymentSchema = z
  .object({
    direction: z.enum(["received", "paid"]).optional(),
    contact_id: z.string().uuid().nullable().optional(),
    invoice_id: z.string().uuid().nullable().optional(),
    bill_id: z.string().uuid().nullable().optional(),
    credit_note_id: z.string().uuid().nullable().optional(),
    vendor_credit_id: z.string().uuid().nullable().optional(),
    amount: z
      .union([z.number().finite().positive(), z.string().trim().min(1)])
      .optional(),
    payment_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "payment_date must be YYYY-MM-DD")
      .optional(),
    method: z.enum(PAYMENT_METHODS).optional(),
    bank_account_id: z.string().uuid().nullable().optional(),
    reference: optionalTrimmedString,
    notes: optionalTrimmedString,
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field is required to update",
  });

function isAfterTomorrow(dateStr: string): boolean {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  return dateStr > tomorrow;
}

export async function GET(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid payment id");

  const res = await query(
    `SELECT * FROM accounting_payments WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1`,
    [id, userId]
  );
  if (!res.rows[0]) return notFound("Payment");

  return NextResponse.json({
    success: true,
    payment: serializePayment(res.rows[0]),
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid payment id");

  const body = await request.json().catch(() => null);
  const parsed = updatePaymentSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid payment update");
  }

  const d = parsed.data;
  let overrideAmountPaise: number | undefined;
  if (d.amount !== undefined) {
    try {
      overrideAmountPaise = toPaise(d.amount);
    } catch (err: unknown) {
      return badRequest(err instanceof Error ? err.message : "Invalid amount");
    }
    if (overrideAmountPaise <= 0) {
      return badRequest("Amount must be greater than 0");
    }
  }

  if (d.payment_date !== undefined && isAfterTomorrow(d.payment_date)) {
    return badRequest("Payment date cannot be in the future (after tomorrow)");
  }

  try {
    const txResult = await withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        direction: "received" | "paid";
        contact_id: string | null;
        invoice_id: string | null;
        bill_id: string | null;
        credit_note_id: string | null;
        vendor_credit_id: string | null;
        amount: string | number;
        payment_date: string;
        method: string;
        bank_account_id: string | null;
        reference: string | null;
      }>(
        `SELECT id, direction, contact_id, invoice_id, bill_id, credit_note_id, vendor_credit_id,
                amount, payment_date::text AS payment_date, method, bank_account_id, reference
         FROM accounting_payments
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        return { error: "Payment not found", status: 404 as const };
      }

      const effectiveDirection = d.direction ?? existing.direction;
      const effectiveInvoiceId =
        d.invoice_id !== undefined ? d.invoice_id : existing.invoice_id;
      const effectiveBillId =
        d.bill_id !== undefined ? d.bill_id : existing.bill_id;
      const effectiveCreditNoteId =
        d.credit_note_id !== undefined ? d.credit_note_id : existing.credit_note_id;
      const effectiveVendorCreditId =
        d.vendor_credit_id !== undefined
          ? d.vendor_credit_id
          : existing.vendor_credit_id;
      const effectiveAmountPaise =
        overrideAmountPaise ?? toPaise(existing.amount);
      const effectiveDate =
        d.payment_date ?? existing.payment_date.slice(0, 10);
      const effectiveMethod = d.method ?? existing.method;
      const effectiveReference =
        d.reference !== undefined ? d.reference : existing.reference;

      const linkedCount =
        (effectiveInvoiceId ? 1 : 0) +
        (effectiveBillId ? 1 : 0) +
        (effectiveCreditNoteId ? 1 : 0) +
        (effectiveVendorCreditId ? 1 : 0);
      if (linkedCount > 1) {
        return {
          error:
            "A payment can link to at most one of invoice, bill, credit note, or vendor credit",
          status: 400 as const,
        };
      }
      if (effectiveDirection === "paid" && (effectiveInvoiceId || effectiveVendorCreditId)) {
        return {
          error: "Paid payments cannot be linked to a customer invoice or vendor credit",
          status: 400 as const,
        };
      }
      if (effectiveDirection === "received" && (effectiveBillId || effectiveCreditNoteId)) {
        return {
          error: "Received payments cannot be linked to a vendor bill or credit note",
          status: 400 as const,
        };
      }

      let effectiveContactId =
        d.contact_id !== undefined ? d.contact_id : existing.contact_id;
      let invoiceNumber: string | null = null;
      let billNumber: string | null = null;
      let creditNoteNumber: string | null = null;
      let vendorCreditNumber: string | null = null;

      if (effectiveInvoiceId) {
        const invRes = await client.query<{
          id: string;
          invoice_number: string;
          contact_id: string;
          status: string;
          total: string | number;
        }>(
          `SELECT id, invoice_number, contact_id, status, total
           FROM accounting_invoices
           WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
           FOR UPDATE`,
          [effectiveInvoiceId, userId]
        );
        const inv = invRes.rows[0];
        if (!inv) {
          return { error: "Invoice not found", status: 404 as const };
        }
        if (inv.status === "draft" || inv.status === "cancelled") {
          return {
            error: `Cannot record payment against a ${inv.status} invoice`,
            status: 400 as const,
          };
        }
        if (d.contact_id && d.contact_id !== inv.contact_id) {
          return {
            error: "Payment contact must match the invoice customer",
            status: 400 as const,
          };
        }
        effectiveContactId = inv.contact_id;
        invoiceNumber = inv.invoice_number;

        const otherPaidRes = await client.query<{ total_paid: string | number }>(
          `SELECT COALESCE(SUM(amount), 0) AS total_paid
           FROM accounting_payments
           WHERE invoice_id = $1 AND user_id = $2 AND id <> $3
             AND direction = 'received' AND deleted_at IS NULL`,
          [inv.id, userId, id]
        );
        const otherPaidPaise = toPaise(otherPaidRes.rows[0]?.total_paid ?? "0");
        const outstandingPaise = toPaise(inv.total) - otherPaidPaise;
        if (effectiveAmountPaise > outstandingPaise) {
          return {
            error: `Payment ₹${fromPaise(effectiveAmountPaise)} exceeds invoice outstanding balance ₹${fromPaise(Math.max(0, outstandingPaise))}`,
            status: 400 as const,
          };
        }
      }

      if (effectiveBillId) {
        const billRes = await client.query<{
          id: string;
          bill_number: string;
          contact_id: string;
          status: string;
          total: string | number;
          credits_applied: string | number;
        }>(
          `SELECT id, bill_number, contact_id, status, total, credits_applied
           FROM accounting_bills
           WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
           FOR UPDATE`,
          [effectiveBillId, userId]
        );
        const bill = billRes.rows[0];
        if (!bill) {
          return { error: "Bill not found", status: 404 as const };
        }
        if (bill.status === "draft" || bill.status === "cancelled") {
          return {
            error: `Cannot record payment against a ${bill.status} bill`,
            status: 400 as const,
          };
        }
        if (d.contact_id && d.contact_id !== bill.contact_id) {
          return {
            error: "Payment contact must match the bill vendor",
            status: 400 as const,
          };
        }
        effectiveContactId = bill.contact_id;
        billNumber = bill.bill_number;

        const otherPaidRes = await client.query<{ total_paid: string | number }>(
          `SELECT COALESCE(SUM(amount), 0) AS total_paid
           FROM accounting_payments
           WHERE bill_id = $1 AND user_id = $2 AND id <> $3
             AND direction = 'paid' AND deleted_at IS NULL`,
          [bill.id, userId, id]
        );
        const otherPaidPaise = toPaise(otherPaidRes.rows[0]?.total_paid ?? "0");
        const creditsAppliedPaise = toPaise(bill.credits_applied ?? "0");
        const outstandingPaise =
          toPaise(bill.total) - otherPaidPaise - creditsAppliedPaise;
        if (effectiveAmountPaise > outstandingPaise) {
          return {
            error: `Payment ₹${fromPaise(effectiveAmountPaise)} exceeds bill outstanding balance ₹${fromPaise(Math.max(0, outstandingPaise))}`,
            status: 400 as const,
          };
        }
      }

      if (effectiveCreditNoteId) {
        const cnRes = await client.query<{
          id: string;
          credit_note_number: string;
          contact_id: string;
          status: string;
          total: string | number;
          amount_applied: string | number;
        }>(
          `SELECT id, credit_note_number, contact_id, status, total, amount_applied
           FROM accounting_credit_notes
           WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
           FOR UPDATE`,
          [effectiveCreditNoteId, userId]
        );
        const cn = cnRes.rows[0];
        if (!cn) {
          return { error: "Credit note not found", status: 404 as const };
        }
        if (cn.status === "draft" || cn.status === "cancelled") {
          return {
            error: `Cannot record refund against a ${cn.status} credit note`,
            status: 400 as const,
          };
        }
        if (d.contact_id && d.contact_id !== cn.contact_id) {
          return {
            error: "Refund contact must match the credit note customer",
            status: 400 as const,
          };
        }
        effectiveContactId = cn.contact_id;
        creditNoteNumber = cn.credit_note_number;

        const otherRefRes = await client.query<{ total_ref: string | number }>(
          `SELECT COALESCE(SUM(amount), 0) AS total_ref
           FROM accounting_payments
           WHERE credit_note_id = $1 AND user_id = $2 AND id <> $3
             AND direction = 'paid' AND deleted_at IS NULL`,
          [cn.id, userId, id]
        );
        const otherRefPaise = toPaise(otherRefRes.rows[0]?.total_ref ?? "0");
        const balancePaise =
          toPaise(cn.total) - toPaise(cn.amount_applied) - otherRefPaise;
        if (effectiveAmountPaise > balancePaise) {
          return {
            error: `Refund ₹${fromPaise(effectiveAmountPaise)} exceeds credit note balance ₹${fromPaise(Math.max(0, balancePaise))}`,
            status: 400 as const,
          };
        }
      }

      if (effectiveVendorCreditId) {
        const vcRes = await client.query<{
          id: string;
          vendor_credit_number: string;
          contact_id: string;
          status: string;
          total: string | number;
          amount_applied: string | number;
        }>(
          `SELECT id, vendor_credit_number, contact_id, status, total, amount_applied
           FROM accounting_vendor_credits
           WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
           FOR UPDATE`,
          [effectiveVendorCreditId, userId]
        );
        const vc = vcRes.rows[0];
        if (!vc) {
          return { error: "Vendor credit not found", status: 404 as const };
        }
        if (vc.status === "draft" || vc.status === "cancelled") {
          return {
            error: `Cannot record refund against a ${vc.status} vendor credit`,
            status: 400 as const,
          };
        }
        if (d.contact_id && d.contact_id !== vc.contact_id) {
          return {
            error: "Refund contact must match the vendor credit vendor",
            status: 400 as const,
          };
        }
        effectiveContactId = vc.contact_id;
        vendorCreditNumber = vc.vendor_credit_number;

        const otherRefRes = await client.query<{ total_ref: string | number }>(
          `SELECT COALESCE(SUM(amount), 0) AS total_ref
           FROM accounting_payments
           WHERE vendor_credit_id = $1 AND user_id = $2 AND id <> $3
             AND direction = 'received' AND deleted_at IS NULL`,
          [vc.id, userId, id]
        );
        const otherRefPaise = toPaise(otherRefRes.rows[0]?.total_ref ?? "0");
        const balancePaise =
          toPaise(vc.total) - toPaise(vc.amount_applied) - otherRefPaise;
        if (effectiveAmountPaise > balancePaise) {
          return {
            error: `Refund ₹${fromPaise(effectiveAmountPaise)} exceeds vendor credit balance ₹${fromPaise(Math.max(0, balancePaise))}`,
            status: 400 as const,
          };
        }
      }

      if (!effectiveContactId) {
        return { error: "Contact is required for a payment", status: 400 as const };
      }

      const contactRes = await client.query<{
        id: string;
        name: string;
        type: string;
      }>(
        `SELECT id, name, type FROM accounting_contacts
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [effectiveContactId, userId]
      );
      const contact = contactRes.rows[0];
      if (!contact) {
        return { error: "Contact not found", status: 404 as const };
      }
      if (effectiveDirection === "paid" && !effectiveCreditNoteId && contact.type === "customer") {
        return {
          error: "Paid payments can only be recorded for vendors",
          status: 400 as const,
        };
      }
      if (effectiveCreditNoteId && contact.type === "vendor") {
        return {
          error: "Credit note refunds can only be recorded for customers",
          status: 400 as const,
        };
      }
      if (effectiveVendorCreditId && contact.type === "customer") {
        return {
          error: "Vendor credit refunds can only be recorded for vendors",
          status: 400 as const,
        };
      }

      const effectiveBankAccountId =
        d.bank_account_id !== undefined ? d.bank_account_id : existing.bank_account_id;
      if (effectiveBankAccountId) {
        const bankCheck = await validateCashBankUpiAccount(client, {
          userId,
          accountId: effectiveBankAccountId,
        });
        if ("error" in bankCheck) return bankCheck;
      }

      const hadReconciled = await checkSourceHasReconciledLines(client, {
        userId,
        sourceType: "payment",
        sourceId: id,
      });

      const updatedRes = await client.query(
        `UPDATE accounting_payments
         SET direction = $3,
             contact_id = $4,
             invoice_id = $5,
             bill_id = $6,
             credit_note_id = $7,
             vendor_credit_id = $8,
             amount = $9,
             payment_date = $10::date,
             method = $11,
             bank_account_id = $12,
             reference = $13,
             notes = COALESCE($14, notes),
             updated_at = NOW()
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         RETURNING *`,
        [
          id,
          userId,
          effectiveDirection,
          effectiveContactId,
          effectiveInvoiceId ?? null,
          effectiveBillId ?? null,
          effectiveCreditNoteId ?? null,
          effectiveVendorCreditId ?? null,
          fromPaise(effectiveAmountPaise),
          effectiveDate,
          effectiveMethod,
          effectiveBankAccountId ?? null,
          effectiveReference ?? null,
          d.notes !== undefined ? d.notes : null,
        ]
      );

      const posting = buildPaymentPosting({
        direction: effectiveDirection,
        paymentDate: effectiveDate,
        amountPaise: effectiveAmountPaise,
        method: effectiveMethod,
        bankAccountId: effectiveBankAccountId ?? null,
        contactId: effectiveContactId,
        contactName: contact.name,
        invoiceNumber,
        billNumber,
        creditNoteNumber,
        vendorCreditNumber,
        reference: effectiveReference ?? null,
        createdBy: actorId,
      });

      await repostSource(client, {
        userId,
        sourceType: "payment",
        sourceId: id,
        newPosting: posting,
        reversalDate: effectiveDate,
      });

      const affectedInvoices = new Set<string>();
      if (existing.invoice_id) affectedInvoices.add(existing.invoice_id);
      if (effectiveInvoiceId) affectedInvoices.add(effectiveInvoiceId);

      for (const invId of affectedInvoices) {
        await recalculateInvoicePaymentStatePaise(client, userId, invId);
      }

      const affectedBills = new Set<string>();
      if (existing.bill_id) affectedBills.add(existing.bill_id);
      if (effectiveBillId) affectedBills.add(effectiveBillId);

      for (const billId of affectedBills) {
        await recalculateBillPaymentStatePaise(client, userId, billId);
      }

      const affectedCreditNotes = new Set<string>();
      if (existing.credit_note_id) affectedCreditNotes.add(existing.credit_note_id);
      if (effectiveCreditNoteId) affectedCreditNotes.add(effectiveCreditNoteId);

      for (const cnId of affectedCreditNotes) {
        await recalculateCreditNoteStatePaise(client, userId, cnId);
      }

      const affectedVendorCredits = new Set<string>();
      if (existing.vendor_credit_id) {
        affectedVendorCredits.add(existing.vendor_credit_id);
      }
      if (effectiveVendorCreditId) {
        affectedVendorCredits.add(effectiveVendorCreditId);
      }

      for (const vcId of affectedVendorCredits) {
        await recalculateVendorCreditStatePaise(client, userId, vcId);
      }

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "payment.update", entityType: "payment", entityId: id, entityLabel: id, before: { ...existing }, after: { ...updatedRes.rows[0] }, related: { ledger_entry_ids: [] } });
      return {
        payment: serializePayment(updatedRes.rows[0]),
        warnings: hadReconciled ? [RECONCILED_EDIT_WARNING] : [],
      };
    });

    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json({
      success: true,
      payment: txResult.payment,
      warnings: txResult.warnings,
    });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
      await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'payment', entityLabel: id, reason: 'Blocked save in locked period (payment)' });
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof LedgerImbalanceError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
    if (err instanceof LedgerValidationError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.statusCode }
      );
    }
    throw err;
  }
}

export async function DELETE(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid payment id");

  try {
    const deleted = await withTransaction(async (client) => {
      const res = await client.query<{
        id: string;
        invoice_id: string | null;
        bill_id: string | null;
        credit_note_id: string | null;
        vendor_credit_id: string | null;
        payment_date: string;
      }>(
        `UPDATE accounting_payments
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         RETURNING id, invoice_id, bill_id, credit_note_id, vendor_credit_id, payment_date::text AS payment_date`,
        [id, userId]
      );
      const row = res.rows[0];
      if (!row) return false;

      const hadReconciled = await checkSourceHasReconciledLines(client, {
        userId,
        sourceType: "payment",
        sourceId: id,
      });

      await repostSource(client, {
        userId,
        sourceType: "payment",
        sourceId: id,
        newPosting: null,
        reversalDate: row.payment_date.slice(0, 10),
      });

      if (row.invoice_id) {
        await recalculateInvoicePaymentStatePaise(client, userId, row.invoice_id);
      }
      if (row.bill_id) {
        await recalculateBillPaymentStatePaise(client, userId, row.bill_id);
      }
      if (row.credit_note_id) {
        await recalculateCreditNoteStatePaise(client, userId, row.credit_note_id);
      }
      if (row.vendor_credit_id) {
        await recalculateVendorCreditStatePaise(client, userId, row.vendor_credit_id);
      }
      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "payment.delete", entityType: "payment", entityId: id, before: { ...row }, summary: `Payment ${id} deleted` });
      return { found: true as const, hadReconciled };
    });

    if (!deleted) return notFound("Payment");

    return NextResponse.json({
      success: true,
      warnings: deleted.hadReconciled ? [RECONCILED_EDIT_WARNING] : [],
    });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
      await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'payment', entityLabel: id, reason: 'Blocked save in locked period (payment)' });
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof LedgerValidationError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.statusCode }
      );
    }
    throw err;
  }
}
