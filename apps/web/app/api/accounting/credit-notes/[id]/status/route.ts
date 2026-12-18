import { NextResponse } from "next/server";
import { z } from "zod";
import {
  CreditNoteValidationError,
  syncCreditNotePostingsAndStock,
  validateLinkedInvoiceCreditLimits,
} from "@/lib/accounting/credit-notes";
import {
  badRequest,
  requireAuthUser,
  serializeCreditNote,
  uuidSchema,
} from "@/lib/accounting/helpers";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { toPaise } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { recalculateCreditNoteStatePaise } from "@/lib/accounting/postings";
import { ValuationLockError } from "@/lib/accounting/valuation";
import { withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";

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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid credit note id");

  const body = await request.json().catch(() => null);
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid status");
  }

  const nextStatus = parsed.data.status;

  try {
    const txResult = await withTransaction(async (client) => {
      const cnRes = await client.query<{
        id: string;
        status: string;
        contact_id: string;
        invoice_id: string | null;
        total: string;
        amount_applied: string;
        amount_refunded: string;
      }>(
        `SELECT id, status, contact_id, invoice_id,
                total::text AS total,
                amount_applied::text AS amount_applied,
                amount_refunded::text AS amount_refunded
         FROM accounting_credit_notes
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      const cn = cnRes.rows[0];
      if (!cn) return { error: "Credit note not found", status: 404 as const };

      if (cn.status === nextStatus) {
        return { credit_note: serializeCreditNote(cn) };
      }

      const allowed =
        (cn.status === "draft" && nextStatus === "open") ||
        (cn.status === "open" && nextStatus === "cancelled") ||
        (cn.status === "cancelled" && nextStatus === "draft");

      if (!allowed) {
        return {
          error: `Cannot change status from ${cn.status} to ${nextStatus}`,
          status: 400 as const,
        };
      }

      const hasSettlements =
        toPaise(cn.amount_applied) > 0 || toPaise(cn.amount_refunded) > 0;
      if (hasSettlements && (nextStatus === "cancelled" || nextStatus === "draft")) {
        return {
          error: "Remove the allocations and refunds first.",
          status: 400 as const,
        };
      }

      if (cn.status === "cancelled" && nextStatus === "draft" && cn.invoice_id) {
        const itemsRes = await client.query<{
          invoice_item_id: string | null;
          quantity: string;
        }>(
          `SELECT invoice_item_id, quantity::numeric(12,3)::text AS quantity
           FROM accounting_credit_note_items
           WHERE credit_note_id = $1 AND deleted_at IS NULL`,
          [id]
        );
        await validateLinkedInvoiceCreditLimits(client, {
          userId,
          invoiceId: cn.invoice_id,
          contactId: cn.contact_id,
          excludeCreditNoteId: id,
          lines: itemsRes.rows,
          newTotalPaise: toPaise(cn.total),
        });
      }

      await client.query(
        `UPDATE accounting_credit_notes
         SET status = $3, updated_at = NOW()
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
        [id, userId, nextStatus]
      );

      await recalculateCreditNoteStatePaise(client, userId, id);
      await syncCreditNotePostingsAndStock(client, {
        userId,
        creditNoteId: id,
        createdBy: actorId,
      });

      const updated = await client.query(
        `SELECT cn.*, c.name AS contact_name, c.gstin AS contact_gstin, inv.invoice_number
         FROM accounting_credit_notes cn
         LEFT JOIN accounting_contacts c ON c.id = cn.contact_id
         LEFT JOIN accounting_invoices inv ON inv.id = cn.invoice_id
         WHERE cn.id = $1 AND cn.user_id = $2 LIMIT 1`,
        [id, userId]
      );

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "credit_note.status_change", entityType: "credit_note", entityId: id, before: { status: cn.status }, after: { status: nextStatus }, summary: `Status changed from ${cn.status} to ${nextStatus}`, related: { invoice_id: cn.invoice_id } });
      return { credit_note: serializeCreditNote(updated.rows[0]) };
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
    });
  } catch (err: unknown) {
    if (err instanceof CreditNoteValidationError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.status }
      );
    }
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'credit_note', entityLabel: id, reason: 'Blocked save in locked period (credit_note)' });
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
