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
} from "@/lib/accounting/ledger";
import { toPaise } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";

const manualLineSchema = z.object({
  accountId: uuidSchema,
  debit: z.union([z.string(), z.number()]).optional().default("0"),
  credit: z.union([z.string(), z.number()]).optional().default("0"),
  contactId: uuidSchema.nullable().optional(),
  narration: optionalTrimmedString,
});

const manualEntrySchema = z.object({
  entry_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "entry_date must be YYYY-MM-DD")
    .optional(),
  narration: z.string().trim().min(1, "Narration is required").max(500),
  lines: z
    .array(manualLineSchema)
    .min(2, "Manual entry must have at least 2 lines"),
});

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = manualEntrySchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid manual entry");
  }

  const d = parsed.data;
  const entryDate = d.entry_date || new Date().toISOString().slice(0, 10);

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
    const entryId = await withTransaction(async (client) => {
      const id2 = await postEntry(client, {
        userId,
        entryDate,
        narration: d.narration,
        sourceType: "manual",
        createdBy: actorId,
        lines: parsedLines,
      });
      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "ledger.manual_create", entityType: "ledger_entry", entityId: id2, entityLabel: d.narration.slice(0,80), summary: `Manual journal posted: ${d.narration.slice(0,80)}`, after: { entry_date: entryDate, narration: d.narration, lines: parsedLines.map(l=>({account_id:l.accountId,debit_paise:String(l.debitPaise),credit_paise:String(l.creditPaise)})) }, related: { ledger_entry_ids: [id2] } });
      return id2;
    });

    return NextResponse.json(
      { success: true, entry_id: entryId },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) { await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'ledger_entry', reason: 'Blocked save in locked period (manual journal)' });
      return NextResponse.json(
        { success: false, error: err.message },
        { status: 409 }
      );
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
