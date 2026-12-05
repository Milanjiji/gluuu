import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import {
  badRequest,
  notFound,
  optionalTrimmedString,
  requireAuthUser,
  round2,
  toNum,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const ACCOUNTS = ["cash", "bank", "upi"] as const;

const updateTransferSchema = z
  .object({
    from_account: z.enum(ACCOUNTS).optional(),
    to_account: z.enum(ACCOUNTS).optional(),
    amount: z.number().finite().positive().optional(),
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
    amount: toNum(row.amount),
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid transfer id");

  const res = await query(
    `SELECT * FROM accounting_transfers WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1`,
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
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid transfer id");

  const body = await request.json().catch(() => null);
  const parsed = updateTransferSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid transfer update");
  }

  const existingRes = await query<{
    from_account: string;
    to_account: string;
  }>(
    `SELECT from_account, to_account
     FROM accounting_transfers
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [id, userId]
  );
  const existing = existingRes.rows[0];
  if (!existing) return notFound("Transfer");

  const d = parsed.data;
  const nextFrom = d.from_account ?? existing.from_account;
  const nextTo = d.to_account ?? existing.to_account;
  if (nextFrom === nextTo) {
    return badRequest("Source and destination accounts must be different");
  }

  const sets: string[] = [];
  const params: unknown[] = [id, userId];
  const pushField = (col: string, val: unknown) => {
    params.push(val);
    sets.push(`${col} = $${params.length}`);
  };

  if (d.from_account !== undefined) pushField("from_account", d.from_account);
  if (d.to_account !== undefined) pushField("to_account", d.to_account);
  if (d.amount !== undefined) pushField("amount", round2(d.amount));
  if (d.transfer_date !== undefined) pushField("transfer_date", d.transfer_date);
  if (d.notes !== undefined) pushField("notes", d.notes);
  sets.push("updated_at = NOW()");

  const res = await query(
    `UPDATE accounting_transfers
     SET ${sets.join(", ")}
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING *`,
    params
  );

  if (!res.rows[0]) return notFound("Transfer");

  return NextResponse.json({
    success: true,
    transfer: serializeTransfer(res.rows[0]),
  });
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid transfer id");

  const res = await query(
    `UPDATE accounting_transfers
     SET deleted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [id, userId]
  );

  if (!res.rows[0]) return notFound("Transfer");

  return NextResponse.json({ success: true });
}
