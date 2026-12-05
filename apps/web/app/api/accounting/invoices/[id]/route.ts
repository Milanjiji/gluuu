import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  computeInvoiceTotals,
  notFound,
  optionalTrimmedString,
  recalculateInvoicePaymentState,
  requireAuthUser,
  serializeInvoice,
  serializeInvoiceItem,
  toNum,
  uuidSchema,
} from "@/lib/accounting/helpers";

const invoiceLineSchema = z.object({
  item_id: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1).max(500),
  quantity: z.number().finite().positive(),
  unit_price: z.number().finite().min(0),
  gst_rate: z.number().finite().min(0).max(100),
});

const updateInvoiceSchema = z
  .object({
    contact_id: z.string().uuid().optional(),
    issue_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "issue_date must be YYYY-MM-DD")
      .optional(),
    due_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "due_date must be YYYY-MM-DD")
      .nullable()
      .optional(),
    discount: z.number().finite().min(0).optional(),
    discount_type: z.enum(["flat", "percent"]).optional(),
    is_inter_state: z.boolean().optional(),
    notes: optionalTrimmedString,
    terms: optionalTrimmedString,
    items: z.array(invoiceLineSchema).min(1).optional(),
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid invoice id");

  const [invRes, itemsRes] = await Promise.all([
    query(
      `SELECT i.*, c.name AS contact_name, c.gstin AS contact_gstin
       FROM accounting_invoices i
       LEFT JOIN accounting_contacts c ON c.id = i.contact_id
       WHERE i.id = $1 AND i.user_id = $2 AND i.deleted_at IS NULL
       LIMIT 1`,
      [id, userId]
    ),
    query(
      `SELECT * FROM accounting_invoice_items
       WHERE invoice_id = $1 AND deleted_at IS NULL
       ORDER BY created_at ASC`,
      [id]
    ),
  ]);

  if (!invRes.rows[0]) return notFound("Invoice");

  return NextResponse.json({
    success: true,
    invoice: serializeInvoice(invRes.rows[0]),
    items: itemsRes.rows.map(serializeInvoiceItem),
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid invoice id");

  const body = await request.json().catch(() => null);
  const parsed = updateInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid invoice update");
  }

  const d = parsed.data;

  const txResult = await withTransaction(async (client) => {
    const existingRes = await client.query<{
      id: string;
      discount: string | number;
      discount_type: "flat" | "percent";
    }>(
      `SELECT id, discount, discount_type
       FROM accounting_invoices
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [id, userId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      return { error: "Invoice not found", status: 404 as const };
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

    const effectiveDiscount =
      d.discount !== undefined ? d.discount : toNum(existing.discount);
    const effectiveDiscountType =
      d.discount_type !== undefined ? d.discount_type : existing.discount_type;

    let itemsToCompute = d.items;
    if (!itemsToCompute && (d.discount !== undefined || d.discount_type !== undefined)) {
      const currLinesRes = await client.query<{
        item_id: string | null;
        description: string;
        quantity: string | number;
        unit_price: string | number;
        gst_rate: string | number;
      }>(
        `SELECT item_id, description, quantity, unit_price, gst_rate
         FROM accounting_invoice_items
         WHERE invoice_id = $1 AND deleted_at IS NULL`,
        [id]
      );
      itemsToCompute = currLinesRes.rows.map((r) => ({
        item_id: r.item_id,
        description: r.description,
        quantity: toNum(r.quantity),
        unit_price: toNum(r.unit_price),
        gst_rate: toNum(r.gst_rate),
      }));
    }

    const sets: string[] = [];
    const params: unknown[] = [id, userId];
    const pushField = (col: string, val: unknown) => {
      params.push(val);
      sets.push(`${col} = $${params.length}`);
    };

    if (d.contact_id !== undefined) pushField("contact_id", d.contact_id);
    if (d.issue_date !== undefined) pushField("issue_date", d.issue_date);
    if (d.due_date !== undefined) pushField("due_date", d.due_date);
    if (d.is_inter_state !== undefined) pushField("is_inter_state", d.is_inter_state);
    if (d.notes !== undefined) pushField("notes", d.notes);
    if (d.terms !== undefined) pushField("terms", d.terms);

    if (itemsToCompute) {
      const computed = computeInvoiceTotals(
        itemsToCompute,
        effectiveDiscount,
        effectiveDiscountType
      );
      pushField("subtotal", computed.subtotal);
      pushField("discount", computed.discount);
      pushField("discount_type", effectiveDiscountType);
      pushField("tax_total", computed.tax_total);
      pushField("total", computed.total);

      if (d.items) {
        const itemIds = Array.from(
          new Set(computed.items.map((i) => i.item_id).filter(Boolean) as string[])
        );
        if (itemIds.length > 0) {
          const itemsRes = await client.query<{ id: string }>(
            `SELECT id FROM accounting_items
             WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
            [itemIds, userId]
          );
          if (itemsRes.rows.length !== itemIds.length) {
            return { error: "One or more referenced items not found", status: 400 as const };
          }
        }

        await client.query(
          `UPDATE accounting_invoice_items
           SET deleted_at = NOW(), updated_at = NOW()
           WHERE invoice_id = $1 AND deleted_at IS NULL`,
          [id]
        );

        for (const line of computed.items) {
          await client.query(
            `INSERT INTO accounting_invoice_items (
               invoice_id, item_id, description, quantity, unit_price,
               gst_rate, line_total, tax_amount
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
              id,
              line.item_id,
              line.description,
              line.quantity,
              line.unit_price,
              line.gst_rate,
              line.line_total,
              line.tax_amount,
            ]
          );
        }
      }
    }

    sets.push("updated_at = NOW()");

    await client.query(
      `UPDATE accounting_invoices
       SET ${sets.join(", ")}
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
      params
    );

    await recalculateInvoicePaymentState(client, userId, id);

    const [updatedInv, updatedItems] = await Promise.all([
      client.query(
        `SELECT * FROM accounting_invoices WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [id, userId]
      ),
      client.query(
        `SELECT * FROM accounting_invoice_items
         WHERE invoice_id = $1 AND deleted_at IS NULL
         ORDER BY created_at ASC`,
        [id]
      ),
    ]);

    return {
      invoice: serializeInvoice(updatedInv.rows[0]),
      items: updatedItems.rows.map(serializeInvoiceItem),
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
    invoice: txResult.invoice,
    items: txResult.items,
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid invoice id");

  const deleted = await withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE accounting_invoices
       SET deleted_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       RETURNING id`,
      [id, userId]
    );
    if (!res.rows[0]) return false;

    await client.query(
      `UPDATE accounting_invoice_items
       SET deleted_at = NOW(), updated_at = NOW()
       WHERE invoice_id = $1 AND deleted_at IS NULL`,
      [id]
    );
    return true;
  });

  if (!deleted) return notFound("Invoice");

  return NextResponse.json({ success: true });
}
