import type { PoolClient } from "pg";
import { serializePayment } from "@/lib/accounting/helpers";
import { postEntry } from "@/lib/accounting/ledger";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import {
  buildPaymentPosting,
  checkSourceHasReconciledLines,
  isAfterTomorrow,
  recalculateBillPaymentStatePaise,
  recalculateCreditNoteStatePaise,
  recalculateInvoicePaymentStatePaise,
  recalculateVendorCreditStatePaise,
  repostSource,
  validateCashBankUpiAccount,
} from "@/lib/accounting/postings";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";

export interface CreatePaymentTxInput {
  direction: "received" | "paid";
  contact_id?: string | null;
  invoice_id?: string | null;
  bill_id?: string | null;
  credit_note_id?: string | null;
  vendor_credit_id?: string | null;
  amount: number | string;
  payment_date?: string;
  method: "cash" | "upi" | "bank_transfer" | "card" | "cheque" | "other";
  bank_account_id?: string | null;
  reference?: string | null;
  notes?: string | null;
  pos_session_id?: string | null;
}

export type CreatePaymentTxResult =
  | { payment: ReturnType<typeof serializePayment> & { id: string }; entryId: string }
  | { error: string; status: 400 | 404 };

export async function createPaymentInTx(
  client: PoolClient,
  params: {
    userId: string;
    data: CreatePaymentTxInput;
    afterWriteHook?: (client: PoolClient, paymentId: string) => Promise<void>;
    audit?: AuditContext | null;
  }
): Promise<CreatePaymentTxResult> {
  const { userId, data: d, afterWriteHook, audit = null } = params;

  let amountPaise: number;
  try {
    amountPaise = toPaise(d.amount);
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : "Invalid amount",
      status: 400,
    };
  }
  if (amountPaise <= 0) {
    return { error: "Amount must be greater than 0", status: 400 };
  }

  const now = new Date();
  const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
  const paymentDate = d.payment_date || localToday;
  if (isAfterTomorrow(paymentDate)) {
    return {
      error: "Payment date cannot be in the future (after tomorrow)",
      status: 400,
    };
  }

  const linkedCount =
    (d.invoice_id ? 1 : 0) +
    (d.bill_id ? 1 : 0) +
    (d.credit_note_id ? 1 : 0) +
    (d.vendor_credit_id ? 1 : 0);
  if (linkedCount > 1) {
    return {
      error:
        "A payment can link to at most one of invoice, bill, credit note, or vendor credit",
      status: 400,
    };
  }
  if (d.direction === "paid" && (d.invoice_id || d.vendor_credit_id)) {
    return {
      error: "Paid payments cannot be linked to a customer invoice or vendor credit",
      status: 400,
    };
  }
  if (d.direction === "received" && (d.bill_id || d.credit_note_id)) {
    return {
      error: "Received payments cannot be linked to a vendor bill or credit note",
      status: 400,
    };
  }

  if (d.bank_account_id) {
    const bankCheck = await validateCashBankUpiAccount(client, {
      userId,
      accountId: d.bank_account_id,
    });
    if ("error" in bankCheck) return bankCheck;
  }

  let contactId = d.contact_id ?? null;
  let invoiceNumber: string | null = null;
  let billNumber: string | null = null;
  let creditNoteNumber: string | null = null;
  let vendorCreditNumber: string | null = null;

  if (d.invoice_id) {
    const invRes = await client.query<{
      id: string;
      invoice_number: string;
      contact_id: string;
      status: string;
      total: string | number;
      credits_applied: string | number;
    }>(
      `SELECT id, invoice_number, contact_id, status, total, credits_applied
       FROM accounting_invoices
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [d.invoice_id, userId]
    );
    const inv = invRes.rows[0];
    if (!inv) return { error: "Invoice not found", status: 404 };
    if (inv.status === "draft" || inv.status === "cancelled") {
      return {
        error: `Cannot record payment against a ${inv.status} invoice`,
        status: 400,
      };
    }
    if (contactId && contactId !== inv.contact_id) {
      return {
        error: "Payment contact must match the invoice customer",
        status: 400,
      };
    }
    contactId = inv.contact_id;
    invoiceNumber = inv.invoice_number;

    const paidRes = await client.query<{ total_paid: string | number }>(
      `SELECT COALESCE(SUM(amount), 0) AS total_paid
       FROM accounting_payments
       WHERE invoice_id = $1 AND user_id = $2 AND direction = 'received' AND deleted_at IS NULL`,
      [inv.id, userId]
    );
    const alreadyPaidPaise = toPaise(paidRes.rows[0]?.total_paid ?? "0");
    const creditsAppliedPaise = toPaise(inv.credits_applied ?? "0");
    const invTotalPaise = toPaise(inv.total);
    const outstandingPaise = invTotalPaise - alreadyPaidPaise - creditsAppliedPaise;
    if (amountPaise > outstandingPaise) {
      return {
        error: `Payment ₹${fromPaise(amountPaise)} exceeds invoice outstanding balance ₹${fromPaise(Math.max(0, outstandingPaise))}`,
        status: 400,
      };
    }
  }

  if (d.bill_id) {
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
      [d.bill_id, userId]
    );
    const bill = billRes.rows[0];
    if (!bill) return { error: "Bill not found", status: 404 };
    if (bill.status === "draft" || bill.status === "cancelled") {
      return {
        error: `Cannot record payment against a ${bill.status} bill`,
        status: 400,
      };
    }
    if (contactId && contactId !== bill.contact_id) {
      return {
        error: "Payment contact must match the bill vendor",
        status: 400,
      };
    }
    contactId = bill.contact_id;
    billNumber = bill.bill_number;

    const paidRes = await client.query<{ total_paid: string | number }>(
      `SELECT COALESCE(SUM(amount), 0) AS total_paid
       FROM accounting_payments
       WHERE bill_id = $1 AND user_id = $2 AND direction = 'paid' AND deleted_at IS NULL`,
      [bill.id, userId]
    );
    const alreadyPaidPaise = toPaise(paidRes.rows[0]?.total_paid ?? "0");
    const creditsAppliedPaise = toPaise(bill.credits_applied ?? "0");
    const billTotalPaise = toPaise(bill.total);
    const outstandingPaise = billTotalPaise - alreadyPaidPaise - creditsAppliedPaise;
    if (amountPaise > outstandingPaise) {
      return {
        error: `Payment ₹${fromPaise(amountPaise)} exceeds bill outstanding balance ₹${fromPaise(Math.max(0, outstandingPaise))}`,
        status: 400,
      };
    }
  }

  if (d.credit_note_id) {
    const cnRes = await client.query<{
      id: string;
      credit_note_number: string;
      contact_id: string;
      status: string;
      total: string | number;
      amount_applied: string | number;
      amount_refunded: string | number;
    }>(
      `SELECT id, credit_note_number, contact_id, status,
              total, amount_applied, amount_refunded
       FROM accounting_credit_notes
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [d.credit_note_id, userId]
    );
    const cn = cnRes.rows[0];
    if (!cn) return { error: "Credit note not found", status: 404 };
    if (cn.status !== "open") {
      return {
        error: `Cannot record refund against a ${cn.status} credit note`,
        status: 400,
      };
    }
    if (contactId && contactId !== cn.contact_id) {
      return {
        error: "Refund contact must match the credit note customer",
        status: 400,
      };
    }
    contactId = cn.contact_id;
    creditNoteNumber = cn.credit_note_number;

    const balancePaise =
      toPaise(cn.total) - toPaise(cn.amount_applied) - toPaise(cn.amount_refunded);
    if (amountPaise > balancePaise) {
      return {
        error: `Refund ₹${fromPaise(amountPaise)} exceeds credit note balance ₹${fromPaise(Math.max(0, balancePaise))}`,
        status: 400,
      };
    }
  }

  if (d.vendor_credit_id) {
    const vcRes = await client.query<{
      id: string;
      vendor_credit_number: string;
      contact_id: string;
      status: string;
      total: string | number;
      amount_applied: string | number;
      amount_refunded: string | number;
    }>(
      `SELECT id, vendor_credit_number, contact_id, status,
              total, amount_applied, amount_refunded
       FROM accounting_vendor_credits
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [d.vendor_credit_id, userId]
    );
    const vc = vcRes.rows[0];
    if (!vc) return { error: "Vendor credit not found", status: 404 };
    if (vc.status !== "open") {
      return {
        error: `Cannot record refund against a ${vc.status} vendor credit`,
        status: 400,
      };
    }
    if (contactId && contactId !== vc.contact_id) {
      return {
        error: "Refund contact must match the vendor credit vendor",
        status: 400,
      };
    }
    contactId = vc.contact_id;
    vendorCreditNumber = vc.vendor_credit_number;

    const balancePaise =
      toPaise(vc.total) - toPaise(vc.amount_applied) - toPaise(vc.amount_refunded);
    if (amountPaise > balancePaise) {
      return {
        error: `Refund ₹${fromPaise(amountPaise)} exceeds vendor credit balance ₹${fromPaise(Math.max(0, balancePaise))}`,
        status: 400,
      };
    }
  }

  if (!contactId) {
    return { error: "Contact is required for a payment", status: 400 };
  }

  const contactRes = await client.query<{
    id: string;
    name: string;
    type: string;
  }>(
    `SELECT id, name, type FROM accounting_contacts
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [contactId, userId]
  );
  const contact = contactRes.rows[0];
  if (!contact) return { error: "Contact not found", status: 404 };
  if (d.direction === "paid" && !d.credit_note_id && contact.type === "customer") {
    return { error: "Paid payments can only be recorded for vendors", status: 400 };
  }
  if (d.credit_note_id && contact.type === "vendor") {
    return {
      error: "Credit note refunds can only be recorded for customers",
      status: 400,
    };
  }
  if (d.vendor_credit_id && contact.type === "customer") {
    return {
      error: "Vendor credit refunds can only be recorded for vendors",
      status: 400,
    };
  }

  const res = await client.query<{ id: string; [key: string]: unknown }>(
    `INSERT INTO accounting_payments (
       user_id, direction, contact_id, invoice_id, bill_id, credit_note_id, vendor_credit_id,
       amount, payment_date, method, bank_account_id, reference, notes, pos_session_id
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::date, $10, $11, $12, $13, $14)
     RETURNING *`,
    [
      userId,
      d.direction,
      contactId,
      d.invoice_id ?? null,
      d.bill_id ?? null,
      d.credit_note_id ?? null,
      d.vendor_credit_id ?? null,
      fromPaise(amountPaise),
      paymentDate,
      d.method,
      d.bank_account_id ?? null,
      d.reference ?? null,
      d.notes ?? null,
      d.pos_session_id ?? null,
    ]
  );
  const payment = res.rows[0];

  const posting = buildPaymentPosting({
    direction: d.direction,
    paymentDate,
    amountPaise,
    method: d.method,
    bankAccountId: d.bank_account_id ?? null,
    contactId,
    contactName: contact.name,
    invoiceNumber,
    billNumber,
    creditNoteNumber,
    vendorCreditNumber,
    reference: d.reference ?? null,
    createdBy: audit ? audit.actorUserId : userId,
  });

  const entryId = await postEntry(client, {
    ...posting,
    userId,
    sourceType: "payment",
    sourceId: payment.id,
  });

  if (d.invoice_id) {
    await recalculateInvoicePaymentStatePaise(client, userId, d.invoice_id);
  }
  if (d.bill_id) {
    await recalculateBillPaymentStatePaise(client, userId, d.bill_id);
  }
  if (d.credit_note_id) {
    await recalculateCreditNoteStatePaise(client, userId, d.credit_note_id);
  }
  if (d.vendor_credit_id) {
    await recalculateVendorCreditStatePaise(client, userId, d.vendor_credit_id);
  }

  await recordAudit(client, {
    userId, actor: audit,
    action: "payment.create", entityType: "payment", entityId: payment.id,
    entityLabel: `${d.direction === "received" ? "Receipt" : "Payment"} ${fromPaise(amountPaise)} to ${contact.name}`,
    summary: `${d.direction === "received" ? "Payment received" : "Payment made"} of Rs ${fromPaise(amountPaise)} for ${contact.name}`,
    after: { ...payment },
    related: { ledger_entry_ids: [entryId], contact_id: contactId, invoice_id: d.invoice_id ?? null, bill_id: d.bill_id ?? null, credit_note_id: d.credit_note_id ?? null, vendor_credit_id: d.vendor_credit_id ?? null },
  });

  if (afterWriteHook) {
    await afterWriteHook(client, payment.id);
  }

  return {
    payment: {
      ...serializePayment({
        ...payment,
        contact_name: contact.name,
        invoice_number: invoiceNumber,
        bill_number: billNumber,
        credit_note_number: creditNoteNumber,
        vendor_credit_number: vendorCreditNumber,
      }),
      id: payment.id,
    },
    entryId,
  };
}

export async function deletePaymentInTx(
  client: PoolClient,
  params: {
    userId: string;
    paymentId: string;
    audit?: AuditContext | null;
  }
): Promise<{ found: false } | { found: true; hadReconciled: boolean }> {
  const { userId, paymentId, audit = null } = params;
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
    [paymentId, userId]
  );
  const row = res.rows[0];
  if (!row) return { found: false };

  const hadReconciled = await checkSourceHasReconciledLines(client, {
    userId,
    sourceType: "payment",
    sourceId: paymentId,
  });

  await repostSource(client, {
    userId,
    sourceType: "payment",
    sourceId: paymentId,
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

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "payment.delete",
    entityType: "payment",
    entityId: paymentId,
    before: { ...row },
    summary: `Payment ${paymentId} deleted`,
  });

  return { found: true, hadReconciled };
}
