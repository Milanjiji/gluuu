import path from "path";
import crypto from "crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const RUN_DB = process.env.RUN_DB_TESTS === "1";

const mockState = vi.hoisted(() => ({
  userId: "",
  role: "owner" as "owner" | "accountant" | "staff",
}));

vi.mock("@/auth", () => ({
  auth: async () =>
    mockState.userId
      ? { user: { id: mockState.userId, role: mockState.role } }
      : null,
  normalizeUserRole: (r: unknown) =>
    r === "accountant" || r === "staff" ? r : "owner",
}));

import { getPool, query, withTransaction } from "@/lib/db";
import { ensureDefaultAccounts, SYSTEM_KEYS } from "@/lib/accounting/chart";
import { toPaise } from "@/lib/accounting/money";
import {
  getDashboardSummary,
  getPartyBalances,
  getTrialBalance,
} from "@/lib/accounting/reports";
import { PUT as putOpeningBalances } from "@/app/api/accounting/accounts/opening-balances/route";
import { POST as postContact } from "@/app/api/accounting/contacts/route";
import { PATCH as patchContact } from "@/app/api/accounting/contacts/[id]/route";
import { GET as getItems, POST as postItem } from "@/app/api/accounting/items/route";
import { DELETE as deleteItem } from "@/app/api/accounting/items/[id]/route";
import { POST as postAdjustment } from "@/app/api/accounting/items/[id]/stock-adjustments/route";
import {
  GET as getInvoices,
  POST as postInvoice,
} from "@/app/api/accounting/invoices/route";
import {
  GET as getInvoice,
  PATCH as patchInvoice,
} from "@/app/api/accounting/invoices/[id]/route";
import { PATCH as patchInvoiceStatus } from "@/app/api/accounting/invoices/[id]/status/route";
import { POST as postPayment } from "@/app/api/accounting/payments/route";
import { DELETE as deletePayment } from "@/app/api/accounting/payments/[id]/route";
import { POST as postExpense } from "@/app/api/accounting/expenses/route";
import { POST as postTransfer } from "@/app/api/accounting/transfers/route";
import { POST as postManual } from "@/app/api/accounting/ledger/manual/route";
import { PUT as putSettings } from "@/app/api/accounting/settings/route";
import { postEntry } from "@/lib/accounting/ledger";
import { applyInvoiceStock } from "@/lib/accounting/stock";

