import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  EXPENSE_CATEGORIES,
  notFound,
  optionalTrimmedString,
  PAYMENT_METHODS,
  requireAuthUser,
  round2,
  serializeExpense,
  uuidSchema,
} from "@/lib/accounting/helpers";

const updateExpenseSchema = z
  .object({
    vendor_id: z.string().uuid().nullable().optional(),
    category: z.enum(EXPENSE_CATEGORIES).optional(),
    amount: z.number().finite().positive().optional(),
    gst_amount: z.number().finite().min(0).optional(),
    expense_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "expense_date must be YYYY-MM-DD")
      .optional(),
    payment_method: z.enum(PAYMENT_METHODS).optional(),
    notes: optionalTrimmedString,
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid expense id");

  const res = await query(
    `SELECT * FROM accounting_expenses WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1`,
    [id, userId]
  );
  if (!res.rows[0]) return notFound("Expense");

  return NextResponse.json({
    success: true,
    expense: serializeExpense(res.rows[0]),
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid expense id");

  const body = await request.json().catch(() => null);
  const parsed = updateExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid expense update");
  }

  const d = parsed.data;

  if (d.vendor_id) {
    const vendorRes = await query<{ id: string }>(
      `SELECT id FROM accounting_contacts
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       LIMIT 1`,
      [d.vendor_id, userId]
    );
    if (!vendorRes.rows[0]) return notFound("Vendor");
  }

  const sets: string[] = [];
  const params: unknown[] = [id, userId];
  const pushField = (col: string, val: unknown) => {
    params.push(val);
    sets.push(`${col} = $${params.length}`);
  };

  if (d.vendor_id !== undefined) pushField("vendor_id", d.vendor_id);
  if (d.category !== undefined) pushField("category", d.category);
  if (d.amount !== undefined) pushField("amount", round2(d.amount));
  if (d.gst_amount !== undefined) pushField("gst_amount", round2(d.gst_amount));
  if (d.expense_date !== undefined) pushField("expense_date", d.expense_date);
  if (d.payment_method !== undefined) pushField("payment_method", d.payment_method);
  if (d.notes !== undefined) pushField("notes", d.notes);
  sets.push("updated_at = NOW()");

  const res = await query(
    `UPDATE accounting_expenses
     SET ${sets.join(", ")}
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING *`,
    params
  );

  if (!res.rows[0]) return notFound("Expense");

  return NextResponse.json({
    success: true,
    expense: serializeExpense(res.rows[0]),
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid expense id");

  const res = await query(
    `UPDATE accounting_expenses
     SET deleted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [id, userId]
  );

  if (!res.rows[0]) return notFound("Expense");

  return NextResponse.json({ success: true });
}
