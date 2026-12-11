import { NextResponse } from "next/server";
import { z } from "zod";
import {
  badRequest,
  notFound,
  optionalTrimmedString,
  requireAuthUser,
  serializePayment,
  serializeVendorCredit,
  serializeVendorCreditItem,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { normalizeStateCode } from "@/lib/accounting/indian-states";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { fromPaise, fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  isAfterTomorrow,
  recalculateVendorCreditStatePaise,
} from "@/lib/accounting/postings";
import { ValuationLockError } from "@/lib/accounting/valuation";
import {
  syncVendorCreditPostingsAndStock,
  validateLinkedBillCreditLimits,
  VendorCreditValidationError,
} from "@/lib/accounting/vendor-credits";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";

const vendorCreditLineSchema = z.object({
  bill_item_id: z.string().uuid().nullable().optional(),
  item_id: z.string().uuid().nullable().optional(),
  expense_account_id: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1).max(500),
  quantity: z.number().finite().positive(),
  unit_price: z.number().finite().min(0),
  gst_rate: z.number().finite().min(0).max(100),
  hsn_code: optionalTrimmedString,
  itc_eligible: z.boolean().optional().default(true),
  return_to_stock: z.boolean().optional().default(false),
});

const updateVendorCreditSchema = z
  .object({
    contact_id: z.string().uuid().optional(),
    vendor_reference: optionalTrimmedString,
    vendor_credit_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "vendor_credit_date must be YYYY-MM-DD")
      .optional(),
    reason: optionalTrimmedString,
    discount: z.number().finite().min(0).optional(),
    discount_type: z.enum(["flat", "percent"]).optional(),
    is_inter_state: z.boolean().optional(),
    place_of_supply: optionalTrimmedString,
    notes: optionalTrimmedString,
    items: z.array(vendorCreditLineSchema).min(1).optional(),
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

  const roleCheck = await requireRole(["owner", "accountant", "staff"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return badRequest("Invalid vendor credit id");
  }

  const [vcRes, itemsRes, allocRes, refundRes, ledgerRes] = await Promise.all([
    query(
      `SELECT vc.*,
              c.name AS contact_name,
              c.gstin AS contact_gstin,
              c.address_line1 AS contact_address,
              c.city AS contact_city,
              c.state AS contact_state,
              c.pincode AS contact_pincode,
              b.bill_number,
              b.internal_number AS bill_internal_number
       FROM accounting_vendor_credits vc
       LEFT JOIN accounting_contacts c ON c.id = vc.contact_id
       LEFT JOIN accounting_bills b ON b.id = vc.bill_id
       WHERE vc.id = $1 AND vc.user_id = $2 AND vc.deleted_at IS NULL
       LIMIT 1`,
      [id, userId]
    ),
    query(
      `SELECT vci.*, a.name AS expense_account_name, a.code AS expense_account_code,
              i.track_stock
       FROM accounting_vendor_credit_items vci
       LEFT JOIN accounting_accounts a ON a.id = vci.expense_account_id
       LEFT JOIN accounting_items i ON i.id = vci.item_id
       WHERE vci.vendor_credit_id = $1 AND vci.deleted_at IS NULL
       ORDER BY vci.created_at ASC`,
      [id]
    ),
    query<{
      id: string;
      bill_id: string;
      bill_number: string;
      bill_internal_number: string;
      amount: string;
      allocation_date: string;
      created_at: string;
    }>(
      `SELECT a.id, a.bill_id, b.bill_number, b.internal_number AS bill_internal_number,
              a.amount::text AS amount,
              a.allocation_date::text AS allocation_date,
              a.created_at
       FROM accounting_vendor_credit_allocations a
       INNER JOIN accounting_bills b ON b.id = a.bill_id
       WHERE a.vendor_credit_id = $1 AND a.user_id = $2 AND a.deleted_at IS NULL
       ORDER BY a.allocation_date DESC, a.created_at DESC`,
      [id, userId]
    ),
    query(
      `SELECT * FROM accounting_payments
       WHERE vendor_credit_id = $1 AND user_id = $2 AND deleted_at IS NULL
       ORDER BY payment_date DESC, created_at DESC`,
      [id, userId]
    ),
    query<{
      id: string;
      entry_number: string;
      entry_date: string;
      voucher_type: string;
      narration: string;
    }>(
      `SELECT id, entry_number::text AS entry_number,
              entry_date::text AS entry_date, voucher_type, narration
       FROM accounting_ledger_entries
       WHERE user_id = $1
         AND source_type = 'vendor_credit'
         AND source_id = $2
         AND reversed_by_entry_id IS NULL
       ORDER BY created_at DESC
       LIMIT 1`,
      [userId, id]
    ),
  ]);

  const vc = vcRes.rows[0];
  if (!vc) return notFound("Vendor credit");

  return NextResponse.json({
    success: true,
    vendor_credit: serializeVendorCredit(vc),
    items: itemsRes.rows.map(serializeVendorCreditItem),
    allocations: allocRes.rows.map((r) => ({
      ...r,
      amount: fromPaiseNumber(toPaise(r.amount)),
    })),
    refunds: refundRes.rows.map(serializePayment),
    ledger_entry: ledgerRes.rows[0] ?? null,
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
  if (!uuidSchema.safeParse(id).success) {
    return badRequest("Invalid vendor credit id");
  }

  const body = await request.json().catch(() => null);
  const parsed = updateVendorCreditSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(
      parsed.error.issues[0]?.message || "Invalid vendor credit update"
    );
  }

  const d = parsed.data;
  if (d.vendor_credit_date !== undefined && isAfterTomorrow(d.vendor_credit_date)) {
    return badRequest("Vendor credit date cannot be in the future (after tomorrow)");
  }

  try {
    const txResult = await withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        contact_id: string;
        bill_id: string | null;
        status: string;
        vendor_credit_date: string;
        discount: string;
        discount_type: "flat" | "percent";
        is_inter_state: boolean;
        place_of_supply: string | null;
        amount_applied: string;
        amount_refunded: string;
      }>(
        `SELECT id, contact_id, bill_id, status,
                vendor_credit_date::text AS vendor_credit_date,
                discount::text AS discount, discount_type,
                is_inter_state, place_of_supply,
                amount_applied::text AS amount_applied,
                amount_refunded::text AS amount_refunded
         FROM accounting_vendor_credits
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        return { error: "Vendor credit not found", status: 404 as const };
      }

      if (existing.status === "cancelled") {
        return {
          error: "Cancelled vendor credits cannot be edited. Move to draft first.",
          status: 400 as const,
        };
      }
      const existingFullRes = await client.query<Record<string, unknown>>(`SELECT * FROM accounting_vendor_credits WHERE id = $1 AND user_id = $2 LIMIT 1`, [id, userId]);
      const existingFull = existingFullRes.rows[0] ?? { ...existing };

      const effectiveContactId = d.contact_id ?? existing.contact_id;
      if (existing.bill_id && d.contact_id && d.contact_id !== existing.contact_id) {
        return {
          error: "Cannot change vendor on a vendor credit linked to a bill",
          status: 400 as const,
        };
      }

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
        return { error: "Vendor contact not found", status: 404 as const };
      }
      if (contact.type !== "vendor" && contact.type !== "both") {
        return {
          error: "Vendor credits can only be recorded for vendor contacts",
          status: 400 as const,
        };
      }

      const currentItemsRes = await client.query<{
        bill_item_id: string | null;
        item_id: string | null;
        expense_account_id: string | null;
        description: string;
        quantity: string;
        unit_price: string;
        gst_rate: string;
        hsn_code: string | null;
        itc_eligible: boolean;
        return_to_stock: boolean;
      }>(
        `SELECT bill_item_id, item_id, expense_account_id, description,
                quantity::numeric(12,3)::text AS quantity,
                unit_price::numeric(12,2)::text AS unit_price,
                gst_rate::numeric(5,2)::text AS gst_rate,
                hsn_code, itc_eligible, return_to_stock
         FROM accounting_vendor_credit_items
         WHERE vendor_credit_id = $1 AND deleted_at IS NULL
         ORDER BY created_at ASC`,
        [id]
      );
      const oldItemIds = currentItemsRes.rows
        .map((r) => r.item_id)
        .filter(Boolean) as string[];

      const effectiveLines =
        d.items ??
        currentItemsRes.rows.map((l) => ({
          bill_item_id: l.bill_item_id,
          item_id: l.item_id,
          expense_account_id: l.expense_account_id,
          description: l.description,
          quantity: Number(l.quantity),
          unit_price: Number(l.unit_price),
          gst_rate: Number(l.gst_rate),
          hsn_code: l.hsn_code,
          itc_eligible: l.itc_eligible,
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
          return {
            error: "One or more referenced items not found",
            status: 400 as const,
          };
        }
        for (const r of itemsRes.rows) itemMap.set(r.id, r);
      }

      const expAccountIds = Array.from(
        new Set(
          effectiveLines
            .map((l) => l.expense_account_id)
            .filter(Boolean) as string[]
        )
      );
      if (expAccountIds.length > 0) {
        const accRes = await client.query<{ id: string }>(
          `SELECT id
           FROM accounting_accounts
           WHERE id = ANY($1::uuid[])
             AND user_id = $2
             AND deleted_at IS NULL
             AND is_active = TRUE
             AND type = 'expense'`,
          [expAccountIds, userId]
        );
        if (accRes.rows.length !== expAccountIds.length) {
          return {
            error: "One or more expense accounts are invalid, inactive, or not expense accounts",
            status: 400 as const,
          };
        }
      }

      const settingsRes = await client.query<{ business_state: string | null }>(
        `SELECT business_state FROM accounting_settings WHERE user_id = $1`,
        [userId]
      );
      const businessState = settingsRes.rows[0]?.business_state ?? null;

      let effectivePlace =
        d.place_of_supply !== undefined
          ? d.place_of_supply
          : existing.place_of_supply;
      let effectiveInter =
        d.is_inter_state !== undefined
          ? d.is_inter_state
          : d.place_of_supply !== undefined
            ? Boolean(
                normalizeStateCode(businessState) &&
                  normalizeStateCode(effectivePlace) &&
                  normalizeStateCode(businessState) !==
                    normalizeStateCode(effectivePlace)
              )
            : existing.is_inter_state;

      const effectiveDiscount = d.discount ?? Number(existing.discount);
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

      if (existing.bill_id) {
        const linked = await validateLinkedBillCreditLimits(client, {
          userId,
          billId: existing.bill_id,
          contactId: effectiveContactId,
          excludeVendorCreditId: id,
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

      const settledPaise =
        toPaise(existing.amount_applied) + toPaise(existing.amount_refunded);
      if (computed.total_paise < settledPaise) {
        return {
          error: `Vendor credit total (₹${computed.total}) cannot be lower than amount already applied/refunded (₹${fromPaise(settledPaise)})`,
          status: 400 as const,
        };
      }

      if (d.items !== undefined) {
        await client.query(
          `UPDATE accounting_vendor_credit_items
           SET deleted_at = NOW(), updated_at = NOW()
           WHERE vendor_credit_id = $1 AND deleted_at IS NULL`,
          [id]
        );
        for (let i = 0; i < computed.items.length; i++) {
          const line = computed.items[i];
          const rawLine = effectiveLines[i];
          const itemInfo = line.item_id ? itemMap.get(line.item_id) : undefined;
          const hsn = line.hsn_code ?? itemInfo?.hsn_code ?? null;
          const returnToStock = Boolean(
            rawLine.return_to_stock && itemInfo?.track_stock
          );
          await client.query(
            `INSERT INTO accounting_vendor_credit_items (
               vendor_credit_id, bill_item_id, item_id, expense_account_id,
               description, hsn_code, quantity, unit_price, gst_rate,
               itc_eligible, return_to_stock,
               taxable_value, cgst_amount, sgst_amount, igst_amount, line_total
             )
             VALUES (
               $1, $2, $3, $4,
               $5, $6, $7::numeric(12,3), $8::numeric, $9::numeric,
               $10, $11,
               $12::numeric, $13::numeric, $14::numeric, $15::numeric, $16::numeric
             )`,
            [
              id,
              rawLine.bill_item_id ?? null,
              line.item_id,
              rawLine.expense_account_id ?? null,
              line.description,
              hsn,
              line.quantity,
              line.unit_price,
              line.gst_rate,
              rawLine.itc_eligible,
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
        "vendor_gstin_snapshot = $4",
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
      if (d.vendor_reference !== undefined) {
        params.push(d.vendor_reference);
        sets.push(`vendor_reference = $${params.length}`);
      }
      if (d.vendor_credit_date !== undefined) {
        params.push(d.vendor_credit_date);
        sets.push(`vendor_credit_date = $${params.length}::date`);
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
        `UPDATE accounting_vendor_credits
         SET ${sets.join(", ")}
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
        params
      );

      await recalculateVendorCreditStatePaise(client, userId, id);
      const { warnings } = await syncVendorCreditPostingsAndStock(client, {
        userId,
        vendorCreditId: id,
        createdBy: userId,
        extraAffectedItemIds: oldItemIds,
      });

      const [updatedVc, updatedItems] = await Promise.all([
        client.query(
          `SELECT vc.*, c.name AS contact_name, c.gstin AS contact_gstin
           FROM accounting_vendor_credits vc
           LEFT JOIN accounting_contacts c ON c.id = vc.contact_id
           WHERE vc.id = $1 AND vc.user_id = $2`,
          [id, userId]
        ),
        client.query(
          `SELECT * FROM accounting_vendor_credit_items
           WHERE vendor_credit_id = $1 AND deleted_at IS NULL
           ORDER BY created_at ASC`,
          [id]
        ),
      ]);

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "vendor_credit.update", entityType: "vendor_credit", entityId: id, entityLabel: String(existingFull.vendor_credit_number ?? id), before: { ...existingFull, lines: currentItemsRes.rows }, after: { ...updatedVc.rows[0], lines: updatedItems.rows }, related: { contact_id: existing.contact_id, bill_id: existing.bill_id } });
      return {
        vendor_credit: serializeVendorCredit(updatedVc.rows[0]),
        items: updatedItems.rows.map(serializeVendorCreditItem),
        warnings,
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
      vendor_credit: txResult.vendor_credit,
      items: txResult.items,
      warnings: txResult.warnings,
    });
  } catch (err) {
    if (err instanceof VendorCreditValidationError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.status }
      );
    }
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'vendor_credit', entityLabel: id, reason: 'Blocked save in locked period (vendor credit)' });
      return NextResponse.json(
        { success: false, error: err.message },
        { status: 409 }
      );
    }
    if (err instanceof LedgerValidationError || err instanceof LedgerImbalanceError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: 400 }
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
  if (!uuidSchema.safeParse(id).success) {
    return badRequest("Invalid vendor credit id");
  }

  try {
    const txResult = await withTransaction(async (client) => {
      const vcRes = await client.query<{
        id: string;
        amount_applied: string;
        amount_refunded: string;
      }>(
        `SELECT id,
                amount_applied::text AS amount_applied,
                amount_refunded::text AS amount_refunded
         FROM accounting_vendor_credits
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      const vc = vcRes.rows[0];
      if (!vc) return { error: "Vendor credit not found", status: 404 as const };
      const vcFullRes = await client.query<Record<string, unknown>>(`SELECT * FROM accounting_vendor_credits WHERE id = $1 AND user_id = $2 LIMIT 1`, [id, userId]);
      const vcFull = vcFullRes.rows[0] ?? { ...vc };

      if (toPaise(vc.amount_applied) > 0 || toPaise(vc.amount_refunded) > 0) {
        return {
          error: "Remove the allocations and refunds first.",
          status: 400 as const,
        };
      }

      await client.query(
        `UPDATE accounting_vendor_credits
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );
      await client.query(
        `UPDATE accounting_vendor_credit_items
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE vendor_credit_id = $1 AND deleted_at IS NULL`,
        [id]
      );

      await syncVendorCreditPostingsAndStock(client, {
        userId,
        vendorCreditId: id,
        createdBy: userId,
      });

      await recordAudit(client, { userId, actor: await buildAuditContext(_request), action: "vendor_credit.delete", entityType: "vendor_credit", entityId: id, entityLabel: String(vcFull.vendor_credit_number ?? id), before: { ...vcFull }, summary: `Vendor credit ${String(vcFull.vendor_credit_number ?? id)} deleted` });
      return { ok: true };
    });

    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(_request), { entityType: 'vendor_credit', entityLabel: id, reason: 'Blocked save in locked period (vendor credit)' });
      return NextResponse.json(
        { success: false, error: err.message },
        { status: 409 }
      );
    }
    throw err;
  }
}
