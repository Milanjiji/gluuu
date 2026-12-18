import { NextResponse } from "next/server";
import { z } from "zod";
import {
  badRequest,
  optionalTrimmedString,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
  postEntry,
  reverseEntry,
} from "@/lib/accounting/ledger";
import { toPaise } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";

const correctLineSchema = z.object({
  accountId: uuidSchema,
  debit: z.union([z.string(), z.number()]).optional().default("0"),
  credit: z.union([z.string(), z.number()]).optional().default("0"),
  contactId: uuidSchema.nullable().optional(),
  narration: optionalTrimmedString,
});

const correctEntrySchema = z.object({
  entry_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "entry_date must be YYYY-MM-DD")
    .optional(),
  narration: z.string().trim().min(1, "Narration is required").max(500),
  lines: z.array(correctLineSchema).min(2, "Entry must have at least 2 lines"),
});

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

  const body = await request.json().catch(() => null);
  const parsed = correctEntrySchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid correction payload");
  }

  const d = parsed.data;
  let parsedLines;
  try {
    parsedLines = d.lines.map((l, idx) => {
      const debitPaise = toPaise(l.debit);
      const creditPaise = toPaise(l.credit);
      if (debitPaise < 0 || creditPaise < 0) {
        throw new Error(`Line ${idx + 1}: amounts cannot be negative`);
      }
      return {
        accountId: l.accountId,
        debitPaise,
        creditPaise,
        contactId: l.contactId ?? null,
        narration: l.narration ?? null,
      };
    });
  } catch (err: unknown) {
    return badRequest(err instanceof Error ? err.message : "Invalid line amount");
  }

  try {
    const result = await withTransaction(async (client) => {
      const origRes = await client.query<{
        id: string;
        entry_date: string;
        source_type: string;
        reversed_by_entry_id: string | null;
      }>(
        `SELECT id, entry_date::text AS entry_date, source_type, reversed_by_entry_id
         FROM accounting_ledger_entries
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [id, userId]
      );
      const orig = origRes.rows[0];
      if (!orig) {
        throw new LedgerValidationError("Ledger entry not found", 404);
      }
      if (orig.source_type !== "manual") {
        throw new LedgerValidationError(
          "Only manual journal entries can be corrected via this endpoint",
          400
        );
      }
      if (orig.reversed_by_entry_id) {
        throw new LedgerValidationError(
          "This entry has already been reversed",
          409
        );
      }

      const newDate = d.entry_date || orig.entry_date.slice(0, 10);
      const reversalId = await reverseEntry(client, {
        userId,
        entryId: id,
        entryDate: newDate,
        createdBy: actorId,
      });

      const newEntryId = await postEntry(client, {
        userId,
        entryDate: newDate,
        narration: d.narration,
        sourceType: "manual",
        voucherType: "journal",
        createdBy: actorId,
        lines: parsedLines,
      });

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "ledger.correct", entityType: "ledger_entry", entityId: newEntryId, entityLabel: d.narration.slice(0,80), summary: `Ledger entry corrected: ${d.narration.slice(0,80)}`, after: { narration: d.narration, lines: parsedLines.map(l=>({account_id:l.accountId,debit_paise:String(l.debitPaise),credit_paise:String(l.creditPaise)})) }, related: { ledger_entry_ids: [newEntryId, reversalId, id] } });
      return { reversalId, newEntryId };
    });

    return NextResponse.json(
      {
        success: true,
        reversal_entry_id: result.reversalId,
        entry_id: result.newEntryId,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) { await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'ledger_entry', entityLabel: id, reason: 'Blocked save in locked period (correction)' });
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof LedgerImbalanceError) {
      return NextResponse.json(
        {
          success: false,
          error: err.message,
          difference_paise: err.differencePaise,
        },
        { status: 400 }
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
