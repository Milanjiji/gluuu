import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import {
  badRequest,
  formatPlainDate,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser } from "@/lib/accounting/helpers";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { createTransferInTx } from "@/lib/accounting/transfers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { buildAuditContext } from "@/lib/accounting/audit";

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
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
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
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createTransferSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid transfer data");
  }

  const d = parsed.data;

  try {
    const auditCtx = await buildAuditContext(request);
    const txResult = await withTransaction((client) =>
      createTransferInTx(client, { userId, data: d, audit: auditCtx })
    );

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
