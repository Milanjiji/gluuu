import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  notFound,
  optionalTrimmedString,
  PAYMENT_METHODS,
  recalculateInvoicePaymentState,
  requireAuthUser,
  round2,
  serializePayment,
  uuidSchema,
} from "@/lib/accounting/helpers";

const updatePaymentSchema = z
  .object({
    direction: z.enum(["received", "paid"]).optional(),
    contact_id: z.string().uuid().nullable().optional(),
    invoice_id: z.string().uuid().nullable().optional(),
    amount: z.number().finite().positive().optional(),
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

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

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

  const txResult = await withTransaction(async (client) => {
    const existingRes = await client.query<{
      id: string;
      invoice_id: string | null;
    }>(
      `SELECT id, invoice_id
       FROM accounting_payments
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [id, userId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      return { error: "Payment not found", status: 404 as const };
    }

    if (d.contact_id) {
      const contactRes = await client.query<{ id: string }>(
        `SELECT id FROM accounting_contacts
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [d.contact_id, userId]
      );
      if (!contactRes.rows[0]) {
        return { error: "Contact not found", status: 404 as const };
      }
    }

    if (d.invoice_id) {
      const invRes = await client.query<{ id: string }>(
        `SELECT id FROM accounting_invoices
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [d.invoice_id, userId]
      );
      if (!invRes.rows[0]) {
        return { error: "Invoice not found", status: 404 as const };
      }
    }

    const sets: string[] = [];
    const params: unknown[] = [id, userId];
    const pushField = (col: string, val: unknown) => {
      params.push(val);
      sets.push(`${col} = $${params.length}`);
    };

    if (d.direction !== undefined) pushField("direction", d.direction);
    if (d.contact_id !== undefined) pushField("contact_id", d.contact_id);
    if (d.invoice_id !== undefined) pushField("invoice_id", d.invoice_id);
    if (d.amount !== undefined) pushField("amount", round2(d.amount));
    if (d.payment_date !== undefined) pushField("payment_date", d.payment_date);
    if (d.method !== undefined) pushField("method", d.method);
    if (d.reference !== undefined) pushField("reference", d.reference);
    if (d.notes !== undefined) pushField("notes", d.notes);
    sets.push("updated_at = NOW()");

    const updatedRes = await client.query(
      `UPDATE accounting_payments
       SET ${sets.join(", ")}
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       RETURNING *`,
      params
    );

    const affectedInvoices = new Set<string>();
    if (existing.invoice_id) affectedInvoices.add(existing.invoice_id);
    if (d.invoice_id) affectedInvoices.add(d.invoice_id);

    for (const invId of affectedInvoices) {
      await recalculateInvoicePaymentState(client, userId, invId);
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

  const deleted = await withTransaction(async (client) => {
    const res = await client.query<{ id: string; invoice_id: string | null }>(
      `UPDATE accounting_payments
       SET deleted_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       RETURNING id, invoice_id`,
      [id, userId]
    );
    const row = res.rows[0];
    if (!row) return false;

    if (row.invoice_id) {
      await recalculateInvoicePaymentState(client, userId, row.invoice_id);
    }
    return true;
  });

  if (!deleted) return notFound("Payment");

  return NextResponse.json({ success: true });
}
