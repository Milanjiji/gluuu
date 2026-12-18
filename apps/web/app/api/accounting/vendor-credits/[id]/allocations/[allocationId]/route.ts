import { NextResponse } from "next/server";
import {
  badRequest,
  requireAuthUser,
  serializeBill,
  serializeVendorCredit,
  uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  recalculateBillPaymentStatePaise,
  recalculateVendorCreditStatePaise,
} from "@/lib/accounting/postings";
import { withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";

export async function DELETE(request: Request,
  context: { params: Promise<{ id: string; allocationId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id, allocationId } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return badRequest("Invalid vendor credit id");
  }
  if (!uuidSchema.safeParse(allocationId).success) {
    return badRequest("Invalid allocation id");
  }

  const txResult = await withTransaction(async (client) => {
    const allocRes = await client.query<{
      id: string;
      bill_id: string;
    }>(
      `SELECT id, bill_id
       FROM accounting_vendor_credit_allocations
       WHERE id = $1
         AND vendor_credit_id = $2
         AND user_id = $3
         AND deleted_at IS NULL
       FOR UPDATE`,
      [allocationId, id, userId]
    );
    const alloc = allocRes.rows[0];
    if (!alloc) return { error: "Allocation not found", status: 404 as const };

    await client.query(
      `UPDATE accounting_vendor_credit_allocations
       SET deleted_at = NOW()
       WHERE id = $1 AND user_id = $2`,
      [allocationId, userId]
    );

    await Promise.all([
      recalculateVendorCreditStatePaise(client, userId, id),
      recalculateBillPaymentStatePaise(client, userId, alloc.bill_id),
    ]);

    const [updatedVc, updatedBill] = await Promise.all([
      client.query(
        `SELECT * FROM accounting_vendor_credits WHERE id = $1 AND user_id = $2`,
        [id, userId]
      ),
      client.query(
        `SELECT * FROM accounting_bills WHERE id = $1 AND user_id = $2`,
        [alloc.bill_id, userId]
      ),
    ]);

    await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "vendor_credit.unallocate", entityType: "vendor_credit", entityId: id, entityLabel: allocationId, before: { ...alloc }, summary: "Vendor credit allocation removed", related: { bill_id: alloc.bill_id } });
    return {
      vendor_credit: serializeVendorCredit(updatedVc.rows[0]),
      bill: serializeBill(updatedBill.rows[0]),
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
    bill: txResult.bill,
  });
}
