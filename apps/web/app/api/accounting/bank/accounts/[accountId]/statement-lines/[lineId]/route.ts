import { NextResponse } from "next/server";
import { withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { BankError, requireBankOrUpiAccount } from "@/lib/accounting/bank-import";
import { handleBankRouteError } from "@/lib/accounting/bank-http";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ accountId: string; lineId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { accountId, lineId } = await context.params;
  if (!uuidSchema.safeParse(accountId).success || !uuidSchema.safeParse(lineId).success) {
    return badRequest("Invalid accountId or lineId");
  }

  try {
    await withTransaction(async (client) => {
      await requireBankOrUpiAccount(userId, accountId, client);
      const res = await client.query<Record<string, unknown> & {
        id: string;
        match_id: string | null;
        reconciliation_id: string | null;
      }>(
        `SELECT *, match_id, reconciliation_id
         FROM accounting_bank_statement_lines
         WHERE id = $1 AND user_id = $2 AND account_id = $3 AND deleted_at IS NULL
         FOR UPDATE`,
        [lineId, userId, accountId]
      );
      const row = res.rows[0];
      if (!row) throw new BankError("Statement line not found", 404);
      if (row.reconciliation_id) {
        throw new BankError("Reconciled statement lines cannot be deleted", 409);
      }
      if (row.match_id) {
        throw new BankError("Unmatch the statement line before deleting it", 409);
      }

      await client.query(
        `UPDATE accounting_bank_statement_lines
         SET deleted_at = NOW()
         WHERE id = $1`,
        [lineId]
      );
      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "bank.statement_line_deleted", entityType: "bank_statement_line", entityId: lineId, before: { ...row }, summary: "Statement line deleted", related: { account_id: accountId } });
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
