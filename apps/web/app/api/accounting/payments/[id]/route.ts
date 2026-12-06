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
  recalculateInvoicePaymentStatePaise,
  repostSource,
} from "@/lib/accounting/postings";

const updatePaymentSchema = z
  .object({
    direction: z.enum(["received", "paid"]).optional(),
    contact_id: z.string().uuid().nullable().optional(),
    invoice_id: z.string().uuid().nullable().optional(),
    amount: z
      .union([z.number().finite().positive(), z.string().trim().min(1)])
      .optional(),
    payment_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "payment_date must be YYYY-MM-DD")
      .optional(),
    method: z.enum(PAYMENT_METHODS).optional(),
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

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"]);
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
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"]);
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
        amount: string | number;
        payment_date: string;
        method: string;
        reference: string | null;
      }>(
        `SELECT id, direction, contact_id, invoice_id, amount,
                payment_date::text AS payment_date, method, reference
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
      const effectiveAmountPaise =
        overrideAmountPaise ?? toPaise(existing.amount);
      const effectiveDate =
        d.payment_date ?? existing.payment_date.slice(0, 10);
      const effectiveMethod = d.method ?? existing.method;
      const effectiveReference =
        d.reference !== undefined ? d.reference : existing.reference;

      if (effectiveDirection === "paid" && effectiveInvoiceId) {
        return {
          error: "Paid payments cannot be linked to a customer invoice",
          status: 400 as const,
        };
      }

      let effectiveContactId =
        d.contact_id !== undefined ? d.contact_id : existing.contact_id;
      let invoiceNumber: string | null = null;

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
      if (effectiveDirection === "paid" && contact.type === "customer") {
        return {
          error: "Paid payments can only be recorded for vendors",
          status: 400 as const,
        };
      }

      const updatedRes = await client.query(
        `UPDATE accounting_payments
         SET direction = $3,
             contact_id = $4,
             invoice_id = $5,
             amount = $6,
             payment_date = $7::date,
             method = $8,
             reference = $9,
             notes = COALESCE($10, notes),
             updated_at = NOW()
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         RETURNING *`,
        [
          id,
          userId,
          effectiveDirection,
          effectiveContactId,
          effectiveInvoiceId ?? null,
          fromPaise(effectiveAmountPaise),
          effectiveDate,
          effectiveMethod,
          effectiveReference ?? null,
          d.notes !== undefined ? d.notes : null,
        ]
      );

      const posting = buildPaymentPosting({
        direction: effectiveDirection,
        paymentDate: effectiveDate,
        amountPaise: effectiveAmountPaise,
        method: effectiveMethod,
        contactId: effectiveContactId,
        contactName: contact.name,
        invoiceNumber,
        reference: effectiveReference ?? null,
        createdBy: userId,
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

      return { payment: serializePayment(updatedRes.rows[0]) };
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
    });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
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

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid payment id");

  try {
    const deleted = await withTransaction(async (client) => {
      const res = await client.query<{
        id: string;
        invoice_id: string | null;
        payment_date: string;
      }>(
        `UPDATE accounting_payments
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         RETURNING id, invoice_id, payment_date::text AS payment_date`,
        [id, userId]
      );
      const row = res.rows[0];
      if (!row) return false;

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
      return true;
    });

    if (!deleted) return notFound("Payment");

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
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
