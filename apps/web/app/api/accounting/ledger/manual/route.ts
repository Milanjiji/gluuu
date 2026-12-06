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
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"]);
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
    const entryId = await withTransaction((client) =>
      postEntry(client, {
        userId,
        entryDate,
        narration: d.narration,
        sourceType: "manual",
        createdBy: userId,
        lines: parsedLines,
      })
    );

    return NextResponse.json(
      { success: true, entry_id: entryId },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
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
