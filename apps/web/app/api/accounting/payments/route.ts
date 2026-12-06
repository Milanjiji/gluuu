import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  optionalTrimmedString,
  parsePagination,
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
  postEntry,
  recalculateInvoicePaymentStatePaise,
} from "@/lib/accounting/postings";

const createPaymentSchema = z.object({
  direction: z.enum(["received", "paid"]),
  contact_id: z.string().uuid().nullable().optional(),
  invoice_id: z.string().uuid().nullable().optional(),
  amount: z.union([z.number().finite().positive(), z.string().trim().min(1)]),
  payment_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "payment_date must be YYYY-MM-DD")
    .optional(),
  method: z.enum(PAYMENT_METHODS).optional().default("upi"),
  reference: optionalTrimmedString,
  notes: optionalTrimmedString,
});

function isAfterTomorrow(dateStr: string): boolean {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  return dateStr > tomorrow;
}

export async function GET(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);
  const direction = url.searchParams.get("direction")?.trim() || "";
  const contactId = url.searchParams.get("contact_id")?.trim() || "";
  const search = url.searchParams.get("search")?.trim() || "";

  const conditions = ["p.user_id = $1", "p.deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (direction && ["received", "paid"].includes(direction)) {
    params.push(direction);
    conditions.push(`p.direction = $${params.length}`);
  }

  if (contactId) {
    if (!uuidSchema.safeParse(contactId).success) {
      return badRequest("Invalid contact_id filter");
    }
    params.push(contactId);
    conditions.push(`p.contact_id = $${params.length}`);
  }

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(COALESCE(p.reference, '') ILIKE $${idx} OR COALESCE(p.notes, '') ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx})`
    );
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total
       FROM accounting_payments p
       LEFT JOIN accounting_contacts c ON c.id = p.contact_id
       WHERE ${where}`,
      params
    ),
    query(
      `SELECT p.*, c.name AS contact_name
       FROM accounting_payments p
       LEFT JOIN accounting_contacts c ON c.id = p.contact_id
       WHERE ${where}
       ORDER BY p.payment_date DESC, p.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);

  return NextResponse.json({
    success: true,
    payments: listRes.rows.map(serializePayment),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid payment data");
  }

  const d = parsed.data;
  let amountPaise: number;
  try {
    amountPaise = toPaise(d.amount);
  } catch (err: unknown) {
    return badRequest(err instanceof Error ? err.message : "Invalid amount");
  }
  if (amountPaise <= 0) {
    return badRequest("Amount must be greater than 0");
  }

  const paymentDate = d.payment_date || new Date().toISOString().slice(0, 10);
  if (isAfterTomorrow(paymentDate)) {
    return badRequest("Payment date cannot be in the future (after tomorrow)");
  }

  if (d.direction === "paid" && d.invoice_id) {
    return badRequest("Paid payments cannot be linked to a customer invoice");
  }

  try {
    const txResult = await withTransaction(async (client) => {
      let contactId = d.contact_id ?? null;
      let invoiceNumber: string | null = null;

      if (d.invoice_id) {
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
          [d.invoice_id, userId]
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
        if (contactId && contactId !== inv.contact_id) {
          return {
            error: "Payment contact must match the invoice customer",
            status: 400 as const,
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
        const invTotalPaise = toPaise(inv.total);
        const outstandingPaise = invTotalPaise - alreadyPaidPaise;
        if (amountPaise > outstandingPaise) {
          return {
            error: `Payment ₹${fromPaise(amountPaise)} exceeds invoice outstanding balance ₹${fromPaise(Math.max(0, outstandingPaise))}`,
            status: 400 as const,
          };
        }
      }

      if (!contactId) {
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
        [contactId, userId]
      );
      const contact = contactRes.rows[0];
      if (!contact) {
        return { error: "Contact not found", status: 404 as const };
      }
      if (d.direction === "paid" && contact.type === "customer") {
        return {
          error: "Paid payments can only be recorded for vendors",
          status: 400 as const,
        };
      }

      const res = await client.query<{ id: string; [key: string]: unknown }>(
        `INSERT INTO accounting_payments (
           user_id, direction, contact_id, invoice_id, amount,
           payment_date, method, reference, notes
         )
         VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8, $9)
         RETURNING *`,
        [
          userId,
          d.direction,
          contactId,
          d.invoice_id ?? null,
          fromPaise(amountPaise),
          paymentDate,
          d.method,
          d.reference ?? null,
          d.notes ?? null,
        ]
      );
      const payment = res.rows[0];

      const posting = buildPaymentPosting({
        direction: d.direction,
        paymentDate,
        amountPaise,
        method: d.method,
        contactId,
        contactName: contact.name,
        invoiceNumber,
        reference: d.reference ?? null,
        createdBy: userId,
      });

      await postEntry(client, {
        ...posting,
        userId,
        sourceType: "payment",
        sourceId: payment.id,
      });

      if (d.invoice_id) {
        await recalculateInvoicePaymentStatePaise(client, userId, d.invoice_id);
      }

      return { payment: serializePayment(payment) };
    });

    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json(
      { success: true, payment: txResult.payment },
      { status: 201 }
    );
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
