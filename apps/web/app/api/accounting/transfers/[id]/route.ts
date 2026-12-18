import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import {
  badRequest,
  formatPlainDate,
  notFound,
  optionalTrimmedString,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { fromPaise, fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import {
  buildTransferPosting,
  checkSourceHasReconciledLines,
  isAfterTomorrow,
  RECONCILED_EDIT_WARNING,
  repostSource,
} from "@/lib/accounting/postings";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";

const ALLOWED_TRANSFER_SUBTYPES = new Set(["cash", "bank", "upi"]);

const updateTransferSchema = z
  .object({
    from_account_id: z.string().uuid().optional(),
    to_account_id: z.string().uuid().optional(),
    amount: z
      .union([z.number().finite().positive(), z.string().trim().min(1)])
      .optional(),
    transfer_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "transfer_date must be YYYY-MM-DD")
      .optional(),
    notes: optionalTrimmedString,
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field is required to update",
  });

function serializeTransfer(row: Record<string, unknown>) {
  return {
    ...row,
    transfer_date: formatPlainDate(row.transfer_date) ?? row.transfer_date,
    amount: fromPaiseNumber(toPaise((row.amount as string | number) ?? 0)),
  };
}

export async function GET(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid transfer id");

  const res = await query(
    `SELECT t.*,
            fa.name AS from_account_name, fa.code AS from_account_code,
            ta.name AS to_account_name, ta.code AS to_account_code
     FROM accounting_transfers t
     LEFT JOIN accounting_accounts fa ON fa.id = t.from_account_id
     LEFT JOIN accounting_accounts ta ON ta.id = t.to_account_id
     WHERE t.id = $1 AND t.user_id = $2 AND t.deleted_at IS NULL
     LIMIT 1`,
    [id, userId]
  );
  if (!res.rows[0]) return notFound("Transfer");

  return NextResponse.json({
    success: true,
    transfer: serializeTransfer(res.rows[0]),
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid transfer id");

  const body = await request.json().catch(() => null);
  const parsed = updateTransferSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid transfer update");
  }

  const d = parsed.data;
  if (d.transfer_date !== undefined && isAfterTomorrow(d.transfer_date)) {
    return badRequest("Transfer date cannot be in the future (after tomorrow)");
  }

  try {
    const txResult = await withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        from_account_id: string;
        to_account_id: string;
        amount: string | number;
        transfer_date: string;
        notes: string | null;
      }>(
        `SELECT id, from_account_id, to_account_id, amount,
                transfer_date::text AS transfer_date, notes
         FROM accounting_transfers
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      const existing = existingRes.rows[0];
      if (!existing) return { error: "Transfer not found", status: 404 as const };

      const fromId = d.from_account_id ?? existing.from_account_id;
      const toId = d.to_account_id ?? existing.to_account_id;
      if (fromId === toId) {
        return {
          error: "Source and destination accounts must be different",
          status: 400 as const,
        };
      }

      const amountPaise =
        d.amount !== undefined ? toPaise(d.amount) : toPaise(existing.amount);
      if (amountPaise <= 0) {
        return { error: "Amount must be greater than 0", status: 400 as const };
      }

      const transferDate = d.transfer_date ?? existing.transfer_date.slice(0, 10);
      const notes = d.notes !== undefined ? d.notes : existing.notes;

      const accsRes = await client.query<{
        id: string;
        name: string;
        type: string;
        subtype: string | null;
        is_active: boolean;
      }>(
        `SELECT id, name, type, subtype, is_active
         FROM accounting_accounts
         WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
        [[fromId, toId], userId]
      );
      const fromAcc = accsRes.rows.find((a) => a.id === fromId);
      const toAcc = accsRes.rows.find((a) => a.id === toId);
      if (!fromAcc || !toAcc) {
        return { error: "Account not found", status: 404 as const };
      }
      if (!fromAcc.is_active || !toAcc.is_active) {
        return { error: "Cannot transfer using an inactive account", status: 400 as const };
      }
      if (
        fromAcc.type !== "asset" ||
        toAcc.type !== "asset" ||
        !ALLOWED_TRANSFER_SUBTYPES.has(fromAcc.subtype || "") ||
        !ALLOWED_TRANSFER_SUBTYPES.has(toAcc.subtype || "")
      ) {
        return {
          error: "Transfers are only allowed between cash, bank, and UPI asset accounts",
          status: 400 as const,
        };
      }

      const updatedRes = await client.query(
        `UPDATE accounting_transfers
         SET from_account_id = $3,
             to_account_id = $4,
             amount = $5,
             transfer_date = $6::date,
             notes = $7,
             updated_at = NOW()
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         RETURNING *`,
        [id, userId, fromId, toId, fromPaise(amountPaise), transferDate, notes]
      );

      const posting = buildTransferPosting({
        transferDate,
        fromAccountId: fromAcc.id,
        fromAccountName: fromAcc.name,
        toAccountId: toAcc.id,
        toAccountName: toAcc.name,
        amountPaise,
        notes,
        createdBy: actorId,
      });

      const hadReconciled = await checkSourceHasReconciledLines(client, {
        userId,
        sourceType: "transfer",
        sourceId: id,
      });

      await repostSource(client, {
        userId,
        sourceType: "transfer",
        sourceId: id,
        newPosting: posting,
        reversalDate: transferDate,
      });

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "transfer.update", entityType: "transfer", entityId: id, before: { ...existing }, after: { ...updatedRes.rows[0] }, summary: "Transfer updated" });
      return {
        transfer: serializeTransfer({
          ...updatedRes.rows[0],
          from_account_name: fromAcc.name,
          to_account_name: toAcc.name,
        }),
        warnings: hadReconciled ? [RECONCILED_EDIT_WARNING] : [],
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
      transfer: txResult.transfer,
      warnings: txResult.warnings,
    });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
      await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'transfer', entityLabel: id, reason: 'Blocked save in locked period (transfer)' });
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid transfer id");

  try {
    const deleted = await withTransaction(async (client) => {
      const res = await client.query<{ id: string; transfer_date: string }>(
        `UPDATE accounting_transfers
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         RETURNING id, transfer_date::text AS transfer_date`,
        [id, userId]
      );
      const row = res.rows[0];
      if (!row) return false;

      const hadReconciled = await checkSourceHasReconciledLines(client, {
        userId,
        sourceType: "transfer",
        sourceId: id,
      });

      await repostSource(client, {
        userId,
        sourceType: "transfer",
        sourceId: id,
        newPosting: null,
        reversalDate: row.transfer_date.slice(0, 10),
      });
      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "transfer.delete", entityType: "transfer", entityId: id, before: { id, transfer_date: row.transfer_date }, summary: `Transfer ${id} deleted` });
      return { found: true as const, hadReconciled };
    });

    if (!deleted) return notFound("Transfer");

    return NextResponse.json({
      success: true,
      warnings: deleted.hadReconciled ? [RECONCILED_EDIT_WARNING] : [],
    });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
      await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'transfer', entityLabel: id, reason: 'Blocked save in locked period (transfer)' });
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
