import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/lib/db";
import {
  badRequest,
  formatPlainDate,
  requireAuthUser,
  serializeBill,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
  repostSource,
} from "@/lib/accounting/ledger";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  buildBillPosting,
  type BillPostingLineMeta,
} from "@/lib/accounting/postings";
import { applyBillStock } from "@/lib/accounting/stock";
import { recostItems, ValuationLockError } from "@/lib/accounting/valuation";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";
import {
  syncPurchaseOrderAutoCloseInTx,
  syncPurchaseOrderAutoReopenInTx,
  validateBillAgainstPurchaseOrderInTx,
} from "@/lib/accounting/orders";

const statusSchema = z.object({
  status: z.enum(["draft", "open", "cancelled"]),
});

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
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid bill status");
  }

  const nextStatus = parsed.data.status;

  try {
    const txResult = await withTransaction(async (client) => {
      const billRes = await client.query<{
        id: string;
        bill_number: string;
        contact_id: string;
        status: string;
        bill_date: string;
        discount: string | number;
        discount_type: "flat" | "percent";
        is_inter_state: boolean;
        purchase_order_id: string | null;
      }>(
        `SELECT id, bill_number, contact_id, status, bill_date::text AS bill_date,
                discount, discount_type, is_inter_state, purchase_order_id
         FROM accounting_bills
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      const bill = billRes.rows[0];
      if (!bill) return { status: 404 as const, error: "Bill not found" };

      if (bill.status === nextStatus) {
        return { bill: serializeBill(bill) };
      }

      // Allowed manual transitions: draft -> open, open -> cancelled, cancelled -> draft
      const allowed =
        (bill.status === "draft" && nextStatus === "open") ||
        (bill.status === "open" && nextStatus === "cancelled") ||
        (bill.status === "cancelled" && nextStatus === "draft");

      if (!allowed) {
        return {
          status: 400 as const,
          error: `Cannot change bill status from ${bill.status} to ${nextStatus}`,
        };
      }

      if (nextStatus === "cancelled" || nextStatus === "draft") {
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
      }

      const billDate = formatPlainDate(bill.bill_date) || bill.bill_date.slice(0, 10);
      let postedEntryId: string | null = null;

      if (nextStatus === "open") {
        const [contactRes, linesRes] = await Promise.all([
          client.query<{ name: string }>(
            `SELECT name FROM accounting_contacts WHERE id = $1 AND user_id = $2 LIMIT 1`,
            [bill.contact_id, userId]
          ),
          client.query<{
            item_id: string | null;
            expense_account_id: string | null;
            description: string;
            quantity: string | number;
            unit_price: string | number;
            gst_rate: string | number;
            hsn_code: string | null;
            itc_eligible: boolean;
            track_stock: boolean | null;
          }>(
            `SELECT bi.item_id, bi.expense_account_id, bi.description,
                    bi.quantity, bi.unit_price, bi.gst_rate, bi.hsn_code,
                    bi.itc_eligible, i.track_stock
             FROM accounting_bill_items bi
             LEFT JOIN accounting_items i ON i.id = bi.item_id AND i.user_id = $2
             WHERE bi.bill_id = $1 AND bi.deleted_at IS NULL
             ORDER BY bi.created_at ASC`,
            [id, userId]
          ),
        ]);

        const computed = computeInvoicePaise({
          items: linesRes.rows.map((r) => ({
            item_id: r.item_id,
            description: r.description,
            quantity: Number(r.quantity),
            unit_price: fromPaiseNumber(toPaise(r.unit_price)),
            gst_rate: fromPaiseNumber(toPaise(r.gst_rate)),
            hsn_code: r.hsn_code,
          })),
          discount: fromPaiseNumber(toPaise(bill.discount)),
          discount_type: bill.discount_type,
          is_inter_state: Boolean(bill.is_inter_state),
        });

        const lineMeta: BillPostingLineMeta[] = linesRes.rows.map((r) => ({
          trackStock: Boolean(r.track_stock),
          expenseAccountId: r.expense_account_id,
          itcEligible: Boolean(r.itc_eligible),
        }));

        const posting = buildBillPosting({
          billNumber: bill.bill_number,
          billDate,
          contactId: bill.contact_id,
          vendorName: contactRes.rows[0]?.name || "Vendor",
          computed,
          lineMeta,
          createdBy: actorId,
        });

        postedEntryId = await repostSource(client, {
          userId,
          sourceType: "bill",
          sourceId: id,
          newPosting: posting,
          reversalDate: billDate,
        });
      } else {
        await repostSource(client, {
          userId,
          sourceType: "bill",
          sourceId: id,
          newPosting: null,
          reversalDate: billDate,
        });
        postedEntryId = null;
      }

      const updated = await client.query(
        `UPDATE accounting_bills
         SET status = $3, posted_entry_id = $4, updated_at = NOW()
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         RETURNING *`,
        [id, userId, nextStatus, postedEntryId]
      );

      const auditCtx = await buildAuditContext(request);

      if (bill.purchase_order_id && bill.status === "cancelled" && nextStatus !== "cancelled") {
        const linesRes = await client.query<{
          purchase_order_item_id: string | null;
          quantity: string | number;
        }>(
          `SELECT purchase_order_item_id, quantity FROM accounting_bill_items WHERE bill_id = $1 AND deleted_at IS NULL`,
          [id]
        );
        const val = await validateBillAgainstPurchaseOrderInTx(client, {
          userId,
          purchaseOrderId: bill.purchase_order_id,
          excludeBillId: id,
          lines: linesRes.rows.map((l) => ({
            purchase_order_item_id: l.purchase_order_item_id,
            quantity: Number(l.quantity),
          })),
        });
        if (!val.ok) return { status: val.status, error: val.error };
      }

      if (bill.purchase_order_id) {
        if (nextStatus === "cancelled") {
          await syncPurchaseOrderAutoReopenInTx(client, {
            userId,
            purchaseOrderId: bill.purchase_order_id,
            triggerBillId: id,
            audit: auditCtx,
          });
        } else {
          await syncPurchaseOrderAutoCloseInTx(client, {
            userId,
            purchaseOrderId: bill.purchase_order_id,
            triggerBillId: id,
            audit: auditCtx,
          });
        }
      }

      const affectedItems = new Set<string>();
      await applyBillStock(client, {
        userId,
        billId: id,
        affectedItemsOut: affectedItems,
      });
      await recostItems(client, { userId, itemIds: affectedItems, createdBy: actorId });

      await recordAudit(client, { userId, actor: auditCtx, action: "bill.status_change", entityType: "bill", entityId: id, entityLabel: bill.bill_number, before: { status: bill.status }, after: { status: nextStatus }, summary: `Status changed from ${bill.status} to ${nextStatus}`, related: { ledger_entry_ids: postedEntryId ? [postedEntryId] : [] } });
      return { bill: serializeBill(updated.rows[0]) };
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
