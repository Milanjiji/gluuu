import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  optionalTrimmedString,
  parsePagination,
  PAYMENT_METHODS,
  recalculateInvoicePaymentState,
  requireAuthUser,
  round2,
  serializePayment,
  uuidSchema,
} from "@/lib/accounting/helpers";

const createPaymentSchema = z.object({
  direction: z.enum(["received", "paid"]),
  contact_id: z.string().uuid().nullable().optional(),
  invoice_id: z.string().uuid().nullable().optional(),
  amount: z.number().finite().positive("Amount must be greater than 0"),
  payment_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "payment_date must be YYYY-MM-DD")
    .optional(),
  method: z.enum(PAYMENT_METHODS).optional().default("upi"),
  reference: optionalTrimmedString,
  notes: optionalTrimmedString,
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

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

  const txResult = await withTransaction(async (client) => {
    let contactId = d.contact_id ?? null;

    if (contactId) {
      const contactRes = await client.query<{ id: string }>(
        `SELECT id FROM accounting_contacts
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [contactId, userId]
      );
      if (!contactRes.rows[0]) {
        return { error: "Contact not found", status: 404 as const };
      }
    }

    if (d.invoice_id) {
      const invRes = await client.query<{ id: string; contact_id: string }>(
        `SELECT id, contact_id FROM accounting_invoices
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [d.invoice_id, userId]
      );
      if (!invRes.rows[0]) {
        return { error: "Invoice not found", status: 404 as const };
      }
      if (!contactId) {
        contactId = invRes.rows[0].contact_id;
      }
    }

    const res = await client.query(
      `INSERT INTO accounting_payments (
         user_id, direction, contact_id, invoice_id, amount,
         payment_date, method, reference, notes
       )
       VALUES ($1, $2, $3, $4, $5, COALESCE($6::date, CURRENT_DATE), $7, $8, $9)
       RETURNING *`,
      [
        userId,
        d.direction,
        contactId,
        d.invoice_id ?? null,
        round2(d.amount),
        d.payment_date ?? null,
        d.method,
        d.reference ?? null,
        d.notes ?? null,
      ]
    );

    if (d.invoice_id) {
      await recalculateInvoicePaymentState(client, userId, d.invoice_id);
    }

    return { payment: serializePayment(res.rows[0]) };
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
}
