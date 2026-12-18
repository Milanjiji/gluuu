import type { PoolClient } from "pg";
import { serializeExpense } from "@/lib/accounting/helpers";
import { postEntry } from "@/lib/accounting/ledger";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import {
  buildExpensePosting,
  isAfterTomorrow,
  validateCashBankUpiAccount,
} from "@/lib/accounting/postings";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";

export interface CreateExpenseTxInput {
  vendor_id?: string | null;
  expense_account_id: string;
  amount: number | string;
  gst_amount?: number | string;
  is_inter_state?: boolean;
  expense_date?: string;
  payment_method: "cash" | "upi" | "bank_transfer" | "card" | "cheque" | "other";
  bank_account_id?: string | null;
  notes?: string | null;
}

export type CreateExpenseTxResult =
  | { expense: ReturnType<typeof serializeExpense> & { id: string }; entryId: string }
  | { error: string; status: 400 | 404 };

export async function createExpenseInTx(
  client: PoolClient,
  params: {
    userId: string;
    data: CreateExpenseTxInput;
    recurringProfileId?: string | null;
    afterWriteHook?: (client: PoolClient, expenseId: string) => Promise<void>;
    audit?: AuditContext | null;
  }
): Promise<CreateExpenseTxResult> {
  const { userId, data: d, recurringProfileId = null, afterWriteHook, audit = null } = params;

  let amountPaise: number;
  let gstPaise: number;
  try {
    amountPaise = toPaise(d.amount);
    gstPaise = toPaise(d.gst_amount ?? 0);
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : "Invalid expense amount",
      status: 400,
    };
  }
  if (amountPaise <= 0) {
    return { error: "Amount before GST must be greater than 0", status: 400 };
  }
  if (gstPaise < 0) {
    return { error: "GST amount cannot be negative", status: 400 };
  }

  const now = new Date();
  const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
  const expenseDate = d.expense_date || localToday;
  if (isAfterTomorrow(expenseDate)) {
    return {
      error: "Expense date cannot be in the future (after tomorrow)",
      status: 400,
    };
  }

  const isInterState = Boolean(d.is_inter_state);
  const igstPaise = isInterState ? gstPaise : 0;
  const cgstPaise = isInterState ? 0 : Math.floor(gstPaise / 2);
  const sgstPaise = isInterState ? 0 : gstPaise - cgstPaise;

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
    return { error: "Expense account not found", status: 404 };
  }
  if (expenseAcc.type !== "expense") {
    return { error: "Chosen account must be of type expense", status: 400 };
  }
  if (!expenseAcc.is_active) {
    return { error: "Cannot post to an inactive expense account", status: 400 };
  }

  let vendorName: string | null = null;
  if (d.vendor_id) {
    const vendorRes = await client.query<{
      id: string;
      name: string;
      is_active: boolean;
    }>(
      `SELECT id, name, is_active FROM accounting_contacts
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       LIMIT 1`,
      [d.vendor_id, userId]
    );
    if (!vendorRes.rows[0]) {
      return { error: "Vendor not found", status: 404 };
    }
    if (!vendorRes.rows[0].is_active) {
      return { error: "Selected vendor is inactive", status: 400 };
    }
    vendorName = vendorRes.rows[0].name;
  }

  if (d.bank_account_id) {
    const bankCheck = await validateCashBankUpiAccount(client, {
      userId,
      accountId: d.bank_account_id,
    });
    if ("error" in bankCheck) return bankCheck;
  }

  const res = await client.query<{ id: string; [key: string]: unknown }>(
    `INSERT INTO accounting_expenses (
       user_id, vendor_id, expense_account_id, amount, gst_amount,
       is_inter_state, cgst_amount, sgst_amount, igst_amount,
       expense_date, payment_method, bank_account_id, notes, recurring_profile_id
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::date, $11, $12, $13, $14)
     RETURNING *`,
    [
      userId,
      d.vendor_id ?? null,
      d.expense_account_id,
      fromPaise(amountPaise),
      fromPaise(gstPaise),
      isInterState,
      fromPaise(cgstPaise),
      fromPaise(sgstPaise),
      fromPaise(igstPaise),
      expenseDate,
      d.payment_method,
      d.bank_account_id ?? null,
      d.notes ?? null,
      recurringProfileId,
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
    bankAccountId: d.bank_account_id ?? null,
    vendorId: d.vendor_id ?? null,
    vendorName,
    createdBy: audit ? audit.actorUserId : userId,
  });

  const entryId = await postEntry(client, {
    ...posting,
    userId,
    sourceType: "expense",
    sourceId: expense.id,
  });

  await recordAudit(client, {
    userId, actor: audit, source: audit?.source ?? (recurringProfileId ? "recurring" : undefined),
    action: "expense.create", entityType: "expense", entityId: expense.id,
    entityLabel: `Expense ${fromPaise(amountPaise)} (${expenseAcc.name})`,
    summary: `Expense of Rs ${fromPaise(amountPaise)} recorded`,
    after: { ...expense },
    related: { ledger_entry_ids: [entryId], vendor_id: d.vendor_id ?? null, ...(recurringProfileId ? { recurring_profile_id: recurringProfileId } : {}) },
  });
  if (afterWriteHook) {
    await afterWriteHook(client, expense.id);
  }

  return {
    expense: {
      ...serializeExpense({
        ...expense,
        vendor_name: vendorName,
        expense_account_name: expenseAcc.name,
      }),
      id: expense.id,
    },
    entryId,
  };
}
