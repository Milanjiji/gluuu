import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { getAccountBySystemKey, SYSTEM_KEYS } from "@/lib/accounting/chart";
import {
  badRequest,
  formatPlainDate,
  notFound,
  optionalTrimmedString,
  requireAuthUser,
  serializeBill,
  serializeBillItem,
  serializePayment,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
  repostSource,
} from "@/lib/accounting/ledger";
import { fromPaise, fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  buildBillPosting,
  isAfterTomorrow,
  recalculateBillPaymentStatePaise,
  type BillPostingLineMeta,
} from "@/lib/accounting/postings";
import { applyBillStock } from "@/lib/accounting/stock";
import { recostItems, ValuationLockError } from "@/lib/accounting/valuation";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";
import { syncPurchaseOrderAutoReopenInTx } from "@/lib/accounting/orders";

const billLineSchema = z.object({
  item_id: z.string().uuid().nullable().optional(),
  expense_account_id: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1).max(500),
  quantity: z.number().finite().positive(),
  unit_price: z.number().finite().min(0),
  gst_rate: z.number().finite().min(0).max(100),
  hsn_code: optionalTrimmedString,
  itc_eligible: z.boolean().optional().default(true),
});

const updateBillSchema = z
  .object({
    contact_id: z.string().uuid().optional(),
    bill_number: z.string().trim().min(1).max(100).optional(),
    bill_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "bill_date must be YYYY-MM-DD")
      .optional(),
    due_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "due_date must be YYYY-MM-DD")
      .nullable()
      .optional(),
    discount: z.number().finite().min(0).optional(),
    discount_type: z.enum(["flat", "percent"]).optional(),
    is_inter_state: z.boolean().optional(),
    place_of_supply: optionalTrimmedString,
    notes: optionalTrimmedString,
    items: z.array(billLineSchema).min(1).optional(),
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid bill id");

  const [billRes, itemsRes, paymentsRes, allocRes] = await Promise.all([
    query(
      `SELECT b.*, c.name AS contact_name, c.gstin AS contact_gstin,
              po.order_number AS purchase_order_number
       FROM accounting_bills b
       LEFT JOIN accounting_contacts c ON c.id = b.contact_id
       LEFT JOIN accounting_purchase_orders po ON po.id = b.purchase_order_id AND po.deleted_at IS NULL
       WHERE b.id = $1 AND b.user_id = $2 AND b.deleted_at IS NULL
       LIMIT 1`,
      [id, userId]
    ),
    query(
      `SELECT bi.*, a.name AS expense_account_name, a.code AS expense_account_code
       FROM accounting_bill_items bi
       LEFT JOIN accounting_accounts a ON a.id = bi.expense_account_id
       WHERE bi.bill_id = $1 AND bi.deleted_at IS NULL
       ORDER BY bi.created_at ASC`,
      [id]
    ),
    query(
      `SELECT *
       FROM accounting_payments
       WHERE bill_id = $1 AND user_id = $2 AND deleted_at IS NULL
       ORDER BY payment_date DESC, created_at DESC`,
      [id, userId]
    ),
    query(
      `SELECT a.id, a.vendor_credit_id, vc.vendor_credit_number,
              a.amount::text AS amount, a.allocation_date::text AS allocation_date,
              a.created_at
       FROM accounting_vendor_credit_allocations a
       INNER JOIN accounting_vendor_credits vc ON vc.id = a.vendor_credit_id
       WHERE a.bill_id = $1 AND a.user_id = $2 AND a.deleted_at IS NULL
       ORDER BY a.allocation_date DESC, a.created_at DESC`,
      [id, userId]
    ),
  ]);

  if (!billRes.rows[0]) return notFound("Bill");

  return NextResponse.json({
    success: true,
    bill: serializeBill(billRes.rows[0]),
    items: itemsRes.rows.map(serializeBillItem),
    payments: paymentsRes.rows.map(serializePayment),
    allocations: allocRes.rows,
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid bill id");

  const body = await request.json().catch(() => null);
  const parsed = updateBillSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid bill update");
  }

  const d = parsed.data;
  if (d.bill_date && isAfterTomorrow(d.bill_date)) {
    return badRequest("Bill date cannot be in the future (after tomorrow)");
  }

  try {
    const txResult = await withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        contact_id: string;
        bill_number: string;
        internal_number: string;
        status: string;
        bill_date: string;
        discount: string | number;
        discount_type: "flat" | "percent";
        is_inter_state: boolean;
      }>(
        `SELECT id, contact_id, bill_number, internal_number, status,
                bill_date::text AS bill_date, discount, discount_type, is_inter_state
         FROM accounting_bills
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      const existing = existingRes.rows[0];
      if (!existing) return { error: "Bill not found", status: 404 as const };

      const effectiveContactId = d.contact_id ?? existing.contact_id;
      const effectiveBillNumber = d.bill_number ?? existing.bill_number;
      const effectiveBillDate =
        d.bill_date ?? (formatPlainDate(existing.bill_date) || existing.bill_date.slice(0, 10));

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
      if (!contact) return { error: "Vendor contact not found", status: 404 as const };
      if (contact.type !== "vendor" && contact.type !== "both") {
        return {
          error: "Bills can only be recorded for vendor contacts",
          status: 400 as const,
        };
      }

      const dupRes = await client.query<{ id: string }>(
        `SELECT id
         FROM accounting_bills
         WHERE user_id = $1
           AND contact_id = $2
           AND lower(bill_number) = lower($3)
           AND id <> $4
           AND deleted_at IS NULL
         LIMIT 1`,
        [userId, effectiveContactId, effectiveBillNumber, id]
      );
      if (dupRes.rows[0]) {
        return {
          error: `Bill number "${effectiveBillNumber}" already exists for ${contact.name}`,
          status: 409 as const,
        };
      }

      const currLinesRes = await client.query<{
        item_id: string | null;
        expense_account_id: string | null;
        description: string;
        quantity: string | number;
        unit_price: string | number;
        gst_rate: string | number;
        hsn_code: string | null;
        itc_eligible: boolean;
      }>(
        `SELECT item_id, expense_account_id, description, quantity, unit_price,
                gst_rate, hsn_code, itc_eligible
         FROM accounting_bill_items
         WHERE bill_id = $1 AND deleted_at IS NULL
         ORDER BY created_at ASC`,
        [id]
      );

      const linesToUse = d.items
        ? d.items
        : currLinesRes.rows.map((r) => ({
            item_id: r.item_id,
            expense_account_id: r.expense_account_id,
            description: r.description,
            quantity: Number(r.quantity),
            unit_price: fromPaiseNumber(toPaise(r.unit_price)),
            gst_rate: fromPaiseNumber(toPaise(r.gst_rate)),
            hsn_code: r.hsn_code,
            itc_eligible: Boolean(r.itc_eligible),
          }));

      const effectiveDiscount =
        d.discount !== undefined
          ? d.discount
          : fromPaiseNumber(toPaise(existing.discount));
      const effectiveDiscountType = d.discount_type ?? existing.discount_type;
      const effectiveIsInterState =
        d.is_inter_state !== undefined
          ? d.is_inter_state
          : Boolean(existing.is_inter_state);

      const computed = computeInvoicePaise({
        items: linesToUse,
        discount: effectiveDiscount,
        discount_type: effectiveDiscountType,
        is_inter_state: effectiveIsInterState,
      });

      const [paidRes, allocRes] = await Promise.all([
        client.query<{ total_paid: string | number }>(
          `SELECT COALESCE(SUM(amount), 0) AS total_paid
           FROM accounting_payments
           WHERE bill_id = $1 AND user_id = $2 AND direction = 'paid' AND deleted_at IS NULL`,
          [id, userId]
        ),
        client.query<{ total_credited: string | number }>(
          `SELECT COALESCE(SUM(amount), 0) AS total_credited
           FROM accounting_vendor_credit_allocations
           WHERE bill_id = $1 AND user_id = $2 AND deleted_at IS NULL`,
          [id, userId]
        ),
      ]);
      const paidPaise = toPaise(paidRes.rows[0]?.total_paid ?? "0");
      const creditedPaise = toPaise(allocRes.rows[0]?.total_credited ?? "0");
      const settledPaise = paidPaise + creditedPaise;
      if (computed.total_paise < settledPaise) {
        return {
          error: `Bill total cannot be less than amount already paid and credited (₹${fromPaise(settledPaise)})`,
          status: 400 as const,
        };
      }

      // Validate items & expense accounts
      const itemIds = Array.from(
        new Set(linesToUse.map((l) => l.item_id).filter(Boolean) as string[])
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

      const purchasesAcc = await getAccountBySystemKey(
        userId,
        SYSTEM_KEYS.PURCHASES,
        client
      );
      const expAccIds = Array.from(
        new Set(
          linesToUse.map((l) => l.expense_account_id).filter(Boolean) as string[]
        )
      );
      if (expAccIds.length > 0) {
        const accRes = await client.query<{ id: string; type: string }>(
          `SELECT id, type
           FROM accounting_accounts
           WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
          [expAccIds, userId]
        );
        if (accRes.rows.length !== expAccIds.length) {
          return {
            error: "One or more expense accounts not found",
            status: 400 as const,
          };
        }
        for (const a of accRes.rows) {
          if (a.type !== "expense") {
            return {
              error: "Bill line expense_account_id must be an expense account",
              status: 400 as const,
            };
          }
        }
      }

      await client.query(
        `UPDATE accounting_bill_items
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE bill_id = $1 AND deleted_at IS NULL`,
        [id]
      );

      const lineMeta: BillPostingLineMeta[] = [];
      for (let i = 0; i < computed.items.length; i++) {
        const line = computed.items[i];
        const rawLine = linesToUse[i];
        const itemInfo = line.item_id ? itemMap.get(line.item_id) : undefined;
        const trackStock = Boolean(itemInfo?.track_stock);
        const expenseAccountId = trackStock
          ? null
          : rawLine.expense_account_id || purchasesAcc.id;
        const itcEligible = rawLine.itc_eligible ?? true;
        const hsn = line.hsn_code ?? itemInfo?.hsn_code ?? null;

        lineMeta.push({ trackStock, expenseAccountId, itcEligible });

        await client.query(
          `INSERT INTO accounting_bill_items (
             bill_id, item_id, expense_account_id, description, hsn_code,
             quantity, unit_price, gst_rate, itc_eligible,
             taxable_value, cgst_amount, sgst_amount, igst_amount, line_total
           )
           VALUES (
             $1, $2, $3, $4, $5,
             $6::numeric(12,3), $7::numeric, $8::numeric, $9,
             $10::numeric, $11::numeric, $12::numeric, $13::numeric, $14::numeric
           )`,
          [
            id,
            line.item_id,
            expenseAccountId,
            line.description,
            hsn,
            line.quantity,
            line.unit_price,
            line.gst_rate,
            itcEligible,
            line.taxable_value,
            line.cgst_amount,
            line.sgst_amount,
            line.igst_amount,
            line.line_total,
          ]
        );
      }

      const sets: string[] = [];
      const params: unknown[] = [id, userId];
      const pushField = (col: string, val: unknown) => {
        params.push(val);
        sets.push(`${col} = $${params.length}`);
      };

      if (d.contact_id !== undefined) {
        pushField("contact_id", d.contact_id);
        pushField("vendor_gstin_snapshot", contact.gstin ?? null);
      }
      if (d.bill_number !== undefined) pushField("bill_number", d.bill_number);
      if (d.bill_date !== undefined) pushField("bill_date", d.bill_date);
      if (d.due_date !== undefined) pushField("due_date", d.due_date);
      if (d.place_of_supply !== undefined) pushField("place_of_supply", d.place_of_supply);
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

      if (existing.status !== "draft" && existing.status !== "cancelled") {
        const posting = buildBillPosting({
          billNumber: effectiveBillNumber,
          billDate: effectiveBillDate,
          contactId: effectiveContactId,
          vendorName: contact.name,
          computed,
          lineMeta,
          createdBy: actorId,
        });
        const newEntryId = await repostSource(client, {
          userId,
          sourceType: "bill",
          sourceId: id,
          newPosting: posting,
          reversalDate: effectiveBillDate,
        });
        pushField("posted_entry_id", newEntryId);
      }

      sets.push("updated_at = NOW()");

      await client.query(
        `UPDATE accounting_bills
         SET ${sets.join(", ")}
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
        params
      );

      await recalculateBillPaymentStatePaise(client, userId, id);
      const affectedItems = new Set<string>();
      await applyBillStock(client, {
        userId,
        billId: id,
        affectedItemsOut: affectedItems,
      });
      await recostItems(client, { userId, itemIds: affectedItems, createdBy: actorId });

      const [updatedBill, updatedItems] = await Promise.all([
        client.query(
          `SELECT b.*, c.name AS contact_name, c.gstin AS contact_gstin
           FROM accounting_bills b
           LEFT JOIN accounting_contacts c ON c.id = b.contact_id
           WHERE b.id = $1 AND b.user_id = $2 LIMIT 1`,
          [id, userId]
        ),
        client.query(
          `SELECT * FROM accounting_bill_items
           WHERE bill_id = $1 AND deleted_at IS NULL
           ORDER BY created_at ASC`,
          [id]
        ),
      ]);

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "bill.update", entityType: "bill", entityId: id, entityLabel: existing.bill_number, before: { ...existing, lines: currLinesRes.rows }, after: { ...updatedBill.rows[0], lines: updatedItems.rows } });
      return {
        bill: serializeBill(updatedBill.rows[0]),
        items: updatedItems.rows.map(serializeBillItem),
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
      bill: txResult.bill,
      items: txResult.items,
      warnings: [],
    });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'bill', entityLabel: id, reason: 'Blocked save in locked period (bill)' });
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid bill id");

  try {
    const txResult = await withTransaction(async (client) => {
      const billRes = await client.query<{
        id: string;
        bill_date: string;
      }>(
        `SELECT id, bill_date::text AS bill_date
         FROM accounting_bills
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      const bill = billRes.rows[0];
      if (!bill) return { status: 404 as const, error: "Bill not found" };

      const [payCheck, allocCheck] = await Promise.all([
        client.query<{ id: string }>(
          `SELECT id FROM accounting_payments
           WHERE bill_id = $1 AND user_id = $2 AND deleted_at IS NULL
           LIMIT 1`,
          [id, userId]
        ),
        client.query<{ id: string }>(
          `SELECT id FROM accounting_vendor_credit_allocations
           WHERE bill_id = $1 AND user_id = $2 AND deleted_at IS NULL
           LIMIT 1`,
          [id, userId]
        ),
      ]);
      if (payCheck.rows[0] || allocCheck.rows[0]) {
        return {
          status: 400 as const,
          error: "Delete or unlink the payments and vendor credit allocations first.",
        };
      }

      await repostSource(client, {
        userId,
        sourceType: "bill",
        sourceId: id,
        newPosting: null,
        reversalDate: bill.bill_date.slice(0, 10),
      });

      await client.query(
        `UPDATE accounting_bills
         SET deleted_at = NOW(), posted_entry_id = NULL, updated_at = NOW()
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
        [id, userId]
      );

      await client.query(
        `UPDATE accounting_bill_items
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE bill_id = $1 AND deleted_at IS NULL`,
        [id]
      );

      const auditCtx = await buildAuditContext(request);
      if ((bill as { purchase_order_id?: string | null }).purchase_order_id) {
        await syncPurchaseOrderAutoReopenInTx(client, {
          userId,
          purchaseOrderId: String((bill as { purchase_order_id?: string | null }).purchase_order_id),
          triggerBillId: id,
          audit: auditCtx,
        });
      }

      const affectedItems = new Set<string>();
      await applyBillStock(client, {
        userId,
        billId: id,
        affectedItemsOut: affectedItems,
      });
      await recostItems(client, { userId, itemIds: affectedItems, createdBy: actorId });
      await recordAudit(client, { userId, actor: auditCtx, action: "bill.delete", entityType: "bill", entityId: id, before: { ...bill }, summary: `Bill ${id} deleted` });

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
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'bill', entityLabel: id, reason: 'Blocked save in locked period (bill)' });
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
