import { NextResponse } from "next/server";
import {
  badRequest,
  requireAuthUser,
  serializeCreditNote,
  serializeInvoice,
  uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  recalculateCreditNoteStatePaise,
  recalculateInvoicePaymentStatePaise,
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
  if (!uuidSchema.safeParse(id).success || !uuidSchema.safeParse(allocationId).success) {
    return badRequest("Invalid credit note or allocation id");
  }

  const txResult = await withTransaction(async (client) => {
    const allocRes = await client.query<{ id: string; invoice_id: string }>(
      `SELECT id, invoice_id
       FROM accounting_credit_note_allocations
       WHERE id = $1 AND credit_note_id = $2 AND user_id = $3 AND deleted_at IS NULL
       FOR UPDATE`,
      [allocationId, id, userId]
    );
    const alloc = allocRes.rows[0];
    if (!alloc) {
      return { error: "Allocation not found", status: 404 as const };
    }

    await client.query(
      `UPDATE accounting_credit_note_allocations
       SET deleted_at = NOW()
       WHERE id = $1 AND user_id = $2`,
      [allocationId, userId]
    );

    await recalculateCreditNoteStatePaise(client, userId, id);
    await recalculateInvoicePaymentStatePaise(client, userId, alloc.invoice_id);

    const [updatedCn, updatedInv] = await Promise.all([
      client.query(
        `SELECT cn.*, c.name AS contact_name, c.gstin AS contact_gstin, inv.invoice_number
         FROM accounting_credit_notes cn
         LEFT JOIN accounting_contacts c ON c.id = cn.contact_id
         LEFT JOIN accounting_invoices inv ON inv.id = cn.invoice_id
         WHERE cn.id = $1 AND cn.user_id = $2 LIMIT 1`,
        [id, userId]
      ),
      client.query(
        `SELECT * FROM accounting_invoices WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [alloc.invoice_id, userId]
      ),
    ]);

    await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "credit_note.unallocate", entityType: "credit_note", entityId: id, entityLabel: allocationId, before: { ...alloc }, summary: "Credit allocation removed", related: { invoice_id: alloc.invoice_id } });
    return {
      credit_note: serializeCreditNote(updatedCn.rows[0]),
      invoice: serializeInvoice(updatedInv.rows[0]),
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
    invoice: txResult.invoice,
  });
}
