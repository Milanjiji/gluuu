import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  EXPENSE_CATEGORIES,
  optionalTrimmedString,
  parsePagination,
  PAYMENT_METHODS,
  requireAuthUser,
  round2,
  serializeExpense,
} from "@/lib/accounting/helpers";

const createExpenseSchema = z.object({
  vendor_id: z.string().uuid().nullable().optional(),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.number().finite().positive("Amount must be greater than 0"),
  gst_amount: z.number().finite().min(0).optional().default(0),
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

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);
  const category = url.searchParams.get("category")?.trim() || "";
  const from = url.searchParams.get("from")?.trim() || "";
  const to = url.searchParams.get("to")?.trim() || "";
  const search = url.searchParams.get("search")?.trim() || "";

  const conditions = ["e.user_id = $1", "e.deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (
    category &&
    (EXPENSE_CATEGORIES as readonly string[]).includes(category)
  ) {
    params.push(category);
    conditions.push(`e.category = $${params.length}`);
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
      `(COALESCE(e.notes, '') ILIKE $${idx} OR e.category ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx})`
    );
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total
       FROM accounting_expenses e
       LEFT JOIN accounting_contacts c ON c.id = e.vendor_id
       WHERE ${where}`,
      params
    ),
    query(
      `SELECT e.*, c.name AS vendor_name
       FROM accounting_expenses e
       LEFT JOIN accounting_contacts c ON c.id = e.vendor_id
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

  if (d.vendor_id) {
    const vendorRes = await query<{ id: string }>(
      `SELECT id FROM accounting_contacts
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       LIMIT 1`,
      [d.vendor_id, userId]
    );
    if (!vendorRes.rows[0]) {
      return NextResponse.json(
        { success: false, error: "Vendor not found" },
        { status: 404 }
      );
    }
  }

  const res = await query(
    `INSERT INTO accounting_expenses (
       user_id, vendor_id, category, amount, gst_amount,
       expense_date, payment_method, notes
     )
     VALUES ($1, $2, $3, $4, $5, COALESCE($6::date, CURRENT_DATE), $7, $8)
     RETURNING *`,
    [
      userId,
      d.vendor_id ?? null,
      d.category,
      round2(d.amount),
      round2(d.gst_amount),
      d.expense_date ?? null,
      d.payment_method,
      d.notes ?? null,
    ]
  );

  return NextResponse.json(
    { success: true, expense: serializeExpense(res.rows[0]) },
    { status: 201 }
  );
}
