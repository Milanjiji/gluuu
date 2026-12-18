import { NextResponse } from "next/server";
import { z } from "zod";
import {
  badRequest,
  requireAuthUser,
  serializeVendorCredit,
  uuidSchema,
} from "@/lib/accounting/helpers";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { toPaise } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { recalculateVendorCreditStatePaise } from "@/lib/accounting/postings";
import { ValuationLockError } from "@/lib/accounting/valuation";
import {
  syncVendorCreditPostingsAndStock,
  validateLinkedBillCreditLimits,
  VendorCreditValidationError,
} from "@/lib/accounting/vendor-credits";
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
  if (!uuidSchema.safeParse(id).success) {
    return badRequest("Invalid vendor credit id");
  }

  const body = await request.json().catch(() => null);
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid status");
  }

  const nextStatus = parsed.data.status;

  try {
    const txResult = await withTransaction(async (client) => {
      const vcRes = await client.query<{
        id: string;
        status: string;
        contact_id: string;
        bill_id: string | null;
        total: string;
        amount_applied: string;
        amount_refunded: string;
      }>(
        `SELECT id, status, contact_id, bill_id,
                total::text AS total,
                amount_applied::text AS amount_applied,
                amount_refunded::text AS amount_refunded
         FROM accounting_vendor_credits
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      const vc = vcRes.rows[0];
      if (!vc) return { error: "Vendor credit not found", status: 404 as const };

      if (vc.status === nextStatus) {
        return { vendor_credit: serializeVendorCredit(vc), warnings: [] };
      }

      const allowed =
        (vc.status === "draft" && nextStatus === "open") ||
        (vc.status === "open" && nextStatus === "cancelled") ||
        (vc.status === "cancelled" && nextStatus === "draft");

      if (!allowed) {
        return {
          error: `Cannot change status from ${vc.status} to ${nextStatus}`,
          status: 400 as const,
        };
      }

      const hasSettlements =
        toPaise(vc.amount_applied) > 0 || toPaise(vc.amount_refunded) > 0;
      if (hasSettlements && (nextStatus === "cancelled" || nextStatus === "draft")) {
        return {
          error: "Remove the allocations and refunds first.",
          status: 400 as const,
        };
      }

      if (vc.status === "cancelled" && nextStatus === "draft" && vc.bill_id) {
        const itemsRes = await client.query<{
          bill_item_id: string | null;
          quantity: string;
        }>(
          `SELECT bill_item_id, quantity::numeric(12,3)::text AS quantity
           FROM accounting_vendor_credit_items
           WHERE vendor_credit_id = $1 AND deleted_at IS NULL`,
          [id]
        );
        await validateLinkedBillCreditLimits(client, {
          userId,
          billId: vc.bill_id,
          contactId: vc.contact_id,
          excludeVendorCreditId: id,
          lines: itemsRes.rows,
          newTotalPaise: toPaise(vc.total),
        });
      }

      await client.query(
        `UPDATE accounting_vendor_credits
         SET status = $1, updated_at = NOW()
         WHERE id = $2 AND user_id = $3`,
        [nextStatus, id, userId]
      );

      await recalculateVendorCreditStatePaise(client, userId, id);
      const { warnings } = await syncVendorCreditPostingsAndStock(client, {
        userId,
        vendorCreditId: id,
        createdBy: actorId,
      });

      const updated = await client.query(
        `SELECT vc.*, c.name AS contact_name, c.gstin AS contact_gstin
         FROM accounting_vendor_credits vc
         LEFT JOIN accounting_contacts c ON c.id = vc.contact_id
         WHERE vc.id = $1 AND vc.user_id = $2`,
        [id, userId]
      );

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "vendor_credit.status_change", entityType: "vendor_credit", entityId: id, before: { status: vc.status }, after: { status: nextStatus }, summary: `Status changed from ${vc.status} to ${nextStatus}`, related: { contact_id: vc.contact_id, bill_id: vc.bill_id } });
      return {
        vendor_credit: serializeVendorCredit(updated.rows[0]),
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