function jsonReq(url: string, method: string, body?: unknown) {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function assertInvariants(
  userId: string,
  expectedCashPlusBankPaise: number
) {
  const tb = await getTrialBalance(userId, { asOf: "2027-03-31" });
  expect(tb.balanced).toBe(true);
  expect(tb.differencePaise).toBe(0);

  // Stock invariant: stock_qty === sum of live movements
  const stockRes = await query<{
    id: string;
    stock_qty: string;
    mov_sum: string;
  }>(
    `SELECT i.id,
            i.stock_qty::numeric(12,3)::text AS stock_qty,
            COALESCE(SUM(m.qty_change) FILTER (WHERE m.reversed_at IS NULL), 0)::numeric(12,3)::text AS mov_sum
     FROM accounting_items i
     LEFT JOIN accounting_stock_movements m ON m.item_id = i.id AND m.user_id = i.user_id
     WHERE i.user_id = $1 AND i.deleted_at IS NULL AND i.track_stock = TRUE
     GROUP BY i.id, i.stock_qty`,
    [userId]
  );
  for (const r of stockRes.rows) {
    expect(r.stock_qty).toBe(r.mov_sum);
  }

  // Receivable invariant: party receivable total === sum of unpaid invoice amounts (excluding draft/cancelled/deleted)
  const invRes = await query<{ unpaid: string }>(
    `SELECT COALESCE(SUM(total - amount_paid), 0)::numeric(12,2)::text AS unpaid
     FROM accounting_invoices
     WHERE user_id = $1
       AND deleted_at IS NULL
       AND status IN ('sent', 'partially_paid', 'paid')`,
    [userId]
  );
  const rec = await getPartyBalances(userId, {
    side: "receivable",
    asOf: "2027-03-31",
  });
  expect(toPaise(rec.total)).toBe(toPaise(invRes.rows[0].unpaid));

  // Cash + Bank invariant
  const summary = await getDashboardSummary(userId, {
    from: "2026-04-01",
    to: "2027-03-31",
  });
  const cashAndBankOnly = summary.cashAndBankAccounts
    .filter((a) => a.systemKey === "cash" || a.systemKey === "bank")
    .reduce((acc, a) => acc + a.balancePaise, 0);
  expect(cashAndBankOnly).toBe(expectedCashPlusBankPaise);
}

describe.skipIf(!RUN_DB)("F5 Full Business Cycle Regression Suite", () => {
  let userId = "";
  let cashId = "";
  let bankId = "";
  let expenseAccountId = "";

  beforeAll(async () => {
    process.loadEnvFile(path.resolve(__dirname, "../../../.env"));
    userId = crypto.randomUUID();
    mockState.userId = userId;
    mockState.role = "owner";

    await query(
      `INSERT INTO auth_users (id, email, name)
       VALUES ($1, $2, 'F5 Regression User')`,
      [userId, `f5-reg-${userId}@example.com`]
    );
    await query(
      `INSERT INTO accounting_settings (user_id, business_name, business_state, opening_balance_date, financial_year_start_month)
       VALUES ($1, 'F5 Reg Biz', 'Karnataka', '2026-04-01', 4)`,
      [userId]
    );
    await withTransaction((client) => ensureDefaultAccounts(userId, client));

    const accRes = await query<{
      id: string;
      system_key: string | null;
      type: string;
    }>(
      `SELECT id, system_key, type FROM accounting_accounts WHERE user_id = $1 AND deleted_at IS NULL`,
      [userId]
    );
    for (const a of accRes.rows) {
      if (a.system_key === SYSTEM_KEYS.CASH) cashId = a.id;
      if (a.system_key === SYSTEM_KEYS.BANK) bankId = a.id;
      if (!expenseAccountId && a.type === "expense") expenseAccountId = a.id;
    }
  }, 30000);

  afterAll(async () => {
    if (!userId) return;
    const pool = getPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL statement_timeout = 0");
      await client.query(
        "ALTER TABLE accounting_ledger_lines DISABLE TRIGGER trg_block_ledger_lines_mutation"
      );
      await client.query(
        "ALTER TABLE accounting_ledger_entries DISABLE TRIGGER trg_guard_ledger_entries_mutation"
      );
      await client.query(
        `DELETE FROM accounting_ledger_lines WHERE user_id = $1`,
        [userId]
      );
      await client.query(
        `DELETE FROM accounting_ledger_entries WHERE user_id = $1`,
        [userId]
      );
      await client.query(
        "ALTER TABLE accounting_ledger_lines ENABLE TRIGGER trg_block_ledger_lines_mutation"
      );
      await client.query(
        "ALTER TABLE accounting_ledger_entries ENABLE TRIGGER trg_guard_ledger_entries_mutation"
      );
      await client.query(`DELETE FROM auth_users WHERE id = $1`, [userId]);
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
    await pool.end();
  }, 60000);

  it("runs full business cycle and verifies invariants after every step", async () => {
    // 1. Opening balances: Cash 10000, Bank 50000 -> Cash+Bank = 60000.00 (6000000 paise)
    expect(
      (
        await putOpeningBalances(
          jsonReq("http://localhost/api/accounting/accounts/opening-balances", "PUT", {
            balances: [
              { account_id: cashId, amount: "10000.00", side: "debit" },
              { account_id: bankId, amount: "50000.00", side: "debit" },
            ],
          })
        )
      ).status
    ).toBe(200);
    await assertInvariants(userId, 6000000);

    // 2. Create item with stock (10 units) + customer & vendor
    const itemRes = await postItem(
      jsonReq("http://localhost/api/accounting/items", "POST", {
        name: "Steel Bolt",
        type: "product",
        unit: "pcs",
        sale_price: "100.00",
        gst_rate: "18",
        track_stock: true,
        stock_qty: "10",
      })
    );
    expect(itemRes.status).toBe(201);
    const itemId = (await itemRes.json()).item.id;

    const custRes = await postContact(
      jsonReq("http://localhost/api/accounting/contacts", "POST", {
        type: "customer",
        name: "Kiran Hardware",
        gstin: "29ABCDE1234F1Z5",
      })
    );
    expect(custRes.status).toBe(201);
    const custId = (await custRes.json()).contact.id;

    const vendRes = await postContact(
      jsonReq("http://localhost/api/accounting/contacts", "POST", {
        type: "vendor",
        name: "Metro Metals",
        opening_balance: "3000.00",
        opening_balance_side: "payable",
      })
    );
    expect(vendRes.status).toBe(201);
    await assertInvariants(userId, 6000000);

    // 3. Intra-state invoice with discount: 2 x 100 = 200, discount 20 -> 180 + 18% GST (32.40) = 212.40
    const inv1Res = await postInvoice(
      jsonReq("http://localhost/api/accounting/invoices", "POST", {
        contact_id: custId,
        status: "sent",
        issue_date: "2026-04-05",
        discount: 20,
        discount_type: "flat",
        is_inter_state: false,
        items: [{ item_id: itemId, description: "Steel Bolt", quantity: 2, unit_price: 100, gst_rate: 18 }],
      })
    );
    expect(inv1Res.status).toBe(201);
    const inv1Id = (await inv1Res.json()).invoice.id;

    // Inter-state invoice: 3 x 100 = 300 + 18% GST (54.00) = 354.00
    const inv2Res = await postInvoice(
      jsonReq("http://localhost/api/accounting/invoices", "POST", {
        contact_id: custId,
        status: "sent",
        issue_date: "2026-04-06",
        is_inter_state: true,
        items: [{ item_id: itemId, description: "Steel Bolt", quantity: 3, unit_price: 100, gst_rate: 18 }],
      })
    );
    expect(inv2Res.status).toBe(201);
    const inv2Id = (await inv2Res.json()).invoice.id;
    await assertInvariants(userId, 6000000);

    // Contact GSTIN snapshot immutability: update customer GSTIN, old invoice keeps old snapshot
    expect(
      (
        await patchContact(
          jsonReq(`http://localhost/api/accounting/contacts/${custId}`, "PATCH", {
            gstin: "27AAAAA0000A1Z5",
          }),
          { params: Promise.resolve({ id: custId }) }
        )
      ).status
    ).toBe(200);
    const inv1Check = await (
      await getInvoice(jsonReq(`http://localhost/api/accounting/invoices/${inv1Id}`, "GET"), {
        params: Promise.resolve({ id: inv1Id }),
      })
    ).json();
    expect(inv1Check.invoice.customer_gstin_snapshot).toBe("29ABCDE1234F1Z5");

    // Item used on invoice cannot be deleted (409)
    expect(
      (
        await deleteItem(jsonReq(`http://localhost/api/accounting/items/${itemId}`, "DELETE"), {
          params: Promise.resolve({ id: itemId }),
        })
      ).status
    ).toBe(409);

    // 4. Partial then full payment on inv1 (212.40): 100.00 + 112.40 -> Cash+Bank +212.40 (6021240)
    const pay1Res = await postPayment(
      jsonReq("http://localhost/api/accounting/payments", "POST", {
        direction: "received",
        contact_id: custId,
        invoice_id: inv1Id,
        amount: "100.00",
        payment_date: "2026-04-08",
        method: "bank_transfer",
      })
    );
    expect(pay1Res.status).toBe(201);
    const pay1Id = (await pay1Res.json()).payment.id;
    await assertInvariants(userId, 6010000);

    const pay2Res = await postPayment(
      jsonReq("http://localhost/api/accounting/payments", "POST", {
        direction: "received",
        contact_id: custId,
        invoice_id: inv1Id,
        amount: "112.40",
        payment_date: "2026-04-09",
        method: "cash",
      })
    );
    expect(pay2Res.status).toBe(201);
    await assertInvariants(userId, 6021240);

    // 5. Expense with GST: 500 + 90 GST via cash -> Cash+Bank -590.00 (5962240)
    expect(
      (
        await postExpense(
          jsonReq("http://localhost/api/accounting/expenses", "POST", {
            expense_account_id: expenseAccountId,
            amount: "500.00",
            gst_amount: "90.00",
            expense_date: "2026-04-10",
            payment_method: "cash",
          })
        )
      ).status
    ).toBe(201);
    await assertInvariants(userId, 5962240);

    // 6. Transfer Cash -> Bank 1000.00 (Cash+Bank unchanged: 5962240)
    expect(
      (
        await postTransfer(
          jsonReq("http://localhost/api/accounting/transfers", "POST", {
            from_account_id: cashId,
            to_account_id: bankId,
            amount: "1000.00",
            transfer_date: "2026-04-11",
          })
        )
      ).status
    ).toBe(201);
    await assertInvariants(userId, 5962240);

    // 7. Manual journal Cash <-> Bank 250.00 (Cash+Bank unchanged: 5962240)
    expect(
      (
        await postManual(
          jsonReq("http://localhost/api/accounting/ledger/manual", "POST", {
            entry_date: "2026-04-12",
            narration: "Manual adjustment",
            lines: [
              { accountId: cashId, debit: "250.00", credit: "0" },
              { accountId: bankId, debit: "0", credit: "250.00" },
            ],
          })
        )
      ).status
    ).toBe(201);
    await assertInvariants(userId, 5962240);

    // 8. Edit inv2 from qty 3 -> qty 4 (stock & ledger both reverse and repost)
    expect(
      (
        await patchInvoice(
          jsonReq(`http://localhost/api/accounting/invoices/${inv2Id}`, "PATCH", {
            items: [{ item_id: itemId, description: "Steel Bolt", quantity: 4, unit_price: 100, gst_rate: 18 }],
          }),
          { params: Promise.resolve({ id: inv2Id }) }
        )
      ).status
    ).toBe(200);
    await assertInvariants(userId, 5962240);

    // 9. Cancel inv2 (stock & ledger reversed -> stock goes from 4 back to 8)
    expect(
      (
        await patchInvoiceStatus(
          jsonReq(`http://localhost/api/accounting/invoices/${inv2Id}/status`, "PATCH", {
            status: "cancelled",
          }),
          { params: Promise.resolve({ id: inv2Id }) }
        )
      ).status
    ).toBe(200);
    await assertInvariants(userId, 5962240);

    // 10. Delete pay1 (100.00) -> Cash+Bank -100.00 (5952240)
    expect(
      (
        await deletePayment(
          jsonReq(`http://localhost/api/accounting/payments/${pay1Id}`, "DELETE"),
          { params: Promise.resolve({ id: pay1Id }) }
        )
      ).status
    ).toBe(200);
    await assertInvariants(userId, 5952240);

    // 11. Stock adjustment: -20 rejected when allow_negative=false, +5 accepted
    expect(
      (
        await postAdjustment(
          jsonReq(`http://localhost/api/accounting/items/${itemId}/stock-adjustments`, "POST", {
            quantity: "-20",
            date: "2026-04-13",
            note: "Too much",
            allow_negative: false,
          }),
          { params: Promise.resolve({ id: itemId }) }
        )
      ).status
    ).toBe(400);
    expect(
      (
        await postAdjustment(
          jsonReq(`http://localhost/api/accounting/items/${itemId}/stock-adjustments`, "POST", {
            quantity: "5",
            date: "2026-04-13",
            note: "Restock",
          }),
          { params: Promise.resolve({ id: itemId }) }
        )
      ).status
    ).toBe(201);
    await assertInvariants(userId, 5952240);

    // 12. Lock date rejection (409)
    expect(
      (
        await putSettings(
          jsonReq("http://localhost/api/accounting/settings", "PUT", {
            lock_date: "2026-04-15",
          })
        )
      ).status
    ).toBe(200);
    expect(
      (
        await postExpense(
          jsonReq("http://localhost/api/accounting/expenses", "POST", {
            expense_account_id: expenseAccountId,
            amount: "10.00",
            gst_amount: "0",
            expense_date: "2026-04-14",
            payment_method: "cash",
          })
        )
      ).status
    ).toBe(409);

    // 13. Forced failure inside transaction (rollback proof)
    const invCountBefore = (
      await (await getInvoices(jsonReq("http://localhost/api/accounting/invoices", "GET"))).json()
    ).invoices.length;

    await expect(
      withTransaction(async (client) => {
        const fakeInv = await client.query<{ id: string }>(
          `INSERT INTO accounting_invoices (user_id, contact_id, invoice_number, status, issue_date, subtotal, tax_total, total)
           VALUES ($1, $2, 'ROLLBACK-1', 'sent', '2026-04-20', 100, 0, 100)
           RETURNING id`,
          [userId, custId]
        );
        await client.query(
          `INSERT INTO accounting_invoice_items (invoice_id, item_id, description, quantity, unit_price, gst_rate, line_total, tax_amount)
           VALUES ($1, $2, 'Rollback item', 1, 100, 0, 100, 0)`,
          [fakeInv.rows[0].id, itemId]
        );
        await applyInvoiceStock(client, { userId, invoiceId: fakeInv.rows[0].id });
        await postEntry(client, {
          userId,
          entryDate: "2026-04-20",
          narration: "Broken",
          sourceType: "invoice",
          lines: [{ accountId: cashId, debitPaise: 10000, creditPaise: 0 }],
        });
      })
    ).rejects.toThrow();

    const invCountAfter = (
      await (await getInvoices(jsonReq("http://localhost/api/accounting/invoices", "GET"))).json()
    ).invoices.length;
    expect(invCountAfter).toBe(invCountBefore);
    await assertInvariants(userId, 5952240);

    // Confirm soft-deleted item excluded from list
    const itemsList = await (
      await getItems(jsonReq("http://localhost/api/accounting/items", "GET"))
    ).json();
    expect(itemsList.items.length).toBe(1);
  }, 60000);
});
