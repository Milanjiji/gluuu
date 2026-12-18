import { NextResponse } from "next/server";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser,
  uuidSchema } from "@/lib/accounting/helpers";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import {
  addCalendarDays,
  ESTIMATE_STATUSES,
  getLocalTodayIso,
  serializeEstimate,
  serializeEstimateItem,
} from "@/lib/accounting/estimates";

const estimateLineSchema = z.object({
  item_id: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1, "Item description is required").max(500),
  quantity: z.number().finite().positive("Quantity must be greater than 0"),
  unit_price: z.number().finite().min(0, "Unit price cannot be negative"),
  gst_rate: z.number().finite().min(0).max(100),
  hsn_code: optionalTrimmedString,
});

const createEstimateSchema = z.object({
  contact_id: z.string().uuid("Valid contact_id is required"),
  status: z.enum(["draft", "sent"]).optional().default("draft"),
  estimate_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "estimate_date must be YYYY-MM-DD")
    .optional(),
  valid_until: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "valid_until must be YYYY-MM-DD")
    .nullable()
    .optional(),
  reference: optionalTrimmedString,
  subject: optionalTrimmedString,
  discount: z.number().finite().min(0).optional().default(0),
  discount_type: z.enum(["flat", "percent"]).optional().default("flat"),
  is_inter_state: z.boolean().optional().default(false),
  place_of_supply: optionalTrimmedString,
  terms: optionalTrimmedString,
  notes: optionalTrimmedString,
  items: z
    .array(estimateLineSchema)
    .min(1, "Estimate must have at least one line item"),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);
  const status = url.searchParams.get("status")?.trim() || "";
  const contactId = url.searchParams.get("contactId")?.trim() || url.searchParams.get("contact_id")?.trim() || "";
  const from = url.searchParams.get("from")?.trim() || "";
  const to = url.searchParams.get("to")?.trim() || "";
  const q = url.searchParams.get("q")?.trim() || url.searchParams.get("search")?.trim() || "";
  const expired = url.searchParams.get("expired")?.trim() || "";

  const todayIso = getLocalTodayIso();
  const conditions = ["e.user_id = $1", "e.deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (status && (ESTIMATE_STATUSES as readonly string[]).includes(status)) {
    params.push(status);
    conditions.push(`e.status = $${params.length}`);
  }

  if (contactId) {
    if (!uuidSchema.safeParse(contactId).success) {
      return badRequest("Invalid contactId filter");
    }
    params.push(contactId);
    conditions.push(`e.contact_id = $${params.length}`);
  }

  if (from) {
    params.push(from);
    conditions.push(`e.estimate_date >= $${params.length}::date`);
  }

  if (to) {
    params.push(to);
    conditions.push(`e.estimate_date <= $${params.length}::date`);
  }

  if (q) {
    params.push(`%${q}%`);
    const idx = params.length;
    conditions.push(
      `(e.estimate_number ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx} OR COALESCE(e.subject, '') ILIKE $${idx} OR COALESCE(e.reference, '') ILIKE $${idx})`
    );
  }

  if (expired === "true") {
    params.push(todayIso);
    conditions.push(
      `e.status IN ('draft','sent') AND e.valid_until IS NOT NULL AND e.valid_until < $${params.length}::date`
    );
  } else if (expired === "false") {
    params.push(todayIso);
    conditions.push(
      `NOT (e.status IN ('draft','sent') AND e.valid_until IS NOT NULL AND e.valid_until < $${params.length}::date)`
    );
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total
       FROM accounting_estimates e
       LEFT JOIN accounting_contacts c ON c.id = e.contact_id
       WHERE ${where}`,
      params
    ),
    query(
      `SELECT e.*,
              c.name AS contact_name,
              inv.invoice_number AS converted_invoice_number
       FROM accounting_estimates e
       LEFT JOIN accounting_contacts c ON c.id = e.contact_id
       LEFT JOIN accounting_invoices inv ON inv.id = e.converted_invoice_id AND inv.deleted_at IS NULL
       WHERE ${where}
       ORDER BY e.estimate_date DESC, e.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);

  return NextResponse.json({
    success: true,
    estimates: listRes.rows.map((r) => serializeEstimate(r, todayIso)),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createEstimateSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid estimate data");
  }

  const d = parsed.data;
  const todayIso = getLocalTodayIso();
  const maxDateIso = addCalendarDays(todayIso, 1);
  const estimateDate = d.estimate_date || todayIso;

  if (estimateDate > maxDateIso) {
    return badRequest("Estimate date cannot be later than tomorrow");
  }

  // Note: Accounting lock date does NOT apply to estimates because estimates are
  // non-posting sales quotes and never create ledger entries or stock movements.
  const computed = computeInvoicePaise({
    items: d.items,
    discount: d.discount,
    discount_type: d.discount_type,
    is_inter_state: d.is_inter_state,
  });

  const txResult = await withTransaction(async (client) => {
    const contactRes = await client.query<{
      id: string;
      name: string;
      type: string;
      gstin: string | null;
      is_active: boolean;
    }>(
      `SELECT id, name, type, gstin, is_active
       FROM accounting_contacts
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       LIMIT 1`,
      [d.contact_id, userId]
    );
    const contact = contactRes.rows[0];
    if (!contact) {
      return { error: "Contact not found", status: 404 as const };
    }
    if (!contact.is_active) {
      return { error: "Selected customer is inactive", status: 400 as const };
    }
    if (contact.type !== "customer" && contact.type !== "both") {
      return { error: "Estimates require a customer contact", status: 400 as const };
    }

    const itemIds = Array.from(
      new Set(computed.items.map((i) => i.item_id).filter(Boolean) as string[])
    );
    const itemHsnMap = new Map<string, string | null>();
    if (itemIds.length > 0) {
      const itemsRes = await client.query<{
        id: string;
        hsn_code: string | null;
        is_active: boolean;
      }>(
        `SELECT id, hsn_code, is_active
         FROM accounting_items
         WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
        [itemIds, userId]
      );
      if (itemsRes.rows.length !== itemIds.length) {
        return { error: "One or more referenced items not found", status: 400 as const };
      }
      for (const r of itemsRes.rows) {
        if (!r.is_active) {
          return { error: "One or more referenced items are inactive", status: 400 as const };
        }
        itemHsnMap.set(r.id, r.hsn_code);
      }
    }

    await client.query(
      `INSERT INTO accounting_settings (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );

    const settingsRes = await client.query<{
      estimate_prefix: string;
      estimate_next_number: number;
      estimate_validity_days: number;
      estimate_default_terms: string | null;
      business_state: string | null;
    }>(
      `SELECT estimate_prefix, estimate_next_number, estimate_validity_days,
              estimate_default_terms, business_state
       FROM accounting_settings
       WHERE user_id = $1
       FOR UPDATE`,
      [userId]
    );
    const settings = settingsRes.rows[0];
    const estimateNumber = `${settings.estimate_prefix}${settings.estimate_next_number}`;
    const validUntil =
      d.valid_until !== undefined
        ? d.valid_until
        : addCalendarDays(estimateDate, settings.estimate_validity_days || 15);

    if (validUntil && validUntil < estimateDate) {
      return {
        error: "valid_until must be on or after estimate_date",
        status: 400 as const,
      };
    }

    const placeOfSupply = d.place_of_supply ?? settings.business_state ?? null;
    const terms =
      d.terms !== undefined ? d.terms : (settings.estimate_default_terms ?? null);

    await client.query(
      `UPDATE accounting_settings
       SET estimate_next_number = estimate_next_number + 1, updated_at = NOW()
       WHERE user_id = $1`,
      [userId]
    );

    const estRes = await client.query<{ id: string; [key: string]: unknown }>(
      `INSERT INTO accounting_estimates (
         user_id, contact_id, estimate_number, status, estimate_date, valid_until,
         reference, subject, place_of_supply, customer_gstin_snapshot, is_inter_state,
         subtotal, discount, discount_type, taxable_total,
         cgst_total, sgst_total, igst_total, tax_total, total, terms, notes
       )
       VALUES (
         $1, $2, $3, $4, $5::date, $6::date,
         $7, $8, $9, $10, $11,
         $12, $13, $14, $15,
         $16, $17, $18, $19, $20, $21, $22
       )
       RETURNING *`,
      [
        userId,
        d.contact_id,
        estimateNumber,
        d.status,
        estimateDate,
        validUntil,
        d.reference ?? null,
        d.subject ?? null,
        placeOfSupply,
        contact.gstin ?? null,
        d.is_inter_state,
        computed.subtotal,
        computed.discount,
        d.discount_type,
        computed.taxable_total,
        computed.cgst_total,
        computed.sgst_total,
        computed.igst_total,
        computed.tax_total,
        computed.total,
        terms,
        d.notes ?? null,
      ]
    );

    const estimate = estRes.rows[0];
    const insertedItems: Record<string, unknown>[] = [];

    for (let idx = 0; idx < computed.items.length; idx += 1) {
      const line = computed.items[idx];
      const hsn =
        line.hsn_code ??
        (line.item_id ? itemHsnMap.get(line.item_id) ?? null : null);
      const lineRes = await client.query(
        `INSERT INTO accounting_estimate_items (
           estimate_id, item_id, description, hsn_code, quantity, unit_price,
           gst_rate, taxable_value, cgst_amount, sgst_amount, igst_amount,
           line_total, sort_order
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING *`,
        [
          estimate.id,
          line.item_id,
          line.description,
          hsn,
          line.quantity,
          line.unit_price,
          line.gst_rate,
          line.taxable_value,
          line.cgst_amount,
          line.sgst_amount,
          line.igst_amount,
          line.line_total,
          idx,
        ]
      );
      insertedItems.push(serializeEstimateItem(lineRes.rows[0]));
    }

    await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "estimate.create", entityType: "estimate", entityId: estimate.id, entityLabel: estimateNumber, summary: `Estimate ${estimateNumber} created`, after: { ...estimate, lines: insertedItems }, related: { contact_id: d.contact_id } });
    return {
      estimate: serializeEstimate({ ...estimate, contact_name: contact.name }, todayIso),
      items: insertedItems,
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
      estimate: txResult.estimate,
      items: txResult.items,
    },
    { status: 201 }
  );
}
