import { NextResponse } from "next/server";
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
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import {
  buildExpensePosting,
  isAfterTomorrow,
  postEntry,
} from "@/lib/accounting/postings";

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
  notes: optionalTrimmedString,
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"]);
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
      `SELECT e.*, c.name AS vendor_name, a.name AS expense_account_name, a.code AS expense_account_code
       FROM accounting_expenses e
       LEFT JOIN accounting_contacts c ON c.id = e.vendor_id
       LEFT JOIN accounting_accounts a ON a.id = e.expense_account_id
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
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid expense data");
  }

  const d = parsed.data;
  let amountPaise: number;
  let gstPaise: number;
  try {
    amountPaise = toPaise(d.amount);
    gstPaise = toPaise(d.gst_amount);
  } catch (err: unknown) {
    return badRequest(err instanceof Error ? err.message : "Invalid expense amount");
  }
  if (amountPaise <= 0) return badRequest("Amount before GST must be greater than 0");
  if (gstPaise < 0) return badRequest("GST amount cannot be negative");

  const expenseDate = d.expense_date || new Date().toISOString().slice(0, 10);
  if (isAfterTomorrow(expenseDate)) {
    return badRequest("Expense date cannot be in the future (after tomorrow)");
  }

  const igstPaise = d.is_inter_state ? gstPaise : 0;
  const cgstPaise = d.is_inter_state ? 0 : Math.floor(gstPaise / 2);
  const sgstPaise = d.is_inter_state ? 0 : gstPaise - cgstPaise;

  try {
    const txResult = await withTransaction(async (client) => {
      const accRes = await client.query<{
        id: string;
        name: string;
        type: string;
        is_active: boolean;
      }>(
        `SELECT id, name, type, is_active
         FROM accounting_accounts
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [d.expense_account_id, userId]
      );
      const expenseAcc = accRes.rows[0];
      if (!expenseAcc) {
        return { error: "Expense account not found", status: 404 as const };
      }
      if (expenseAcc.type !== "expense") {
        return { error: "Chosen account must be of type expense", status: 400 as const };
      }
      if (!expenseAcc.is_active) {
        return { error: "Cannot post to an inactive expense account", status: 400 as const };
      }

      let vendorName: string | null = null;
      if (d.vendor_id) {
        const vendorRes = await client.query<{ id: string; name: string }>(
          `SELECT id, name FROM accounting_contacts
           WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
           LIMIT 1`,
          [d.vendor_id, userId]
        );
        if (!vendorRes.rows[0]) {
          return { error: "Vendor not found", status: 404 as const };
        }
        vendorName = vendorRes.rows[0].name;
      }

      const res = await client.query<{ id: string; [key: string]: unknown }>(
        `INSERT INTO accounting_expenses (
           user_id, vendor_id, expense_account_id, amount, gst_amount,
           is_inter_state, cgst_amount, sgst_amount, igst_amount,
           expense_date, payment_method, notes
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::date, $11, $12)
         RETURNING *`,
        [
          userId,
          d.vendor_id ?? null,
          d.expense_account_id,
          fromPaise(amountPaise),
          fromPaise(gstPaise),
          d.is_inter_state,
          fromPaise(cgstPaise),
          fromPaise(sgstPaise),
          fromPaise(igstPaise),
          expenseDate,
          d.payment_method,
          d.notes ?? null,
        ]
      );
      const expense = res.rows[0];

      const posting = buildExpensePosting({
        expenseDate,
        expenseAccountId: expenseAcc.id,
        expenseAccountName: expenseAcc.name,
        amountPaise,
        cgstPaise,
        sgstPaise,
        igstPaise,
        paymentMethod: d.payment_method,
        vendorId: d.vendor_id ?? null,
        vendorName,
        createdBy: userId,
      });

      await postEntry(client, {
        ...posting,
        userId,
        sourceType: "expense",
        sourceId: expense.id,
      });

      return {
        expense: serializeExpense({
          ...expense,
          vendor_name: vendorName,
          expense_account_name: expenseAcc.name,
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
      { success: true, expense: txResult.expense },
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
