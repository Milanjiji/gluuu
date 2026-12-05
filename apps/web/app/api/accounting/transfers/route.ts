import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import {
  badRequest,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser,
  round2,
  toNum,
} from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const ACCOUNTS = ["cash", "bank", "upi"] as const;

const createTransferSchema = z
  .object({
    from_account: z.enum(ACCOUNTS),
    to_account: z.enum(ACCOUNTS),
    amount: z.number().finite().positive("Amount must be greater than 0"),
    transfer_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "transfer_date must be YYYY-MM-DD")
      .optional(),
    notes: optionalTrimmedString,
  })
  .refine((d) => d.from_account !== d.to_account, {
    message: "Source and destination accounts must be different",
  });

function serializeTransfer(row: Record<string, unknown>) {
  return {
    ...row,
    amount: toNum(row.amount),
  };
}

export async function GET(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);
  const from = url.searchParams.get("from")?.trim() || "";
  const to = url.searchParams.get("to")?.trim() || "";

  const conditions = ["user_id = $1", "deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (from) {
    params.push(from);
    conditions.push(`transfer_date >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    conditions.push(`transfer_date <= $${params.length}::date`);
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total FROM accounting_transfers WHERE ${where}`,
      params
    ),
    query(
      `SELECT * FROM accounting_transfers
       WHERE ${where}
       ORDER BY transfer_date DESC, created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);

  return NextResponse.json({
    success: true,
    transfers: listRes.rows.map(serializeTransfer),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createTransferSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid transfer data");
  }

  const d = parsed.data;
  const res = await query(
    `INSERT INTO accounting_transfers (
       user_id, from_account, to_account, amount, transfer_date, notes
     )
     VALUES ($1, $2, $3, $4, COALESCE($5::date, CURRENT_DATE), $6)
     RETURNING *`,
    [
      userId,
      d.from_account,
      d.to_account,
      round2(d.amount),
      d.transfer_date ?? null,
      d.notes ?? null,
    ]
  );

  return NextResponse.json(
    { success: true, transfer: serializeTransfer(res.rows[0]) },
    { status: 201 }
  );
}
