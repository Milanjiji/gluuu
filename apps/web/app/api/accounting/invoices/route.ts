import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  computeInvoiceTotals,
  INVOICE_STATUSES,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser,
  serializeInvoice,
  serializeInvoiceItem,
  uuidSchema,
} from "@/lib/accounting/helpers";

const invoiceLineSchema = z.object({
  item_id: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1, "Item description is required").max(500),
  quantity: z.number().finite().positive("Quantity must be greater than 0"),
  unit_price: z.number().finite().min(0, "Unit price cannot be negative"),
  gst_rate: z.number().finite().min(0).max(100),
});

const createInvoiceSchema = z.object({
  contact_id: z.string().uuid("Valid contact_id is required"),
  status: z.enum(["draft", "sent"]).optional().default("draft"),
  issue_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "issue_date must be YYYY-MM-DD")
    .optional(),
  due_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "due_date must be YYYY-MM-DD")
    .nullable()
    .optional(),
  discount: z.number().finite().min(0).optional().default(0),
  discount_type: z.enum(["flat", "percent"]).optional().default("flat"),
  is_inter_state: z.boolean().optional().default(false),
  notes: optionalTrimmedString,
  terms: optionalTrimmedString,
  items: z
    .array(invoiceLineSchema)
    .min(1, "Invoice must have at least one line item"),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);
  const status = url.searchParams.get("status")?.trim() || "";
  const contactId = url.searchParams.get("contact_id")?.trim() || "";
  const from = url.searchParams.get("from")?.trim() || "";
  const to = url.searchParams.get("to")?.trim() || "";
  const search = url.searchParams.get("search")?.trim() || "";

  const conditions = ["i.user_id = $1", "i.deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (
    status &&
    (INVOICE_STATUSES as readonly string[]).includes(status)
  ) {
    params.push(status);
    conditions.push(`i.status = $${params.length}`);
  }

  if (contactId) {
    if (!uuidSchema.safeParse(contactId).success) {
      return badRequest("Invalid contact_id filter");
    }
    params.push(contactId);
    conditions.push(`i.contact_id = $${params.length}`);
  }

  if (from) {
    params.push(from);
    conditions.push(`i.issue_date >= $${params.length}::date`);
  }

  if (to) {
    params.push(to);
    conditions.push(`i.issue_date <= $${params.length}::date`);
  }

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(i.invoice_number ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx})`
    );
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total
       FROM accounting_invoices i
       LEFT JOIN accounting_contacts c ON c.id = i.contact_id
       WHERE ${where}`,
      params
    ),
    query(
      `SELECT i.*, c.name AS contact_name
       FROM accounting_invoices i
       LEFT JOIN accounting_contacts c ON c.id = i.contact_id
       WHERE ${where}
       ORDER BY i.issue_date DESC, i.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);

  return NextResponse.json({
    success: true,
    invoices: listRes.rows.map(serializeInvoice),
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
  const parsed = createInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid invoice data");
  }

  const d = parsed.data;
  const computed = computeInvoiceTotals(d.items, d.discount, d.discount_type);

  const txResult = await withTransaction(async (client) => {
    // Verify contact belongs to user
    const contactRes = await client.query<{ id: string }>(
      `SELECT id FROM accounting_contacts
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       LIMIT 1`,
      [d.contact_id, userId]
    );
    if (!contactRes.rows[0]) {
      return { error: "Contact not found", status: 404 as const };
    }

    // Verify any referenced item_id belongs to user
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

    // Ensure settings row exists, then lock it FOR UPDATE for atomic numbering
    await client.query(
      `INSERT INTO accounting_settings (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );

    const settingsRes = await client.query<{
      invoice_prefix: string;
      invoice_next_number: number;
    }>(
      `SELECT invoice_prefix, invoice_next_number
       FROM accounting_settings
       WHERE user_id = $1
       FOR UPDATE`,
      [userId]
    );

    const settings = settingsRes.rows[0];
    const invoiceNumber = `${settings.invoice_prefix}${settings.invoice_next_number}`;

    await client.query(
      `UPDATE accounting_settings
       SET invoice_next_number = invoice_next_number + 1, updated_at = NOW()
       WHERE user_id = $1`,
      [userId]
    );

    const invRes = await client.query(
      `INSERT INTO accounting_invoices (
         user_id, contact_id, invoice_number, status, issue_date, due_date,
         subtotal, discount, discount_type, tax_total, total, amount_paid,
         is_inter_state, notes, terms
       )
       VALUES (
         $1, $2, $3, $4, COALESCE($5::date, CURRENT_DATE), $6::date,
         $7, $8, $9, $10, $11, 0,
         $12, $13, $14
       )
       RETURNING *`,
      [
        userId,
        d.contact_id,
        invoiceNumber,
        d.status,
        d.issue_date ?? null,
        d.due_date ?? null,
        computed.subtotal,
        computed.discount,
        d.discount_type,
        computed.tax_total,
        computed.total,
        d.is_inter_state,
        d.notes ?? null,
        d.terms ?? null,
      ]
    );

    const invoice = invRes.rows[0];
    const insertedItems: Record<string, unknown>[] = [];

    for (const line of computed.items) {
      const lineRes = await client.query(
        `INSERT INTO accounting_invoice_items (
           invoice_id, item_id, description, quantity, unit_price,
           gst_rate, line_total, tax_amount
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          invoice.id,
          line.item_id,
          line.description,
          line.quantity,
          line.unit_price,
          line.gst_rate,
          line.line_total,
          line.tax_amount,
        ]
      );
      insertedItems.push(lineRes.rows[0]);
    }

    return {
      invoice: serializeInvoice(invoice),
      items: insertedItems.map(serializeInvoiceItem),
    };
  });

  if ("error" in txResult) {
    return NextResponse.json(
      { success: false, error: txResult.error },
      { status: txResult.status }
    );
  }

  return NextResponse.json(
    { success: true, invoice: txResult.invoice, items: txResult.items },
    { status: 201 }
  );
}
