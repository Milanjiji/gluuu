import { NextResponse } from "next/server";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import {
  addCalendarDays,
  getLocalTodayIso,
  serializeEstimate,
  serializeEstimateItem } from "@/lib/accounting/estimates";

export async function POST(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid estimate id");

  const todayIso = getLocalTodayIso();

  const txResult = await withTransaction(async (client) => {
    const srcRes = await client.query<{
      id: string;
      contact_id: string;
      reference: string | null;
      subject: string | null;
      place_of_supply: string | null;
      is_inter_state: boolean;
      discount: string | number;
      discount_type: "flat" | "percent";
      terms: string | null;
      notes: string | null;
    }>(
      `SELECT id, contact_id, reference, subject, place_of_supply, is_inter_state,
              discount, discount_type, terms, notes
       FROM accounting_estimates
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       LIMIT 1`,
      [id, userId]
    );
    const src = srcRes.rows[0];
    if (!src) return { error: "Estimate not found", status: 404 as const };

    const contactRes = await client.query<{
      id: string;
      name: string;
      gstin: string | null;
      is_active: boolean;
    }>(
      `SELECT id, name, gstin, is_active
       FROM accounting_contacts
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       LIMIT 1`,
      [src.contact_id, userId]
    );
    const contact = contactRes.rows[0];
    if (!contact || !contact.is_active) {
      return { error: "Customer is inactive or deleted", status: 400 as const };
    }

    const srcItemsRes = await client.query<{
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

    const computed = computeInvoicePaise({
      items: srcItemsRes.rows.map((r) => ({
        item_id: r.item_id,
        description: r.description,
        hsn_code: r.hsn_code,
        quantity: Number(r.quantity),
        unit_price: fromPaiseNumber(toPaise(r.unit_price)),
        gst_rate: fromPaiseNumber(toPaise(r.gst_rate)),
      })),
      discount: fromPaiseNumber(toPaise(src.discount)),
      discount_type: src.discount_type,
      is_inter_state: Boolean(src.is_inter_state),
    });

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
    }>(
      `SELECT estimate_prefix, estimate_next_number, estimate_validity_days
       FROM accounting_settings
       WHERE user_id = $1
       FOR UPDATE`,
      [userId]
    );
    const settings = settingsRes.rows[0];
    const estimateNumber = `${settings.estimate_prefix}${settings.estimate_next_number}`;
    const validUntil = addCalendarDays(
      todayIso,
      settings.estimate_validity_days || 15
    );

    await client.query(
      `UPDATE accounting_settings
       SET estimate_next_number = estimate_next_number + 1, updated_at = NOW()
       WHERE user_id = $1`,
      [userId]
    );

    const newEstRes = await client.query<{ id: string; [key: string]: unknown }>(
      `INSERT INTO accounting_estimates (
         user_id, contact_id, estimate_number, status, estimate_date, valid_until,
         reference, subject, place_of_supply, customer_gstin_snapshot, is_inter_state,
         subtotal, discount, discount_type, taxable_total,
         cgst_total, sgst_total, igst_total, tax_total, total, terms, notes
       )
       VALUES (
         $1, $2, $3, 'draft', $4::date, $5::date,
         $6, $7, $8, $9, $10,
         $11, $12, $13, $14,
         $15, $16, $17, $18, $19, $20, $21
       )
       RETURNING *`,
      [
        userId,
        src.contact_id,
        estimateNumber,
        todayIso,
        validUntil,
        src.reference,
        src.subject,
        src.place_of_supply,
        contact.gstin ?? null,
        Boolean(src.is_inter_state),
        computed.subtotal,
        computed.discount,
        src.discount_type,
        computed.taxable_total,
        computed.cgst_total,
        computed.sgst_total,
        computed.igst_total,
        computed.tax_total,
        computed.total,
        src.terms,
        src.notes,
      ]
    );

    const newEst = newEstRes.rows[0];
    const insertedItems: Record<string, unknown>[] = [];
    for (let idx = 0; idx < computed.items.length; idx += 1) {
      const line = computed.items[idx];
      const lineRes = await client.query(
        `INSERT INTO accounting_estimate_items (
           estimate_id, item_id, description, hsn_code, quantity, unit_price,
           gst_rate, taxable_value, cgst_amount, sgst_amount, igst_amount,
           line_total, sort_order
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING *`,
        [
          newEst.id,
          line.item_id,
          line.description,
          line.hsn_code,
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

    await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "estimate.duplicate", entityType: "estimate", entityId: newEst.id, entityLabel: estimateNumber, summary: `Estimate duplicated from ${id}`, after: { ...newEst, lines: insertedItems }, related: { source_estimate_id: id, contact_id: src.contact_id } });
    return {
      estimate: serializeEstimate({ ...newEst, contact_name: contact.name }, todayIso),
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
