import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  requireAuthUser,
  serializeInvoice,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { buildInvoicePosting, repostSource } from "@/lib/accounting/postings";
import { applyInvoiceStock } from "@/lib/accounting/stock";
import { recostItems, ValuationLockError } from "@/lib/accounting/valuation";
import { revertLinkedEstimateOnInvoiceCancelOrDelete } from "@/lib/accounting/invoices";
import {
  syncSalesOrderAutoCloseInTx,
  syncSalesOrderAutoReopenInTx,
  validateInvoiceAgainstSalesOrderInTx,
} from "@/lib/accounting/orders";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";

const statusSchema = z.object({
  status: z.enum(["draft", "sent", "cancelled"]),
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid invoice id");

  const body = await request.json().catch(() => null);
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(
      parsed.error.issues[0]?.message ||
        "Status can only be set to draft, sent, or cancelled manually"
    );
  }

  const nextStatus = parsed.data.status;

  try {
    const txResult = await withTransaction(async (client) => {
      const invRes = await client.query<{
        id: string;
        invoice_number: string;
        contact_id: string;
        status: string;
        issue_date: string;
        discount: string | number;
        discount_type: "flat" | "percent";
        is_inter_state: boolean;
        sales_order_id: string | null;
      }>(
        `SELECT id, invoice_number, contact_id, status, issue_date::text AS issue_date,
                discount, discount_type, is_inter_state, sales_order_id
         FROM accounting_invoices
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      const inv = invRes.rows[0];
      if (!inv) {
        return { status: 404 as const, error: "Invoice not found" };
      }

      if (inv.status === nextStatus) {
        const cur = await client.query(
          `SELECT * FROM accounting_invoices WHERE id = $1 AND user_id = $2`,
          [id, userId]
        );
        return { invoice: serializeInvoice(cur.rows[0]) };
      }

      const payCheck = await client.query<{ id: string }>(
        `SELECT id FROM accounting_payments
         WHERE invoice_id = $1 AND user_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [id, userId]
      );
      const hasPayments = Boolean(payCheck.rows[0]);

      if (hasPayments && (nextStatus === "cancelled" || nextStatus === "draft")) {
        return {
          status: 400 as const,
          error: "Delete or unlink the payments first.",
        };
      }

      // Allowed manual transitions:
      // draft -> sent
      // sent -> cancelled
      // cancelled -> draft
      // sent -> draft (only if no payments, checked above)
      const allowed =
        (inv.status === "draft" && nextStatus === "sent") ||
        (inv.status === "sent" && nextStatus === "cancelled") ||
        (inv.status === "cancelled" && nextStatus === "draft") ||
        (inv.status === "sent" && nextStatus === "draft");

      if (!allowed) {
        return {
          status: 400 as const,
          error: `Cannot change invoice status from ${inv.status} to ${nextStatus}`,
        };
      }

      const issueDate = inv.issue_date.slice(0, 10);
      let postedEntryId: string | null = null;

      if (nextStatus === "sent") {
        const [contactRes, linesRes] = await Promise.all([
          client.query<{ name: string }>(
            `SELECT name FROM accounting_contacts WHERE id = $1 AND user_id = $2 LIMIT 1`,
            [inv.contact_id, userId]
          ),
          client.query<{
            item_id: string | null;
            description: string;
            quantity: string | number;
            unit_price: string | number;
            gst_rate: string | number;
            hsn_code: string | null;
          }>(
            `SELECT item_id, description, quantity, unit_price, gst_rate, hsn_code
             FROM accounting_invoice_items
             WHERE invoice_id = $1 AND deleted_at IS NULL
             ORDER BY created_at ASC`,
            [id]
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
          discount: fromPaiseNumber(toPaise(inv.discount as string | number)),
          discount_type: inv.discount_type,
          is_inter_state: Boolean(inv.is_inter_state),
        });

        const posting = buildInvoicePosting({
          invoiceNumber: inv.invoice_number,
          issueDate,
          contactId: inv.contact_id,
          customerName: contactRes.rows[0]?.name || "Customer",
          computed,
          createdBy: actorId,
        });

        postedEntryId = await repostSource(client, {
          userId,
          sourceType: "invoice",
          sourceId: id,
          newPosting: posting,
          reversalDate: issueDate,
        });
      } else {
        // Moving to draft or cancelled: reverse any live posting
        await repostSource(client, {
          userId,
          sourceType: "invoice",
          sourceId: id,
          newPosting: null,
          reversalDate: issueDate,
        });
        postedEntryId = null;
      }

      const updated = await client.query(
        `UPDATE accounting_invoices
         SET status = $3, posted_entry_id = $4, updated_at = NOW()
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         RETURNING *`,
        [id, userId, nextStatus, postedEntryId]
      );

      const auditCtx = await buildAuditContext(request);

      if (inv.sales_order_id && inv.status === "cancelled" && nextStatus !== "cancelled") {
        const linesRes = await client.query<{
          sales_order_item_id: string | null;
          quantity: string | number;
        }>(
          `SELECT sales_order_item_id, quantity FROM accounting_invoice_items WHERE invoice_id = $1 AND deleted_at IS NULL`,
          [id]
        );
        const val = await validateInvoiceAgainstSalesOrderInTx(client, {
          userId,
          salesOrderId: inv.sales_order_id,
          excludeInvoiceId: id,
          lines: linesRes.rows.map((l) => ({
            sales_order_item_id: l.sales_order_item_id,
            quantity: Number(l.quantity),
          })),
        });
        if (!val.ok) return { status: val.status, error: val.error };
      }

      if (nextStatus === "cancelled") {
        await revertLinkedEstimateOnInvoiceCancelOrDelete(client, {
          userId,
          invoiceId: id,
        });
        if (inv.sales_order_id) {
          await syncSalesOrderAutoReopenInTx(client, {
            userId,
            salesOrderId: inv.sales_order_id,
            triggerInvoiceId: id,
            audit: auditCtx,
          });
        }
      } else if (inv.sales_order_id) {
        await syncSalesOrderAutoCloseInTx(client, {
          userId,
          salesOrderId: inv.sales_order_id,
          triggerInvoiceId: id,
          audit: auditCtx,
        });
      }

      const affectedItems = new Set<string>();
      const warnings = await applyInvoiceStock(client, {
        userId,
        invoiceId: id,
        affectedItemsOut: affectedItems,
      });
      await recostItems(client, { userId, itemIds: affectedItems, createdBy: actorId });

      await recordAudit(client, { userId, actor: auditCtx, action: 'invoice.status_change', entityType: 'invoice', entityId: id, entityLabel: inv.invoice_number, before: { status: inv.status }, after: { status: nextStatus }, summary: `Status changed from ${inv.status} to ${nextStatus}`, related: { ledger_entry_ids: postedEntryId ? [postedEntryId] : [] } });
      return { invoice: serializeInvoice(updated.rows[0]), warnings };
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
      warnings: txResult.warnings,
    });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'invoice', entityLabel: id, reason: 'Blocked save in locked period (invoice)' });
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
