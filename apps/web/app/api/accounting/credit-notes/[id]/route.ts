import { NextResponse } from "next/server";
import { z } from "zod";
import {
  CreditNoteValidationError,
  syncCreditNotePostingsAndStock,
  validateLinkedInvoiceCreditLimits,
} from "@/lib/accounting/credit-notes";
import {
  badRequest,
  notFound,
  optionalTrimmedString,
  requireAuthUser,
  serializeCreditNote,
  serializeCreditNoteItem,
  serializePayment,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { normalizeStateCode } from "@/lib/accounting/indian-states";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  isAfterTomorrow,
  recalculateCreditNoteStatePaise,
} from "@/lib/accounting/postings";
import { ValuationLockError } from "@/lib/accounting/valuation";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";

const creditNoteLineSchema = z.object({
  invoice_item_id: z.string().uuid().nullable().optional(),
  item_id: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1).max(500),
  quantity: z.number().finite().positive(),
  unit_price: z.number().finite().min(0),
  gst_rate: z.number().finite().min(0).max(100),
  hsn_code: optionalTrimmedString,
  return_to_stock: z.boolean().optional().default(false),
});

const updateCreditNoteSchema = z
  .object({
    contact_id: z.string().uuid().optional(),
    credit_note_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "credit_note_date must be YYYY-MM-DD")
      .optional(),
    reason: optionalTrimmedString,
    discount: z.number().finite().min(0).optional(),
    discount_type: z.enum(["flat", "percent"]).optional(),
    is_inter_state: z.boolean().optional(),
    place_of_supply: optionalTrimmedString,
    notes: optionalTrimmedString,
    items: z.array(creditNoteLineSchema).min(1).optional(),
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid credit note id");

  const [cnRes, itemsRes, allocRes, refundRes, ledgerRes] = await Promise.all([
    query(
      `SELECT cn.*,
              c.name AS contact_name,
              c.gstin AS contact_gstin,
              inv.invoice_number
       FROM accounting_credit_notes cn
       LEFT JOIN accounting_contacts c ON c.id = cn.contact_id
       LEFT JOIN accounting_invoices inv ON inv.id = cn.invoice_id
       WHERE cn.id = $1 AND cn.user_id = $2 AND cn.deleted_at IS NULL
       LIMIT 1`,
      [id, userId]
    ),
    query(
      `SELECT * FROM accounting_credit_note_items
       WHERE credit_note_id = $1 AND deleted_at IS NULL
       ORDER BY created_at ASC`,
      [id]
    ),
    query<{
      id: string;
      invoice_id: string;
      invoice_number: string;
      amount: string;
      allocation_date: string;
      created_at: string;
    }>(
      `SELECT a.id, a.invoice_id, inv.invoice_number,
              a.amount::text AS amount,
              a.allocation_date::text AS allocation_date,
              a.created_at
       FROM accounting_credit_note_allocations a
       INNER JOIN accounting_invoices inv ON inv.id = a.invoice_id
       WHERE a.credit_note_id = $1 AND a.user_id = $2 AND a.deleted_at IS NULL
       ORDER BY a.allocation_date DESC, a.created_at DESC`,
      [id, userId]
    ),
    query(
      `SELECT * FROM accounting_payments
       WHERE credit_note_id = $1 AND user_id = $2 AND deleted_at IS NULL
       ORDER BY payment_date DESC, created_at DESC`,
      [id, userId]
    ),
    query<{
      id: string;
      entry_number: string;
      entry_date: string;
      narration: string;
      source_type: string;
    }>(
      `SELECT id, entry_number::text AS entry_number,
              entry_date::text AS entry_date, narration, source_type
       FROM accounting_ledger_entries
       WHERE user_id = $1
         AND source_id = $2
         AND source_type IN ('credit_note', 'stock_return')
         AND reversed_by_entry_id IS NULL
       ORDER BY entry_number ASC`,
      [userId, id]
    ),
  ]);

  if (!cnRes.rows[0]) return notFound("Credit note");

  return NextResponse.json({
    success: true,
    credit_note: serializeCreditNote(cnRes.rows[0]),
    items: itemsRes.rows.map(serializeCreditNoteItem),
    allocations: allocRes.rows.map((a) => ({
      ...a,
      amount: fromPaiseNumber(toPaise(a.amount)),
    })),
    refunds: refundRes.rows.map(serializePayment),
    ledger_entries: ledgerRes.rows.map((e) => ({
      ...e,
      entry_number: Number(e.entry_number),
    })),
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid credit note id");

  const body = await request.json().catch(() => null);
  const parsed = updateCreditNoteSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid credit note update");
  }

  const d = parsed.data;
  if (d.credit_note_date && isAfterTomorrow(d.credit_note_date)) {
    return badRequest("Credit note date cannot be in the future (after tomorrow)");
  }

  try {
    const txResult = await withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        contact_id: string;
        invoice_id: string | null;
        status: string;
        credit_note_date: string;
        discount: string;
        discount_type: "flat" | "percent";
        is_inter_state: boolean;
        place_of_supply: string | null;
        amount_applied: string;
        amount_refunded: string;
      }>(
        `SELECT id, contact_id, invoice_id, status,
                credit_note_date::text AS credit_note_date,
                discount::text AS discount, discount_type,
                is_inter_state, place_of_supply,
                amount_applied::text AS amount_applied,
                amount_refunded::text AS amount_refunded
         FROM accounting_credit_notes
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        return { error: "Credit note not found", status: 404 as const };
      }
      if (existing.status === "cancelled") {
        return { error: "Cancelled credit notes cannot be edited", status: 400 as const };
      }
      const existingFullRes = await client.query<Record<string, unknown>>(`SELECT * FROM accounting_credit_notes WHERE id = $1 AND user_id = $2 LIMIT 1`, [id, userId]);
      const existingFull = existingFullRes.rows[0] ?? { ...existing };

      const effectiveContactId = d.contact_id ?? existing.contact_id;
      const contactRes = await client.query<{
        id: string;
        name: string;
        type: string;
        gstin: string | null;
      }>(
        `SELECT id, name, type, gstin
         FROM accounting_contacts
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [effectiveContactId, userId]
      );
      const contact = contactRes.rows[0];
      if (!contact) {
        return { error: "Customer contact not found", status: 404 as const };
      }
      if (contact.type !== "customer" && contact.type !== "both") {
        return {
          error: "Credit notes can only be issued to customer contacts",
          status: 400 as const,
        };
      }

      const oldItemsRes = await client.query<{
        invoice_item_id: string | null;
        item_id: string | null;
        description: string;
        quantity: string;
        unit_price: string;
        gst_rate: string;
        hsn_code: string | null;
        return_to_stock: boolean;
      }>(
        `SELECT invoice_item_id, item_id, description,
                quantity::numeric(12,3)::text AS quantity,
                unit_price::numeric(12,2)::text AS unit_price,
                gst_rate::numeric(5,2)::text AS gst_rate,
                hsn_code, return_to_stock
         FROM accounting_credit_note_items
         WHERE credit_note_id = $1 AND deleted_at IS NULL
         ORDER BY created_at ASC`,
        [id]
      );
      const oldItemIds = oldItemsRes.rows
        .map((r) => r.item_id)
        .filter(Boolean) as string[];

      const effectiveLines = d.items
        ? d.items
        : oldItemsRes.rows.map((l) => ({
            invoice_item_id: l.invoice_item_id,
            item_id: l.item_id,
            description: l.description,
            quantity: Number(l.quantity),
            unit_price: Number(l.unit_price),
            gst_rate: Number(l.gst_rate),
            hsn_code: l.hsn_code,
            return_to_stock: l.return_to_stock,
          }));

      const itemIds = Array.from(
        new Set(effectiveLines.map((l) => l.item_id).filter(Boolean) as string[])
      );
      const itemMap = new Map<
        string,
        { id: string; track_stock: boolean; hsn_code: string | null }
      >();
      if (itemIds.length > 0) {
        const itemsRes = await client.query<{
          id: string;
          track_stock: boolean;
          hsn_code: string | null;
        }>(
          `SELECT id, track_stock, hsn_code
           FROM accounting_items
           WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
          [itemIds, userId]
        );
        if (itemsRes.rows.length !== itemIds.length) {
          return { error: "One or more referenced items not found", status: 400 as const };
        }
        for (const r of itemsRes.rows) itemMap.set(r.id, r);
      }

      const settingsRes = await client.query<{ business_state: string | null }>(
        `SELECT business_state FROM accounting_settings WHERE user_id = $1 LIMIT 1`,
        [userId]
      );

      let effectivePlace =
        d.place_of_supply !== undefined ? d.place_of_supply : existing.place_of_supply;
      let effectiveInter =
        d.is_inter_state !== undefined
          ? d.is_inter_state
          : d.place_of_supply !== undefined
            ? Boolean(
                normalizeStateCode(settingsRes.rows[0]?.business_state) &&
                  normalizeStateCode(effectivePlace) &&
                  normalizeStateCode(settingsRes.rows[0]?.business_state) !==
                    normalizeStateCode(effectivePlace)
              )
            : existing.is_inter_state;

      const effectiveDiscount =
        d.discount !== undefined ? d.discount : Number(existing.discount);
      const effectiveDiscountType = d.discount_type ?? existing.discount_type;

      let computed = computeInvoicePaise({
        items: effectiveLines.map((l) => ({
          item_id: l.item_id ?? null,
          description: l.description,
          quantity: l.quantity,
          unit_price: l.unit_price,
          gst_rate: l.gst_rate,
          hsn_code: l.hsn_code ?? null,
        })),
        discount: effectiveDiscount,
        discount_type: effectiveDiscountType,
        is_inter_state: effectiveInter,
      });

      if (existing.invoice_id) {
        const linked = await validateLinkedInvoiceCreditLimits(client, {
          userId,
          invoiceId: existing.invoice_id,
          contactId: effectiveContactId,
          excludeCreditNoteId: id,
          lines: effectiveLines,
          newTotalPaise: computed.total_paise,
        });
        effectivePlace = linked.placeOfSupply;
        effectiveInter = linked.isInterState;
        computed = computeInvoicePaise({
          items: effectiveLines.map((l) => ({
            item_id: l.item_id ?? null,
            description: l.description,
            quantity: l.quantity,
            unit_price: l.unit_price,
            gst_rate: l.gst_rate,
            hsn_code: l.hsn_code ?? null,
          })),
          discount: effectiveDiscount,
          discount_type: effectiveDiscountType,
          is_inter_state: effectiveInter,
        });
      }

      const usedPaise =
        toPaise(existing.amount_applied) + toPaise(existing.amount_refunded);
      if (computed.total_paise < usedPaise) {
        return {
          error:
            "Credit note total cannot be lower than the amount already applied and refunded",
          status: 400 as const,
        };
      }

      if (d.items) {
        await client.query(
          `UPDATE accounting_credit_note_items
           SET deleted_at = NOW(), updated_at = NOW()
           WHERE credit_note_id = $1 AND deleted_at IS NULL`,
          [id]
        );
        for (let i = 0; i < computed.items.length; i++) {
          const line = computed.items[i];
          const rawLine = effectiveLines[i];
          const itemInfo = line.item_id ? itemMap.get(line.item_id) : undefined;
          const hsn = line.hsn_code ?? itemInfo?.hsn_code ?? null;
          const returnToStock = Boolean(rawLine.return_to_stock && itemInfo?.track_stock);
          await client.query(
            `INSERT INTO accounting_credit_note_items (
               credit_note_id, invoice_item_id, item_id, description, hsn_code,
               quantity, unit_price, gst_rate, return_to_stock,
               taxable_value, cgst_amount, sgst_amount, igst_amount, line_total
             )
             VALUES (
               $1, $2, $3, $4, $5,
               $6::numeric(12,3), $7::numeric, $8::numeric, $9,
               $10::numeric, $11::numeric, $12::numeric, $13::numeric, $14::numeric
             )`,
            [
              id,
              rawLine.invoice_item_id ?? null,
              line.item_id,
              line.description,
              hsn,
              line.quantity,
              line.unit_price,
              line.gst_rate,
              returnToStock,
              line.taxable_value,
              line.cgst_amount,
              line.sgst_amount,
              line.igst_amount,
              line.line_total,
            ]
          );
        }
      }

      const sets: string[] = [
        "contact_id = $3",
        "customer_gstin_snapshot = $4",
        "place_of_supply = $5",
        "is_inter_state = $6",
        "subtotal = $7::numeric",
        "discount = $8::numeric",
        "discount_type = $9",
        "taxable_total = $10::numeric",
        "cgst_total = $11::numeric",
        "sgst_total = $12::numeric",
        "igst_total = $13::numeric",
        "tax_total = $14::numeric",
        "total = $15::numeric",
        "updated_at = NOW()",
      ];
      const params: unknown[] = [
        id,
        userId,
        effectiveContactId,
        contact.gstin ?? null,
        effectivePlace,
        effectiveInter,
        computed.subtotal,
        computed.discount,
        effectiveDiscountType,
        computed.taxable_total,
        computed.cgst_total,
        computed.sgst_total,
        computed.igst_total,
        computed.tax_total,
        computed.total,
      ];
      if (d.credit_note_date !== undefined) {
        params.push(d.credit_note_date);
        sets.push(`credit_note_date = $${params.length}::date`);
      }
      if (d.reason !== undefined) {
        params.push(d.reason);
        sets.push(`reason = $${params.length}`);
      }
      if (d.notes !== undefined) {
        params.push(d.notes);
        sets.push(`notes = $${params.length}`);
      }

      await client.query(
        `UPDATE accounting_credit_notes
         SET ${sets.join(", ")}
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
        params
      );

      await recalculateCreditNoteStatePaise(client, userId, id);
      await syncCreditNotePostingsAndStock(client, {
        userId,
        creditNoteId: id,
        createdBy: actorId,
        extraAffectedItemIds: oldItemIds,
      });

      const [updatedCn, updatedItems] = await Promise.all([
        client.query(
          `SELECT cn.*, c.name AS contact_name, c.gstin AS contact_gstin, inv.invoice_number
           FROM accounting_credit_notes cn
           LEFT JOIN accounting_contacts c ON c.id = cn.contact_id
           LEFT JOIN accounting_invoices inv ON inv.id = cn.invoice_id
           WHERE cn.id = $1 AND cn.user_id = $2 LIMIT 1`,
          [id, userId]
        ),
        client.query(
          `SELECT * FROM accounting_credit_note_items
           WHERE credit_note_id = $1 AND deleted_at IS NULL
           ORDER BY created_at ASC`,
          [id]
        ),
      ]);

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "credit_note.update", entityType: "credit_note", entityId: id, entityLabel: String(existingFull.credit_note_number ?? id), before: { ...existingFull, lines: oldItemsRes.rows }, after: { ...updatedCn.rows[0], lines: updatedItems.rows }, related: { contact_id: effectiveContactId, invoice_id: existing.invoice_id } });
      return {
        credit_note: serializeCreditNote(updatedCn.rows[0]),
        items: updatedItems.rows.map(serializeCreditNoteItem),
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
      credit_note: txResult.credit_note,
      items: txResult.items,
    });
  } catch (err: unknown) {
    if (err instanceof CreditNoteValidationError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.status }
      );
    }
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'credit_note', entityLabel: id, reason: 'Blocked save in locked period (credit note)' });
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

