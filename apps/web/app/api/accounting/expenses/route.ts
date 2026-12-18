import { NextResponse } from "next/server";
import { buildAuditContext, recordBlockedAttempt } from "@/lib/accounting/audit";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  optionalTrimmedString,
  parsePagination,
  PAYMENT_METHODS,
  requireAuthUser,
  serializeExpense,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { createExpenseInTx } from "@/lib/accounting/expenses";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";

const createExpenseSchema = z.object({
  vendor_id: z.string().uuid().nullable().optional(),
  expense_account_id: z.string().uuid("Valid expense account is required"),
  amount: z.union([z.number().finite().positive(), z.string().trim().min(1)]),
  gst_amount: z
    .union([z.number().finite().min(0), z.string().trim().min(1)])
    .optional()
    .default(0),
  is_inter_state: z.boolean().optional().default(false),
  expense_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "expense_date must be YYYY-MM-DD")
    .optional(),
  payment_method: z.enum(PAYMENT_METHODS).optional().default("cash"),
  bank_account_id: z.string().uuid().nullable().optional(),
  notes: optionalTrimmedString,
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);
  const expenseAccountId = url.searchParams.get("expense_account_id")?.trim() || "";
  const from = url.searchParams.get("from")?.trim() || "";
  const to = url.searchParams.get("to")?.trim() || "";
  const search = url.searchParams.get("search")?.trim() || "";

  const conditions = ["e.user_id = $1", "e.deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (expenseAccountId) {
    if (!uuidSchema.safeParse(expenseAccountId).success) {
      return badRequest("Invalid expense_account_id filter");
    }
    params.push(expenseAccountId);
    conditions.push(`e.expense_account_id = $${params.length}`);
  }
  if (from) {
    params.push(from);
    conditions.push(`e.expense_date >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    conditions.push(`e.expense_date <= $${params.length}::date`);
  }
  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(COALESCE(e.notes, '') ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx} OR COALESCE(a.name, '') ILIKE $${idx})`
    );
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total
       FROM accounting_expenses e
       LEFT JOIN accounting_contacts c ON c.id = e.vendor_id
       LEFT JOIN accounting_accounts a ON a.id = e.expense_account_id
       WHERE ${where}`,
      params
    ),
    query(
      `SELECT e.*, c.name AS vendor_name, a.name AS expense_account_name, a.code AS expense_account_code,
              rp.name AS recurring_profile_name
       FROM accounting_expenses e
       LEFT JOIN accounting_contacts c ON c.id = e.vendor_id
       LEFT JOIN accounting_accounts a ON a.id = e.expense_account_id
       LEFT JOIN accounting_recurring_profiles rp ON rp.id = e.recurring_profile_id AND rp.deleted_at IS NULL
       WHERE ${where}
       ORDER BY e.expense_date DESC, e.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);

  return NextResponse.json({
    success: true,
    expenses: listRes.rows.map(serializeExpense),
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
  const parsed = createExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid expense data");
  }

  const d = parsed.data;

  try {
    const auditCtx = await buildAuditContext(request);
    const txResult = await withTransaction((client) =>
      createExpenseInTx(client, { userId, data: d, audit: auditCtx })
    );

    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json(
      { success: true, expense: txResult.expense },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
      await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'expense', reason: 'Blocked save in locked period (expense)' });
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
