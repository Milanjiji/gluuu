import { NextResponse } from "next/server";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  notFound,
  optionalTrimmedString,
  requireAuthUser,
  uuidSchema } from "@/lib/accounting/helpers";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import {
  addCalendarDays,
  getLocalTodayIso,
  serializeEstimate,
  serializeEstimateItem,
} from "@/lib/accounting/estimates";

const estimateLineSchema = z.object({
  item_id: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1).max(500),
  quantity: z.number().finite().positive(),
  unit_price: z.number().finite().min(0),
  gst_rate: z.number().finite().min(0).max(100),
  hsn_code: optionalTrimmedString,
});

const updateEstimateSchema = z
  .object({
    contact_id: z.string().uuid().optional(),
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
    discount: z.number().finite().min(0).optional(),
    discount_type: z.enum(["flat", "percent"]).optional(),
    is_inter_state: z.boolean().optional(),
    place_of_supply: optionalTrimmedString,
    terms: optionalTrimmedString,
    notes: optionalTrimmedString,
    items: z.array(estimateLineSchema).min(1).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field is required to update",
  });

export async function GET(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid estimate id");

  const todayIso = getLocalTodayIso();

  const [estRes, itemsRes] = await Promise.all([
    query(
      `SELECT e.*,
              c.name AS contact_name,
              c.gstin AS contact_gstin,
              inv.invoice_number AS converted_invoice_number
       FROM accounting_estimates e
       LEFT JOIN accounting_contacts c ON c.id = e.contact_id
       LEFT JOIN accounting_invoices inv ON inv.id = e.converted_invoice_id AND inv.deleted_at IS NULL
       WHERE e.id = $1 AND e.user_id = $2 AND e.deleted_at IS NULL
       LIMIT 1`,
      [id, userId]
    ),
    query(
      `SELECT * FROM accounting_estimate_items
       WHERE estimate_id = $1 AND deleted_at IS NULL
       ORDER BY sort_order ASC, created_at ASC`,
      [id]
    ),
  ]);

  if (!estRes.rows[0]) return notFound("Estimate not found");

  return NextResponse.json({
    success: true,
    estimate: serializeEstimate(estRes.rows[0], todayIso),
    items: itemsRes.rows.map(serializeEstimateItem),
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid estimate id");

  const body = await request.json().catch(() => null);
  const parsed = updateEstimateSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid estimate update");
  }

  const d = parsed.data;
  const todayIso = getLocalTodayIso();
  const maxDateIso = addCalendarDays(todayIso, 1);

  if (d.estimate_date && d.estimate_date > maxDateIso) {
    return badRequest("Estimate date cannot be later than tomorrow");
  }

  // Note: Accounting lock date does NOT apply to estimates because estimates are
  // non-posting sales quotes and never create ledger entries or stock movements.
  const txResult = await withTransaction(async (client) => {
    const existingRes = await client.query<{
      id: string;
      status: string;
      contact_id: string;
      estimate_date: string;
      valid_until: string | null;
      discount: string | number;
      discount_type: "flat" | "percent";
      is_inter_state: boolean;
    }>(
      `SELECT id, status, contact_id,
              estimate_date::text AS estimate_date,
              valid_until::text AS valid_until,
              discount, discount_type, is_inter_state
       FROM accounting_estimates
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [id, userId]
    );

    const existing = existingRes.rows[0];
    if (!existing) return { error: "Estimate not found", status: 404 as const };
    const existingFullRes = await client.query<Record<string, unknown>>(`SELECT * FROM accounting_estimates WHERE id = $1 AND user_id = $2 LIMIT 1`, [id, userId]);
    const existingFull = existingFullRes.rows[0] ?? { ...existing };
    const oldLinesRes = await client.query(`SELECT * FROM accounting_estimate_items WHERE estimate_id = $1 AND deleted_at IS NULL ORDER BY sort_order ASC, created_at ASC`, [id]);

    if (existing.status === "invoiced") {
      return {
        error: "This estimate has been converted to an invoice.",
        status: 400 as const,
      };
    }

    const effectiveContactId = d.contact_id ?? existing.contact_id;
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
      [effectiveContactId, userId]
    );
    const contact = contactRes.rows[0];
    if (!contact) return { error: "Contact not found", status: 404 as const };
    if (!contact.is_active) {
      return { error: "Selected customer is inactive", status: 400 as const };
    }
    if (contact.type !== "customer" && contact.type !== "both") {
      return { error: "Estimates require a customer contact", status: 400 as const };
    }

    const effectiveEstimateDate =
      d.estimate_date ?? existing.estimate_date.slice(0, 10);
    const effectiveValidUntil =
      d.valid_until !== undefined
        ? d.valid_until
        : existing.valid_until
          ? existing.valid_until.slice(0, 10)
          : null;

    if (effectiveValidUntil && effectiveValidUntil < effectiveEstimateDate) {
      return {
        error: "valid_until must be on or after estimate_date",
        status: 400 as const,
      };
    }

    const existingItemsRes = await client.query<{
      item_id: string | null;
      description: string;
      hsn_code: string | null;
      quantity: string | number;
      unit_price: string | number;
      gst_rate: string | number;
    }>(
      `SELECT item_id, description, hsn_code, quantity, unit_price, gst_rate
       FROM accounting_estimate_items
       WHERE estimate_id = $1 AND deleted_at IS NULL
       ORDER BY sort_order ASC, created_at ASC`,
      [id]
    );

    const itemsToCompute = d.items
      ? d.items
      : existingItemsRes.rows.map((r) => ({
          item_id: r.item_id,
          description: r.description,
          hsn_code: r.hsn_code,
          quantity: Number(r.quantity),
          unit_price: fromPaiseNumber(toPaise(r.unit_price)),
          gst_rate: fromPaiseNumber(toPaise(r.gst_rate)),
        }));

    const effectiveDiscount =
      d.discount !== undefined
        ? d.discount
        : fromPaiseNumber(toPaise(existing.discount));
    const effectiveDiscountType = d.discount_type ?? existing.discount_type;
    const effectiveIsInterState =
      d.is_inter_state !== undefined ? d.is_inter_state : existing.is_inter_state;

    const computed = computeInvoicePaise({
      items: itemsToCompute,
      discount: effectiveDiscount,
      discount_type: effectiveDiscountType,
      is_inter_state: effectiveIsInterState,
    });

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

    const sets: string[] = [];
    const params: unknown[] = [id, userId];
    const pushField = (col: string, val: unknown) => {
      params.push(val);
      sets.push(`${col} = $${params.length}`);
    };

    if (d.contact_id !== undefined) {
      pushField("contact_id", d.contact_id);
      pushField("customer_gstin_snapshot", contact.gstin ?? null);
    }
    if (d.estimate_date !== undefined) pushField("estimate_date", d.estimate_date);
    if (d.valid_until !== undefined) pushField("valid_until", d.valid_until);
    if (d.reference !== undefined) pushField("reference", d.reference);
    if (d.subject !== undefined) pushField("subject", d.subject);
    if (d.place_of_supply !== undefined) pushField("place_of_supply", d.place_of_supply);
    if (d.terms !== undefined) pushField("terms", d.terms);
    if (d.notes !== undefined) pushField("notes", d.notes);

    pushField("is_inter_state", effectiveIsInterState);
    pushField("subtotal", computed.subtotal);
    pushField("discount", computed.discount);
    pushField("discount_type", effectiveDiscountType);
    pushField("taxable_total", computed.taxable_total);
    pushField("cgst_total", computed.cgst_total);
    pushField("sgst_total", computed.sgst_total);
    pushField("igst_total", computed.igst_total);
    pushField("tax_total", computed.tax_total);
    pushField("total", computed.total);
    sets.push("updated_at = NOW()");

    const updatedRes = await client.query<{ [key: string]: unknown }>(
      `UPDATE accounting_estimates
       SET ${sets.join(", ")}
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       RETURNING *`,
      params
    );

    await client.query(
      `UPDATE accounting_estimate_items
       SET deleted_at = NOW(), updated_at = NOW()
       WHERE estimate_id = $1 AND deleted_at IS NULL`,
      [id]
    );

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
          id,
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

    await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "estimate.update", entityType: "estimate", entityId: id, entityLabel: String(existingFull.estimate_number ?? id), before: { ...existingFull, lines: oldLinesRes.rows }, after: { ...updatedRes.rows[0], lines: insertedItems }, related: { contact_id: effectiveContactId } });
    return {
      estimate: serializeEstimate(
        { ...updatedRes.rows[0], contact_name: contact.name },
        todayIso
      ),
      items: insertedItems,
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
    estimate: txResult.estimate,
    items: txResult.items,
  });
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid estimate id");

  const txResult = await withTransaction(async (client) => {
    const estRes = await client.query<{ id: string; status: string }>(
      `SELECT id, status
       FROM accounting_estimates
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [id, userId]
    );
    const est = estRes.rows[0];
    if (!est) return { error: "Estimate not found", status: 404 as const };
    const estFullRes = await client.query<Record<string, unknown>>(`SELECT * FROM accounting_estimates WHERE id = $1 AND user_id = $2 LIMIT 1`, [id, userId]);
    const estFull = estFullRes.rows[0] ?? { ...est };

    if (est.status === "invoiced") {
      return {
        error: "This estimate has been converted to an invoice.",
        status: 400 as const,
      };
    }

    await client.query(
      `UPDATE accounting_estimates
       SET deleted_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
      [id, userId]
    );

    await client.query(
      `UPDATE accounting_estimate_items
       SET deleted_at = NOW(), updated_at = NOW()
       WHERE estimate_id = $1 AND deleted_at IS NULL`,
      [id]
    );

    await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "estimate.delete", entityType: "estimate", entityId: id, entityLabel: String(estFull.estimate_number ?? id), before: { ...estFull }, summary: `Estimate ${String(estFull.estimate_number ?? id)} deleted` });
    return { ok: true as const };
  });

  if ("error" in txResult) {
    return NextResponse.json(
      { success: false, error: txResult.error },
      { status: txResult.status }
    );
  }

  return NextResponse.json({ success: true });
}
