import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import {
  badRequest,
  notFound,
  requireAuthUser,
  round2,
  toNum,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const journalLineSchema = z.object({
  account_name: z.string().trim().min(1, "Account name is required").max(120),
  is_debit: z.boolean(),
  amount: z.number().finite().positive("Line amount must be greater than 0"),
});

const updateJournalSchema = z
  .object({
    entry_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "entry_date must be YYYY-MM-DD")
      .optional(),
    narration: z.string().trim().min(1).max(500).optional(),
    lines: z.array(journalLineSchema).min(2).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field is required to update",
  });

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid journal id");

  const [entryRes, linesRes] = await Promise.all([
    query(
      `SELECT * FROM accounting_journal_entries WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1`,
      [id, userId]
    ),
    query<{
      id: string;
      entry_id: string;
      account_name: string;
      is_debit: boolean;
      amount: string | number;
    }>(
      `SELECT id, entry_id, account_name, is_debit, amount
       FROM accounting_journal_lines
       WHERE entry_id = $1
       ORDER BY is_debit DESC, id ASC`,
      [id]
    ),
  ]);

  if (!entryRes.rows[0]) return notFound("Journal entry");

  return NextResponse.json({
    success: true,
    entry: {
      ...entryRes.rows[0],
      lines: linesRes.rows.map((l) => ({
        ...l,
        amount: toNum(l.amount),
      })),
    },
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid journal id");

  const body = await request.json().catch(() => null);
  const parsed = updateJournalSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid journal update");
  }

  const d = parsed.data;
  if (d.lines) {
    let debits = 0;
    let credits = 0;
    for (const l of d.lines) {
      const amt = round2(l.amount);
      if (l.is_debit) debits = round2(debits + amt);
      else credits = round2(credits + amt);
    }
    if (debits !== credits) {
      return badRequest(
        `Journal entry is not balanced: debits ₹${debits.toFixed(
          2
        )} ≠ credits ₹${credits.toFixed(2)}`
      );
    }
  }

  const updated = await withTransaction(async (client) => {
    const existingRes = await client.query<{ id: string }>(
      `SELECT id FROM accounting_journal_entries
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [id, userId]
    );
    if (!existingRes.rows[0]) return null;

    const sets: string[] = [];
    const params: unknown[] = [id, userId];
    if (d.entry_date !== undefined) {
      params.push(d.entry_date);
      sets.push(`entry_date = $${params.length}`);
    }
    if (d.narration !== undefined) {
      params.push(d.narration);
      sets.push(`narration = $${params.length}`);
    }
    sets.push("updated_at = NOW()");

    const entryRes = await client.query(
      `UPDATE accounting_journal_entries
       SET ${sets.join(", ")}
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       RETURNING *`,
      params
    );

    if (d.lines) {
      await client.query(
        `DELETE FROM accounting_journal_lines WHERE entry_id = $1`,
        [id]
      );
      for (const l of d.lines) {
        await client.query(
          `INSERT INTO accounting_journal_lines (entry_id, account_name, is_debit, amount)
           VALUES ($1, $2, $3, $4)`,
          [id, l.account_name, l.is_debit, round2(l.amount)]
        );
      }
    }

    const linesRes = await client.query<{
      id: string;
      entry_id: string;
      account_name: string;
      is_debit: boolean;
      amount: string | number;
    }>(
      `SELECT id, entry_id, account_name, is_debit, amount
       FROM accounting_journal_lines
       WHERE entry_id = $1
       ORDER BY is_debit DESC, id ASC`,
      [id]
    );

    return {
      ...entryRes.rows[0],
      lines: linesRes.rows.map((l) => ({
        ...l,
        amount: toNum(l.amount),
      })),
    };
  });

  if (!updated) return notFound("Journal entry");

  return NextResponse.json({ success: true, entry: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid journal id");

  const res = await query(
    `UPDATE accounting_journal_entries
     SET deleted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [id, userId]
  );

  if (!res.rows[0]) return notFound("Journal entry");

  return NextResponse.json({ success: true });
}
