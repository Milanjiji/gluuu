import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import {
  badRequest,
  formatPlainDate,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser,
} from "@/lib/accounting/helpers";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { fromPaise, fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { localTodayIso } from "@/lib/accounting/stock";
import {
  buildTransferPosting,
  isAfterTomorrow,
  postEntry,
} from "@/lib/accounting/postings";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const ALLOWED_TRANSFER_SUBTYPES = new Set(["cash", "bank", "upi"]);

const createTransferSchema = z
  .object({
    from_account_id: z.string().uuid("Valid source account is required"),
    to_account_id: z.string().uuid("Valid destination account is required"),
    amount: z.union([z.number().finite().positive(), z.string().trim().min(1)]),
    transfer_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "transfer_date must be YYYY-MM-DD")
      .optional(),
    notes: optionalTrimmedString,
  })
  .refine((d) => d.from_account_id !== d.to_account_id, {
    message: "Source and destination accounts must be different",
  });

function serializeTransfer(row: Record<string, unknown>) {
  return {
    ...row,
    transfer_date: formatPlainDate(row.transfer_date) ?? row.transfer_date,
    amount: fromPaiseNumber(toPaise((row.amount as string | number) ?? 0)),
  };
}

export async function GET(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);
  const from = url.searchParams.get("from")?.trim() || "";
  const to = url.searchParams.get("to")?.trim() || "";

  const conditions = ["t.user_id = $1", "t.deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (from) {
    params.push(from);
    conditions.push(`t.transfer_date >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    conditions.push(`t.transfer_date <= $${params.length}::date`);
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total FROM accounting_transfers t WHERE ${where}`,
      params
    ),
    query(
      `SELECT t.*,
              fa.name AS from_account_name, fa.code AS from_account_code,
              ta.name AS to_account_name, ta.code AS to_account_code
       FROM accounting_transfers t
       LEFT JOIN accounting_accounts fa ON fa.id = t.from_account_id
       LEFT JOIN accounting_accounts ta ON ta.id = t.to_account_id
       WHERE ${where}
       ORDER BY t.transfer_date DESC, t.created_at DESC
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
  let amountPaise: number;
  try {
    amountPaise = toPaise(d.amount);
  } catch (err: unknown) {
    return badRequest(err instanceof Error ? err.message : "Invalid amount");
  }
  if (amountPaise <= 0) return badRequest("Amount must be greater than 0");

  const transferDate = d.transfer_date || localTodayIso();
  if (isAfterTomorrow(transferDate)) {
    return badRequest("Transfer date cannot be in the future (after tomorrow)");
  }

  try {
    const txResult = await withTransaction(async (client) => {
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
        [[d.from_account_id, d.to_account_id], userId]
      );
      const fromAcc = accsRes.rows.find((a) => a.id === d.from_account_id);
      const toAcc = accsRes.rows.find((a) => a.id === d.to_account_id);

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

      const res = await client.query<{ id: string; [key: string]: unknown }>(
        `INSERT INTO accounting_transfers (
           user_id, from_account_id, to_account_id, amount, transfer_date, notes
         )
         VALUES ($1, $2, $3, $4, $5::date, $6)
         RETURNING *`,
        [
          userId,
          d.from_account_id,
          d.to_account_id,
          fromPaise(amountPaise),
          transferDate,
          d.notes ?? null,
        ]
      );
      const transfer = res.rows[0];

      const posting = buildTransferPosting({
        transferDate,
        fromAccountId: fromAcc.id,
        fromAccountName: fromAcc.name,
        toAccountId: toAcc.id,
        toAccountName: toAcc.name,
        amountPaise,
        notes: d.notes ?? null,
        createdBy: userId,
      });

      await postEntry(client, {
        ...posting,
        userId,
        sourceType: "transfer",
        sourceId: transfer.id,
      });

      return {
        transfer: serializeTransfer({
          ...transfer,
          from_account_name: fromAcc.name,
          to_account_name: toAcc.name,
        }),
      };
    });

    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json(
      { success: true, transfer: txResult.transfer },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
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