export async function DELETE(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid credit note id");

  try {
    const txResult = await withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        amount_applied: string;
        amount_refunded: string;
      }>(
        `SELECT id, amount_applied::text AS amount_applied, amount_refunded::text AS amount_refunded
         FROM accounting_credit_notes
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      const existing = existingRes.rows[0];
      if (!existing) return { error: "Credit note not found", status: 404 as const };
      const existingFullRes = await client.query<Record<string, unknown>>(`SELECT * FROM accounting_credit_notes WHERE id = $1 AND user_id = $2 LIMIT 1`, [id, userId]);
      const existingFull = existingFullRes.rows[0] ?? { ...existing };

      if (
        toPaise(existing.amount_applied) > 0 ||
        toPaise(existing.amount_refunded) > 0
      ) {
        return {
          error: "Remove the allocations and refunds first.",
          status: 400 as const,
        };
      }

      await client.query(
        `UPDATE accounting_credit_notes
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );
      await client.query(
        `UPDATE accounting_credit_note_items
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE credit_note_id = $1 AND deleted_at IS NULL`,
        [id]
      );

      await syncCreditNotePostingsAndStock(client, {
        userId,
        creditNoteId: id,
        createdBy: actorId,
      });

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "credit_note.delete", entityType: "credit_note", entityId: id, entityLabel: String(existingFull.credit_note_number ?? id), before: { ...existingFull }, summary: `Credit note ${String(existingFull.credit_note_number ?? id)} deleted` });
      return { ok: true as const };
    });

    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'credit_note', entityLabel: id, reason: 'Blocked save in locked period (credit note)' });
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
