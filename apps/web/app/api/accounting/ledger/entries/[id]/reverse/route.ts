import { NextResponse } from "next/server";
import { z } from "zod";
import {
  badRequest,
  optionalTrimmedString,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import {
  LedgerValidationError,
  PeriodLockedError,
  reverseEntry,
} from "@/lib/accounting/ledger";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";

const reverseSchema = z
  .object({
    entry_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "entry_date must be YYYY-MM-DD")
      .optional(),
    narration: optionalTrimmedString,
  })
  .optional()
  .default({});

export async function POST(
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
    return badRequest("Invalid entry id");
  }

  const rawBody = await request.json().catch(() => ({}));
  const parsed = reverseSchema.safeParse(rawBody ?? {});
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid reversal payload");
  }

  try {
    const reversalId = await withTransaction(async (client) => {
      const rid = await reverseEntry(client, {
        userId,
        entryId: id,
        entryDate: parsed.data.entry_date,
        narration: parsed.data.narration ?? undefined,
        createdBy: actorId,
      });
      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "ledger.reverse", entityType: "ledger_entry", entityId: rid, entityLabel: `Reversal of ${id}`, summary: `Ledger entry ${id} reversed`, related: { ledger_entry_ids: [rid, id] } });
      return rid;
    });

    return NextResponse.json(
      { success: true, reversal_entry_id: reversalId },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) { await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'ledger_entry', entityLabel: id, reason: 'Blocked save in locked period (reversal)' });
      return NextResponse.json(
        { success: false, error: err.message },
        { status: 409 }
      );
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
