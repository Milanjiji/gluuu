import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import {
  badRequest,
  requireAuthUser,
  round2,
  toNum,
} from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const dateParamSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid 'asof' date (expected YYYY-MM-DD)");

const EXPENSE_LABELS: Record<string, string> = {
  rent: "Rent",
  salary: "Salary",
  travel: "Travel",
  office: "Office",
  utilities: "Utilities",
  other: "Other",
};

export async function GET(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const rawAsof = url.searchParams.get("asof")?.trim() || "";
  if (rawAsof && !dateParamSchema.safeParse(rawAsof).success) {
    return badRequest("Invalid 'asof' date (expected YYYY-MM-DD)");
  }

  const asof = rawAsof || new Date().toISOString().slice(0, 10);

  const [
    paymentsRes,
    transfersRes,
    invoicesRes,
    expensesRes,
    contactsRes,
    journalRes,
  ] = await Promise.all([
    query<{
      method: string;
      direction: string;
      total: string | number;
    }>(
      `SELECT method, direction, COALESCE(SUM(amount), 0) AS total
       FROM accounting_payments
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND payment_date <= $2::date
       GROUP BY method, direction`,
      [userId, asof]
    ),
    query<{
      from_account: string;
      to_account: string;
      total: string | number;
    }>(
      `SELECT from_account, to_account, COALESCE(SUM(amount), 0) AS total
       FROM accounting_transfers
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND transfer_date <= $2::date
       GROUP BY from_account, to_account`,
      [userId, asof]
    ),
    query<{
      subtotal: string | number;
      discount: string | number;
      discount_type: "flat" | "percent";
      tax_total: string | number;
      total: string | number;
      amount_paid: string | number;
    }>(
      `SELECT subtotal, discount, discount_type, tax_total, total, amount_paid
       FROM accounting_invoices
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND status IN ('sent', 'partially_paid', 'paid')
         AND issue_date <= $2::date`,
      [userId, asof]
    ),
    query<{
      category: string;
      total: string | number;
    }>(
      `SELECT category, COALESCE(SUM(amount), 0) AS total
       FROM accounting_expenses
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND expense_date <= $2::date
       GROUP BY category`,
      [userId, asof]
    ),
    query<{
      type: string;
      total_opening: string | number;
    }>(
      `SELECT type, COALESCE(SUM(opening_balance), 0) AS total_opening
       FROM accounting_contacts
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND opening_balance > 0
       GROUP BY type`,
      [userId]
    ),
    query<{
      account_name: string;
      is_debit: boolean;
      total: string | number;
    }>(
      `SELECT l.account_name, l.is_debit, COALESCE(SUM(l.amount), 0) AS total
       FROM accounting_journal_lines l
       INNER JOIN accounting_journal_entries e ON e.id = l.entry_id
       WHERE e.user_id = $1
         AND e.deleted_at IS NULL
         AND e.entry_date <= $2::date
       GROUP BY l.account_name, l.is_debit`,
      [userId, asof]
    ),
  ]);

  const rowMap = new Map<
    string,
    { account: string; debit: number; credit: number; isAuto: boolean; isJournal: boolean }
  >();

  const addAmount = (
    account: string,
    side: "debit" | "credit",
    amount: number,
    source: "auto" | "journal"
  ) => {
    const amt = round2(amount);
    if (amt <= 0) return;
    const existing = rowMap.get(account) || {
      account,
      debit: 0,
      credit: 0,
      isAuto: false,
      isJournal: false,
    };
    if (side === "debit") {
      existing.debit = round2(existing.debit + amt);
    } else {
      existing.credit = round2(existing.credit + amt);
    }
    if (source === "auto") existing.isAuto = true;
    else existing.isJournal = true;
    rowMap.set(account, existing);
  };

  const addSigned = (account: string, net: number, source: "auto" | "journal") => {
    const rounded = round2(net);
    if (rounded > 0) addAmount(account, "debit", rounded, source);
    else if (rounded < 0) addAmount(account, "credit", Math.abs(rounded), source);
  };

  // 1-3. Cash, Bank, UPI from payments + contra transfers
  const payBucket = { cash: 0, bank: 0, upi: 0 };
  for (const r of paymentsRes.rows) {
    const amt = toNum(r.total);
    const signed = r.direction === "received" ? amt : -amt;
    if (r.method === "cash") payBucket.cash = round2(payBucket.cash + signed);
    else if (r.method === "upi") payBucket.upi = round2(payBucket.upi + signed);
    else payBucket.bank = round2(payBucket.bank + signed);
  }
  for (const t of transfersRes.rows) {
    const amt = toNum(t.total);
    if (t.to_account === "cash") payBucket.cash = round2(payBucket.cash + amt);
    if (t.to_account === "bank") payBucket.bank = round2(payBucket.bank + amt);
    if (t.to_account === "upi") payBucket.upi = round2(payBucket.upi + amt);
    if (t.from_account === "cash") payBucket.cash = round2(payBucket.cash - amt);
    if (t.from_account === "bank") payBucket.bank = round2(payBucket.bank - amt);
    if (t.from_account === "upi") payBucket.upi = round2(payBucket.upi - amt);
  }

  addSigned("Cash", payBucket.cash, "auto");
  addSigned("Bank", payBucket.bank, "auto");
  addSigned("UPI", payBucket.upi, "auto");

  // 4, 8, 9. Accounts Receivable, Sales, GST Output from billable invoices
  let arTotal = 0;
  let salesTotal = 0;
  let gstOutputTotal = 0;

  for (const inv of invoicesRes.rows) {
    const subtotal = toNum(inv.subtotal);
    const discount = toNum(inv.discount);
    const discountAmt =
      inv.discount_type === "percent"
        ? round2(subtotal * (Math.min(discount, 100) / 100))
        : round2(Math.min(discount, subtotal));
    const taxable = round2(Math.max(0, subtotal - discountAmt));
    const total = toNum(inv.total);
    const paid = toNum(inv.amount_paid);
    const balance = round2(Math.max(0, total - paid));

    arTotal = round2(arTotal + balance);
    salesTotal = round2(salesTotal + taxable);
    gstOutputTotal = round2(gstOutputTotal + toNum(inv.tax_total));
  }

  addAmount("Accounts Receivable", "debit", arTotal, "auto");
  addAmount("Sales", "credit", salesTotal, "auto");
  addAmount("GST Output", "credit", gstOutputTotal, "auto");

  // 5. Expense categories
  for (const exp of expensesRes.rows) {
    const amt = toNum(exp.total);
    const label = EXPENSE_LABELS[exp.category] || exp.category;
    addAmount(label, "debit", amt, "auto");
  }

  // 6 & 10. Customer & Vendor Opening Balances
  let custOpening = 0;
  let vendOpening = 0;
  for (const c of contactsRes.rows) {
    const amt = toNum(c.total_opening);
    if (c.type === "customer" || c.type === "both") {
      custOpening = round2(custOpening + amt);
    }
    if (c.type === "vendor" || c.type === "both") {
      vendOpening = round2(vendOpening + amt);
    }
  }
  addAmount("Customer Opening Balances", "debit", custOpening, "auto");
  addAmount("Vendor Opening Balances", "credit", vendOpening, "auto");

  // 7 & 11. Journal debit & credit lines
  for (const j of journalRes.rows) {
    const amt = toNum(j.total);
    const name = j.account_name.trim();
    if (!name) continue;
    addAmount(name, j.is_debit ? "debit" : "credit", amt, "journal");
  }

  const allEntries = Array.from(rowMap.values()).sort((a, b) =>
    a.account.localeCompare(b.account)
  );

  const rows = allEntries.map(({ account, debit, credit }) => ({
    account,
    debit,
    credit,
  }));

  const totalDebit = round2(rows.reduce((acc, r) => acc + r.debit, 0));
  const totalCredit = round2(rows.reduce((acc, r) => acc + r.credit, 0));
  const difference = round2(totalDebit - totalCredit);
  const balanced = totalDebit === totalCredit;

  return NextResponse.json({
    success: true,
    asof,
    rows,
    totals: {
      debit: totalDebit,
      credit: totalCredit,
    },
    difference,
    balanced,
    sources: {
      auto: allEntries.filter((e) => e.isAuto).length,
      journal: allEntries.filter((e) => e.isJournal).length,
    },
  });
}
