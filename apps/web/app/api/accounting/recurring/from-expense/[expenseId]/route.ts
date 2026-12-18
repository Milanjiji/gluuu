import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  notFound,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { todayInTimezone } from "@/lib/accounting/recurrence";

export async function POST(request: Request,
  context: { params: Promise<{ expenseId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { expenseId } = await context.params;
  if (!uuidSchema.safeParse(expenseId).success) {
    return badRequest("Invalid expense id");
  }

  const [expRes, settingsRes] = await Promise.all([
    query<{
      id: string;
      vendor_id: string | null;
      expense_account_id: string;
      amount: string | number;
      gst_amount: string | number;
      is_inter_state: boolean;
      payment_method: string;
      notes: string | null;
      expense_account_name: string | null;
    }>(
      `SELECT e.id, e.vendor_id, e.expense_account_id, e.amount, e.gst_amount,
              e.is_inter_state, e.payment_method, e.notes,
              a.name AS expense_account_name
       FROM accounting_expenses e
       LEFT JOIN accounting_accounts a ON a.id = e.expense_account_id
       WHERE e.id = $1 AND e.user_id = $2 AND e.deleted_at IS NULL
       LIMIT 1`,
      [expenseId, userId]
    ),
    query<{ timezone: string }>(
      `SELECT COALESCE(timezone, 'Asia/Kolkata') AS timezone
       FROM accounting_settings WHERE user_id = $1 LIMIT 1`,
      [userId]
    ),
  ]);

  const exp = expRes.rows[0];
  if (!exp) return notFound("Expense not found");
  const tz = settingsRes.rows[0]?.timezone || "Asia/Kolkata";

  return NextResponse.json({
    success: true,
    prefill: {
      kind: "expense",
      name: `Recurring: ${exp.expense_account_name || "Expense"}`,
      frequency_unit: "month",
      frequency_interval: 1,
      start_date: todayInTimezone(tz),
      payload: {
        expense_account_id: exp.expense_account_id,
        vendor_id: exp.vendor_id,
        amount: fromPaiseNumber(toPaise(exp.amount)),
        gst_amount: fromPaiseNumber(toPaise(exp.gst_amount)),
        is_inter_state: Boolean(exp.is_inter_state),
        payment_method: exp.payment_method,
        notes: exp.notes,
      },
    },
  });
}
