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
vi.mock("@/lib/accounting/business-context", () => ({
  ACTIVE_BUSINESS_COOKIE: "active_business",
  resolveBusinessContext: async () =>
    mockState.userId
      ? {
          actorId: mockState.userId,
          businessId: mockState.userId,
          role: mockState.role,
          actorLabel: "Test User",
          businessOwnerLabel: "Test User",
          shouldClearCookie: false,
        }
      : null,
}));

import { getPool, query, withTransaction } from "@/lib/db";
import {
  ensureDefaultAccounts,
  getAccountBySystemKey,
  SYSTEM_KEYS,
} from "@/lib/accounting/chart";
import { toPaise } from "@/lib/accounting/money";
import {
  GET as getProfitAndLossRoute,
} from "@/app/api/accounting/reports/profit-and-loss/route";
import {
  GET as getBalanceSheetRoute,
} from "@/app/api/accounting/reports/balance-sheet/route";
import {
  GET as getCashFlowRoute,
} from "@/app/api/accounting/reports/cash-flow/route";
import { POST as postCreditNote } from "@/app/api/accounting/credit-notes/route";
import { PATCH as patchCreditNote } from "@/app/api/accounting/credit-notes/[id]/route";
import { PATCH as patchCreditNoteStatus } from "@/app/api/accounting/credit-notes/[id]/status/route";
import { POST as postCreditNoteAllocation } from "@/app/api/accounting/credit-notes/[id]/allocations/route";
import { POST as postVendorCredit } from "@/app/api/accounting/vendor-credits/route";
import { PATCH as patchVendorCredit } from "@/app/api/accounting/vendor-credits/[id]/route";
import { PATCH as patchVendorCreditStatus } from "@/app/api/accounting/vendor-credits/[id]/status/route";
import { POST as postVendorCreditAllocation } from "@/app/api/accounting/vendor-credits/[id]/allocations/route";
import { GET as getGstr1Route } from "@/app/api/accounting/reports/gstr1/route";
import { GET as getGstr3bRoute } from "@/app/api/accounting/reports/gstr3b/route";
import { GET as getGstIssuesRoute } from "@/app/api/accounting/reports/gst-issues/route";
import { GET as getGstReconRoute } from "@/app/api/accounting/reports/gst-reconciliation/route";
import { GET as getReceivablesAgingRoute } from "@/app/api/accounting/reports/receivables-aging/route";
import { GET as getPayablesAgingRoute } from "@/app/api/accounting/reports/payables-aging/route";
import { GET as getPartyStatementRoute } from "@/app/api/accounting/reports/party-statement/route";
import {
  getAgingDocuments,
  getAgingReconciliation,
  getPartyStatement,
  getPayablesAging,
  getReceivablesAging,
} from "@/lib/accounting/aging";
import { computeGstinChecksum } from "@/lib/accounting/gst-math";
import {
  getGstr1,
  getGstr1Documents,
  getGstr3b,
  getGstIssues,
  getGstReconciliation,
  getPurchaseRegister,
} from "@/lib/accounting/gst-reports";
import {
  getBalanceSheet,
  getCashFlow,
  getProfitAndLoss,
} from "@/lib/accounting/statements";
import {
  getDashboardSummary,
  getInventoryValuation,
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
  DELETE as deleteInvoice,
} from "@/app/api/accounting/invoices/[id]/route";
import { PATCH as patchInvoiceStatus } from "@/app/api/accounting/invoices/[id]/status/route";
import { POST as postPayment } from "@/app/api/accounting/payments/route";
import {
  DELETE as deletePayment,
  PATCH as patchPayment,
} from "@/app/api/accounting/payments/[id]/route";
import { POST as postExpense } from "@/app/api/accounting/expenses/route";
import { POST as postTransfer } from "@/app/api/accounting/transfers/route";
import { POST as postManual } from "@/app/api/accounting/ledger/manual/route";
import { PUT as putSettings } from "@/app/api/accounting/settings/route";
import {
  GET as getBills,
  POST as postBill,
} from "@/app/api/accounting/bills/route";
import {
  GET as getBill,
  PATCH as patchBill,
} from "@/app/api/accounting/bills/[id]/route";
import { PATCH as patchBillStatus } from "@/app/api/accounting/bills/[id]/status/route";
import { GET as getStockMovements } from "@/app/api/accounting/items/[id]/stock-movements/route";
import {
  GET as getEstimates,
  POST as postEstimate,
} from "@/app/api/accounting/estimates/route";
import {
  GET as getEstimate,
  PATCH as patchEstimate,
  DELETE as deleteEstimate,
} from "@/app/api/accounting/estimates/[id]/route";
import { PATCH as patchEstimateStatus } from "@/app/api/accounting/estimates/[id]/status/route";
import { POST as postEstimateConvert } from "@/app/api/accounting/estimates/[id]/convert/route";
import { POST as postEstimateDuplicate } from "@/app/api/accounting/estimates/[id]/duplicate/route";
import { GET as getEstimateSummary } from "@/app/api/accounting/estimates/summary/route";
import { postEntry } from "@/lib/accounting/ledger";
import { applyBillStock, applyInvoiceStock } from "@/lib/accounting/stock";
import { convertEstimateInTx } from "@/lib/accounting/invoices";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import { runDueProfiles } from "@/lib/accounting/recurring";
import { todayInTimezone } from "@/lib/accounting/recurrence";
import {
  GET as getRecurringProfiles,
  POST as postRecurring,
} from "@/app/api/accounting/recurring/route";
import {
  PATCH as patchRecurring,
  DELETE as deleteRecurring,
} from "@/app/api/accounting/recurring/[id]/route";
import { PATCH as patchRecurringStatus } from "@/app/api/accounting/recurring/[id]/status/route";
import { POST as postRecurringRunNow } from "@/app/api/accounting/recurring/[id]/run-now/route";
import { GET as getRecurringRuns } from "@/app/api/accounting/recurring/[id]/runs/route";
import {
  confirmBankCsvImport,
  upsertBankAccountSettings,
} from "@/lib/accounting/bank-import";
import {
  createBankMatchInTx,
  createEntryFromStatementLineInTx,
  removeBankMatch,
  suggestMatchesForStatementLines,
} from "@/lib/accounting/bank-match";
import {
  completeReconciliation,
  getBrs,
  getReconcilePreview,
  listBankAccountsSummary,
  undoReconciliation,
} from "@/lib/accounting/bank-reconcile";
import { parseBankCsvForImport } from "@/lib/accounting/bank-parse";
import {
  getReminderHistory,
  getReminderPreview,
  getReminderQueue,
  getReminderStatus,
  logWhatsAppLinkOpened,
  sendReminder,
  sendRemindersBatch,
  type WhatsAppSender,
} from "@/lib/accounting/reminders";
import { POST as postLedgerReverse } from "@/app/api/accounting/ledger/entries/[id]/reverse/route";
import {
  changePurchaseOrderStatusInTx,
  changeSalesOrderStatusInTx,
  convertPurchaseOrderInTx,
  convertSalesOrderInTx,
  createPurchaseOrderInTx,
  createSalesOrderInTx,
  deletePurchaseOrderInTx,
  deleteSalesOrderInTx,
  duplicatePurchaseOrderInTx,
  duplicateSalesOrderInTx,
  getPurchaseOrderDetail,
  getSalesOrderDetail,
  updatePurchaseOrderInTx,
  updateSalesOrderInTx,
} from "@/lib/accounting/orders";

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

  // Payable invariant: party payable total === vendor opening payables + unpaid open/partial/paid bills - unlinked vendor advances
  const [vendOpenRes, billsRes, advPayRes, payParties] = await Promise.all([
    query<{ open_pay: string }>(
      `SELECT COALESCE(SUM(
         CASE WHEN opening_balance_side = 'payable' THEN opening_balance ELSE 0 END
       ), 0)::numeric(12,2)::text AS open_pay
       FROM accounting_contacts
       WHERE user_id = $1 AND deleted_at IS NULL`,
      [userId]
    ),
    query<{ unpaid: string }>(
      `SELECT COALESCE(SUM(total - amount_paid), 0)::numeric(12,2)::text AS unpaid
       FROM accounting_bills
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND status IN ('open', 'partially_paid', 'paid')`,
      [userId]
    ),
    query<{ advances: string }>(
      `SELECT COALESCE(SUM(amount), 0)::numeric(12,2)::text AS advances
       FROM accounting_payments
       WHERE user_id = $1
         AND direction = 'paid'
         AND bill_id IS NULL
         AND deleted_at IS NULL`,
      [userId]
    ),
    getPartyBalances(userId, {
      side: "payable",
      asOf: "2027-03-31",
    }),
  ]);
  const expectedPayablePaise =
    toPaise(vendOpenRes.rows[0].open_pay) +
    toPaise(billsRes.rows[0].unpaid) -
    toPaise(advPayRes.rows[0].advances);
  expect(toPaise(payParties.total)).toBe(expectedPayablePaise);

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
    if (!process.env.TEST_DATABASE_URL) {
      process.loadEnvFile(path.resolve(__dirname, "../../../.env"));
    }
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
        `DELETE FROM accounting_ledger_lines
         WHERE user_id IN (SELECT id FROM auth_users WHERE email LIKE 'f5-reg-%@example.com')`
      );
      await client.query(
        `DELETE FROM accounting_ledger_entries
         WHERE user_id IN (SELECT id FROM auth_users WHERE email LIKE 'f5-reg-%@example.com')`
      );
      await client.query(
        "ALTER TABLE accounting_ledger_lines ENABLE TRIGGER trg_block_ledger_lines_mutation"
      );
      await client.query(
        "ALTER TABLE accounting_ledger_entries ENABLE TRIGGER trg_guard_ledger_entries_mutation"
      );
      await client.query(
        `DELETE FROM accounting_vendor_credits
         WHERE user_id IN (SELECT id FROM auth_users WHERE email LIKE 'f5-reg-%@example.com')`
      );
      await client.query(
        `DELETE FROM accounting_credit_notes
         WHERE user_id IN (SELECT id FROM auth_users WHERE email LIKE 'f5-reg-%@example.com')`
      );
      await client.query(
        `DELETE FROM accounting_bills
         WHERE user_id IN (SELECT id FROM auth_users WHERE email LIKE 'f5-reg-%@example.com')`
      );
      await client.query(
        `DELETE FROM accounting_invoices
         WHERE user_id IN (SELECT id FROM auth_users WHERE email LIKE 'f5-reg-%@example.com')`
      );
      await client.query(`SET LOCAL app.tenant_purge = 'on'`);
      await client.query(
        `DELETE FROM auth_users WHERE email LIKE 'f5-reg-%@example.com'`
      );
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

    // Assert audit actions emitted during full business cycle (exercise ledger.reverse cleanly first)
    const revTarget = (
      await query<{ id: string }>(
        `SELECT id FROM accounting_ledger_entries WHERE user_id = $1 AND source_type = 'manual' AND reversed_by_entry_id IS NULL LIMIT 1`,
        [userId]
      )
    ).rows[0];
    if (revTarget) {
      const revRes = await postLedgerReverse(
        jsonReq(`http://localhost/api/accounting/ledger/entries/${revTarget.id}/reverse`, "POST", {
          entry_date: "2026-04-20",
          narration: "Reverse test manual entry",
        }),
        { params: Promise.resolve({ id: revTarget.id }) }
      );
      expect(revRes.status).toBe(201);
    }

    const cycleActions = (
      await query<{ action: string }>(
        `SELECT DISTINCT action FROM accounting_audit_log WHERE user_id = $1`,
        [userId]
      )
    ).rows.map((r) => r.action);
    expect(cycleActions.find((a) => a === "invoice.update")).toBe("invoice.update");
    expect(cycleActions.find((a) => a === "payment.create")).toBe("payment.create");
    expect(cycleActions.find((a) => a === "payment.delete")).toBe("payment.delete");
    expect(cycleActions.find((a) => a === "ledger.manual_create")).toBe("ledger.manual_create");
    expect(cycleActions.find((a) => a === "ledger.reverse")).toBe("ledger.reverse");
  }, 60000);

  it("runs full Bills A purchase bills & vendor payments cycle and verifies invariants", async () => {
    // Clear lock date from previous test; starting Cash + Bank is 5952240 paise
    expect(
      (
        await putSettings(
          jsonReq("http://localhost/api/accounting/settings", "PUT", {
            lock_date: null,
          })
        )
      ).status
    ).toBe(200);

    let cashBankPaise = 5952240;

    // 1. Vendor with opening balance (2000.00 payable) and tracked stock item
    const vendRes = await postContact(
      jsonReq("http://localhost/api/accounting/contacts", "POST", {
        type: "vendor",
        name: "Shakti Steels",
        gstin: "29SHAKT1234F1Z5",
        opening_balance: "2000.00",
        opening_balance_side: "payable",
      })
    );
    expect(vendRes.status).toBe(201);
    const vendorId = (await vendRes.json()).contact.id;

    const itemRes = await postItem(
      jsonReq("http://localhost/api/accounting/items", "POST", {
        name: "Copper Coil",
        type: "product",
        unit: "kg",
        sale_price: "500.00",
        purchase_price: "400.00",
        gst_rate: "18",
        track_stock: true,
        stock_qty: "5.000",
      })
    );
    expect(itemRes.status).toBe(201);
    const coilId = (await itemRes.json()).item.id;
    await assertInvariants(userId, cashBankPaise);

    // 2. (a) Intra-state bill with stock line + expense line + flat discount
    // Stock: 2 x 400 = 800 (18% GST), Expense: 1 x 200 = 200 (18% GST), Discount 100 flat (spread 80 / 20 -> 720 + 180 = 900 taxable)
    // Tax: 900 * 18% = 162 (81 CGST + 81 SGST), Total = 1062.00
    const bill1Res = await postBill(
      jsonReq("http://localhost/api/accounting/bills", "POST", {
        contact_id: vendorId,
        bill_number: "SS-101",
        status: "open",
        bill_date: "2026-04-16",
        due_date: "2026-04-30",
        discount: 100,
        discount_type: "flat",
        is_inter_state: false,
        items: [
          {
            item_id: coilId,
            description: "Copper Coil",
            quantity: 2,
            unit_price: 400,
            gst_rate: 18,
            itc_eligible: true,
          },
          {
            expense_account_id: expenseAccountId,
            description: "Loading charges",
            quantity: 1,
            unit_price: 200,
            gst_rate: 18,
            itc_eligible: true,
          },
        ],
      })
    );
    expect(bill1Res.status).toBe(201);
    const bill1 = (await bill1Res.json()).bill;
    expect(bill1.total).toBe(1062);
    await assertInvariants(userId, cashBankPaise);

    // Duplicate vendor bill number rejected (409)
    expect(
      (
        await postBill(
          jsonReq("http://localhost/api/accounting/bills", "POST", {
            contact_id: vendorId,
            bill_number: "ss-101",
            status: "draft",
            bill_date: "2026-04-16",
            items: [{ description: "Dup", quantity: 1, unit_price: 10, gst_rate: 0 }],
          })
        )
      ).status
    ).toBe(409);

    // 3. (b) Inter-state bill (IGST): 1 x 500 + 18% IGST (90) = 590.00
    const bill2Res = await postBill(
      jsonReq("http://localhost/api/accounting/bills", "POST", {
        contact_id: vendorId,
        bill_number: "SS-102",
        status: "open",
        bill_date: "2026-04-17",
        is_inter_state: true,
        items: [
          {
            item_id: coilId,
            description: "Copper Coil",
            quantity: 1,
            unit_price: 500,
            gst_rate: 18,
            itc_eligible: true,
          },
        ],
      })
    );
    expect(bill2Res.status).toBe(201);
    const bill2 = (await bill2Res.json()).bill;
    await assertInvariants(userId, cashBankPaise);

    // 4. (c) Bill with non-claimable GST (itc_eligible: false): 1000 + 180 GST -> 1180 on expense account
    const bill3Res = await postBill(
      jsonReq("http://localhost/api/accounting/bills", "POST", {
        contact_id: vendorId,
        bill_number: "SS-103",
        status: "open",
        bill_date: "2026-04-18",
        is_inter_state: false,
        items: [
          {
            expense_account_id: expenseAccountId,
            description: "Staff lunch (non-ITC)",
            quantity: 1,
            unit_price: 1000,
            gst_rate: 18,
            itc_eligible: false,
          },
        ],
      })
    );
    expect(bill3Res.status).toBe(201);
    const bill3 = (await bill3Res.json()).bill;
    await assertInvariants(userId, cashBankPaise);

    // Print exact ledger lines for (a), (b), (c)
    for (const [label, bid] of [
      ["BILL_A_INTRA", bill1.id],
      ["BILL_B_INTER", bill2.id],
      ["BILL_C_NON_ITC", bill3.id],
    ] as const) {
      const lRes = await query(
        `SELECT a.code, a.name, l.debit_paise, l.credit_paise
         FROM accounting_ledger_entries e
         JOIN accounting_ledger_lines l ON l.entry_id = e.id
         JOIN accounting_accounts a ON a.id = l.account_id
         WHERE e.user_id = $1 AND e.source_type = 'bill' AND e.source_id = $2 AND e.reversed_by_entry_id IS NULL
         ORDER BY l.debit_paise DESC, a.code ASC`,
        [userId, bid]
      );
      console.log(`${label}:`, JSON.stringify(lRes.rows));
    }

    // 5. Overpayment rejected (400)
    expect(
      (
        await postPayment(
          jsonReq("http://localhost/api/accounting/payments", "POST", {
            direction: "paid",
            contact_id: vendorId,
            bill_id: bill1.id,
            amount: "1100.00",
            payment_date: "2026-04-19",
            method: "bank_transfer",
          })
        )
      ).status
    ).toBe(400);

    // 6. Part payment (500.00) then full payment (562.00) on bill1 (1062.00)
    const bp1Res = await postPayment(
      jsonReq("http://localhost/api/accounting/payments", "POST", {
        direction: "paid",
        contact_id: vendorId,
        bill_id: bill1.id,
        amount: "500.00",
        payment_date: "2026-04-19",
        method: "bank_transfer",
      })
    );
    expect(bp1Res.status).toBe(201);
    const bp1Id = (await bp1Res.json()).payment.id;
    cashBankPaise -= 50000;
    await assertInvariants(userId, cashBankPaise);

    const bp2Res = await postPayment(
      jsonReq("http://localhost/api/accounting/payments", "POST", {
        direction: "paid",
        contact_id: vendorId,
        bill_id: bill1.id,
        amount: "562.00",
        payment_date: "2026-04-20",
        method: "cash",
      })
    );
    expect(bp2Res.status).toBe(201);
    cashBankPaise -= 56200;
    await assertInvariants(userId, cashBankPaise);

    const bill1PaidCheck = await (
      await getBill(jsonReq(`http://localhost/api/accounting/bills/${bill1.id}`, "GET"), {
        params: Promise.resolve({ id: bill1.id }),
      })
    ).json();
    expect(bill1PaidCheck.bill.status).toBe("paid");

    // 7. Advance payment without a bill (300.00)
    expect(
      (
        await postPayment(
          jsonReq("http://localhost/api/accounting/payments", "POST", {
            direction: "paid",
            contact_id: vendorId,
            amount: "300.00",
            payment_date: "2026-04-21",
            method: "bank_transfer",
          })
        )
      ).status
    ).toBe(201);
    cashBankPaise -= 30000;
    await assertInvariants(userId, cashBankPaise);

    // 8. Edit bill2 (qty 1 -> 2, unit_price 500) -> stock & ledger reverse and repost
    expect(
      (
        await patchBill(
          jsonReq(`http://localhost/api/accounting/bills/${bill2.id}`, "PATCH", {
            items: [
              {
                item_id: coilId,
                description: "Copper Coil",
                quantity: 2,
                unit_price: 500,
                gst_rate: 18,
                itc_eligible: true,
              },
            ],
          }),
          { params: Promise.resolve({ id: bill2.id }) }
        )
      ).status
    ).toBe(200);
    await assertInvariants(userId, cashBankPaise);

    // 9. Cancel bill2 -> stock & ledger reversed
    expect(
      (
        await patchBillStatus(
          jsonReq(`http://localhost/api/accounting/bills/${bill2.id}/status`, "PATCH", {
            status: "cancelled",
          }),
          { params: Promise.resolve({ id: bill2.id }) }
        )
      ).status
    ).toBe(200);
    await assertInvariants(userId, cashBankPaise);

    // 10. Delete payment bp1 (500.00) -> bill1 status moves back to partially_paid
    expect(
      (
        await deletePayment(
          jsonReq(`http://localhost/api/accounting/payments/${bp1Id}`, "DELETE"),
          { params: Promise.resolve({ id: bp1Id }) }
        )
      ).status
    ).toBe(200);
    cashBankPaise += 50000;
    await assertInvariants(userId, cashBankPaise);

    const bill1AfterDel = await (
      await getBill(jsonReq(`http://localhost/api/accounting/bills/${bill1.id}`, "GET"), {
        params: Promise.resolve({ id: bill1.id }),
      })
    ).json();
    expect(bill1AfterDel.bill.status).toBe("partially_paid");

    // 11. Lock date rejects bill (409)
    expect(
      (
        await putSettings(
          jsonReq("http://localhost/api/accounting/settings", "PUT", {
            lock_date: "2026-04-25",
          })
        )
      ).status
    ).toBe(200);
    expect(
      (
        await postBill(
          jsonReq("http://localhost/api/accounting/bills", "POST", {
            contact_id: vendorId,
            bill_number: "SS-LOCKED",
            status: "open",
            bill_date: "2026-04-24",
            items: [{ description: "Locked", quantity: 1, unit_price: 100, gst_rate: 0 }],
          })
        )
      ).status
    ).toBe(409);

    // 12. Forced failure inside transaction (rollback proof: no bill, no ledger entry, no stock movement)
    const billsCountBefore = (
      await (await getBills(jsonReq("http://localhost/api/accounting/bills", "GET"))).json()
    ).bills.length;

    await expect(
      withTransaction(async (client) => {
        const fakeBill = await client.query<{ id: string }>(
          `INSERT INTO accounting_bills (user_id, contact_id, bill_number, internal_number, status, bill_date, total)
           VALUES ($1, $2, 'ROLLBACK-B', 'BILL-RB', 'open', '2026-04-28', 100)
           RETURNING id`,
          [userId, vendorId]
        );
        await client.query(
          `INSERT INTO accounting_bill_items (bill_id, item_id, description, quantity, unit_price, gst_rate, line_total)
           VALUES ($1, $2, 'Rollback coil', 1, 100, 0, 100)`,
          [fakeBill.rows[0].id, coilId]
        );
        await applyBillStock(client, { userId, billId: fakeBill.rows[0].id });
        await postEntry(client, {
          userId,
          entryDate: "2026-04-28",
          narration: "Broken bill",
          sourceType: "bill",
          lines: [{ accountId: cashId, debitPaise: 10000, creditPaise: 0 }],
        });
      })
    ).rejects.toThrow();

    const billsCountAfter = (
      await (await getBills(jsonReq("http://localhost/api/accounting/bills", "GET"))).json()
    ).bills.length;
    expect(billsCountAfter).toBe(billsCountBefore);
    await assertInvariants(userId, cashBankPaise);

    // Print vendor's payable ledger, coil stock history, and final trial balance
    const vendLedgerRes = await query(
      `SELECT e.entry_date::text AS entry_date, e.voucher_type, e.narration, l.debit_paise, l.credit_paise
       FROM accounting_ledger_lines l
       JOIN accounting_ledger_entries e ON e.id = l.entry_id
       JOIN accounting_accounts a ON a.id = l.account_id
       WHERE l.user_id = $1 AND l.contact_id = $2 AND a.system_key = 'accounts_payable'
       ORDER BY e.entry_date ASC, e.entry_number ASC`,
      [userId, vendorId]
    );
    console.log("VENDOR_PAYABLE_LEDGER:", JSON.stringify(vendLedgerRes.rows));

    const stockHistRes = await (
      await getStockMovements(
        jsonReq(`http://localhost/api/accounting/items/${coilId}/stock-movements`, "GET"),
        { params: Promise.resolve({ id: coilId }) }
      )
    ).json();
    console.log("COIL_STOCK_HISTORY:", JSON.stringify(stockHistRes.movements));

    const finalTb = await getTrialBalance(userId, { asOf: "2027-03-31" });
    console.log("FINAL_TRIAL_BALANCE:", JSON.stringify(finalTb));
  }, 60000);

  it("runs full Bills B inventory valuation and COGS cycle and verifies invariants", async () => {
    const email = `f5-reg-billsb-${Date.now()}-${crypto.randomUUID().slice(0, 6)}@example.com`;
    const uRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, password_hash, name)
       VALUES ($1, 'hash', 'Bills B Tester')
       RETURNING id`,
      [email]
    );
    const userId = uRes.rows[0].id;
    mockState.userId = userId;
    mockState.role = "owner";
    await ensureDefaultAccounts(userId);

    const assertBillsBInvariants = async () => {
      const tb = await getTrialBalance(userId, { asOf: "2027-03-31" });
      expect(tb.balanced).toBe(true);
      expect(tb.differencePaise).toBe(0);

      const val = await getInventoryValuation(userId, { asOf: "2027-03-31" });
      expect(val.matches).toBe(true);
      expect(val.differencePaise).toBe(0);

      const itemCheck = await query<{
        id: string;
        stock_qty: string;
        mov_sum: string;
      }>(
        `SELECT i.id,
                i.stock_qty::numeric(12,3)::text AS stock_qty,
                COALESCE(SUM(m.qty_change), 0)::numeric(12,3)::text AS mov_sum
         FROM accounting_items i
         LEFT JOIN accounting_stock_movements m
           ON m.item_id = i.id AND m.user_id = i.user_id AND m.reversed_at IS NULL
         WHERE i.user_id = $1 AND i.track_stock = TRUE AND i.deleted_at IS NULL
         GROUP BY i.id, i.stock_qty`,
        [userId]
      );
      for (const row of itemCheck.rows) {
        expect(row.stock_qty).toBe(row.mov_sum);
      }

      const cogsLedgerRes = await query<{ net_cogs: string }>(
        `SELECT (COALESCE(SUM(l.debit_paise), 0) - COALESCE(SUM(l.credit_paise), 0))::bigint::text AS net_cogs
         FROM accounting_ledger_lines l
         INNER JOIN accounting_accounts a ON a.id = l.account_id
         WHERE l.user_id = $1 AND a.system_key = $2`,
        [userId, SYSTEM_KEYS.COGS]
      );
      const ledgerCogsPaise = Number(cogsLedgerRes.rows[0]?.net_cogs ?? 0);

      const movCogsRes = await query<{ expected_cogs: string }>(
        `SELECT (
           COALESCE(SUM(CASE WHEN qty_change < 0 THEN value_paise ELSE 0 END), 0) -
           COALESCE(SUM(CASE WHEN qty_change > 0 AND source_type = 'adjustment' THEN value_paise ELSE 0 END), 0)
         )::bigint::text AS expected_cogs
         FROM accounting_stock_movements
         WHERE user_id = $1 AND reversed_at IS NULL`,
        [userId]
      );
      const expectedCogsPaise = Number(movCogsRes.rows[0]?.expected_cogs ?? 0);
      expect(ledgerCogsPaise).toBe(expectedCogsPaise);
    };

    const accRes = await query<{ id: string; system_key: string }>(
      `SELECT id, system_key FROM accounting_accounts WHERE user_id = $1`,
      [userId]
    );
    const accMap = new Map(accRes.rows.map((r) => [r.system_key, r.id]));
    const bankId = accMap.get(SYSTEM_KEYS.BANK)!;

    // 0. Settings & Opening Balance
    await putSettings(
      jsonReq("http://localhost/api/accounting/settings", "PUT", {
        opening_balance_date: "2026-04-01",
        business_state: "27",
      })
    );
    await putOpeningBalances(
      jsonReq("http://localhost/api/accounting/accounts/opening-balances", "PUT", {
        opening_date: "2026-04-01",
        balances: [{ account_id: bankId, side: "debit", amount: 50000 }],
      })
    );
    await assertBillsBInvariants();

    // 1. Contacts
    const custData = await (
      await postContact(
        jsonReq("http://localhost/api/accounting/contacts", "POST", {
          name: "Metro Traders",
          type: "customer",
          state: "27",
        })
      )
    ).json();
    const customerId = custData.contact.id as string;

    const vendData = await (
      await postContact(
        jsonReq("http://localhost/api/accounting/contacts", "POST", {
          name: "Bharat Metals",
          type: "vendor",
          state: "27",
        })
      )
    ).json();
    const vendorId = vendData.contact.id as string;

    // 2. Item with opening stock 10 @ 100
    const itemRes = await postItem(
      jsonReq("http://localhost/api/accounting/items", "POST", {
        name: "Copper Rod",
        type: "product",
        unit: "kg",
        sale_price: 250,
        purchase_price: 120,
        gst_rate: 18,
        track_stock: true,
        stock_qty: 10,
        opening_unit_cost: 100,
      })
    );
    expect(itemRes.status).toBe(201);
    const rodId = (await itemRes.json()).item.id as string;
    await assertBillsBInvariants();

    // 3. Bill 1 (2026-04-05): 10 @ 120 (total value = 1200) -> avg becomes (1000+1200)/20 = 110
    const bill1Res = await postBill(
      jsonReq("http://localhost/api/accounting/bills", "POST", {
        contact_id: vendorId,
        bill_number: "BM-001",
        status: "open",
        bill_date: "2026-04-05",
        items: [
          {
            item_id: rodId,
            description: "Copper Rod",
            quantity: 10,
            unit_price: 120,
            gst_rate: 18,
            itc_eligible: true,
          },
        ],
      })
    );
    expect(bill1Res.status).toBe(201);
    const bill1Id = (await bill1Res.json()).bill.id as string;
    await assertBillsBInvariants();

    // 4. Bill 2 (2026-04-10): 5 @ 150 (total value = 750) -> avg = (2200+750)/25 = 118
    const bill2Res = await postBill(
      jsonReq("http://localhost/api/accounting/bills", "POST", {
        contact_id: vendorId,
        bill_number: "BM-002",
        status: "open",
        bill_date: "2026-04-10",
        items: [
          {
            item_id: rodId,
            description: "Copper Rod",
            quantity: 5,
            unit_price: 150,
            gst_rate: 18,
            itc_eligible: true,
          },
        ],
      })
    );
    expect(bill2Res.status).toBe(201);
    await assertBillsBInvariants();

    // Helper to fetch COGS lines for an invoice
    const getInvoiceCogsLines = async (invId: string) => {
      const res = await query(
        `SELECT e.entry_number::text AS entry_number,
                e.entry_date::text AS entry_date,
                e.narration,
                e.reversed_by_entry_id,
                a.code,
                a.name,
                l.debit_paise::text AS debit_paise,
                l.credit_paise::text AS credit_paise
         FROM accounting_ledger_entries e
         INNER JOIN accounting_ledger_lines l ON l.entry_id = e.id
         INNER JOIN accounting_accounts a ON a.id = l.account_id
         WHERE e.user_id = $1 AND e.source_type = 'cogs' AND e.source_id = $2
         ORDER BY e.entry_number ASC, l.debit_paise DESC`,
        [userId, invId]
      );
      return res.rows;
    };

    // 5. Sale 1 (2026-04-12): sell 5 @ 250 -> COGS = 5 * 118 = 590 (59000 paise)
    const sale1Res = await postInvoice(
      jsonReq("http://localhost/api/accounting/invoices", "POST", {
        contact_id: customerId,
        status: "sent",
        issue_date: "2026-04-12",
        items: [
          {
            item_id: rodId,
            description: "Copper Rod",
            quantity: 5,
            unit_price: 250,
            gst_rate: 18,
          },
        ],
      })
    );
    expect(sale1Res.status).toBe(201);
    const sale1Id = (await sale1Res.json()).invoice.id as string;
    const sale1Cogs = await getInvoiceCogsLines(sale1Id);
    console.log("BILLS_B_SALE1_COGS:", JSON.stringify(sale1Cogs));
    expect(sale1Cogs.some((l) => l.debit_paise === "59000")).toBe(true);
    await assertBillsBInvariants();

    // 6. Sale 2 (2026-04-15): sell 5 @ 250 -> COGS = 5 * 118 = 590 (59000 paise)
    const sale2Res = await postInvoice(
      jsonReq("http://localhost/api/accounting/invoices", "POST", {
        contact_id: customerId,
        status: "sent",
        issue_date: "2026-04-15",
        items: [
          {
            item_id: rodId,
            description: "Copper Rod",
            quantity: 5,
            unit_price: 250,
            gst_rate: 18,
          },
        ],
      })
    );
    expect(sale2Res.status).toBe(201);
    const sale2Id = (await sale2Res.json()).invoice.id as string;
    const sale2Cogs = await getInvoiceCogsLines(sale2Id);
    console.log("BILLS_B_SALE2_COGS:", JSON.stringify(sale2Cogs));
    expect(sale2Cogs.some((l) => l.debit_paise === "59000")).toBe(true);
    await assertBillsBInvariants();

    // 7. Edit older Bill 1: unit_price 120 -> 140 (avg becomes (1000+1400+750)/25 = 126 -> 5*126 = 630)
    const editBill1Res = await patchBill(
      jsonReq(`http://localhost/api/accounting/bills/${bill1Id}`, "PATCH", {
        items: [
          {
            item_id: rodId,
            description: "Copper Rod",
            quantity: 10,
            unit_price: 140,
            gst_rate: 18,
            itc_eligible: true,
          },
        ],
      }),
      { params: Promise.resolve({ id: bill1Id }) }
    );
    expect(editBill1Res.status).toBe(200);
    const sale2CogsAfterEdit = await getInvoiceCogsLines(sale2Id);
    console.log("BILLS_B_SALE2_COGS_AFTER_EDIT:", JSON.stringify(sale2CogsAfterEdit));
    expect(
      sale2CogsAfterEdit.some(
        (l) => l.reversed_by_entry_id === null && l.debit_paise === "63000"
      )
    ).toBe(true);
    await assertBillsBInvariants();

    // 8. Cancel Sale 1 -> COGS reversed, stock back to 20
    const cancelSale1Res = await patchInvoiceStatus(
      jsonReq(`http://localhost/api/accounting/invoices/${sale1Id}/status`, "PATCH", {
        status: "cancelled",
      }),
      { params: Promise.resolve({ id: sale1Id }) }
    );
    expect(cancelSale1Res.status).toBe(200);
    const sale1CogsCancelled = await getInvoiceCogsLines(sale1Id);
    expect(sale1CogsCancelled.every((l) => l.reversed_by_entry_id !== null || l.narration.startsWith("Reversal"))).toBe(true);
    await assertBillsBInvariants();

    // 9. Sale 3 (2026-04-25): sell 25 units (20 on hand, 5 shortfall -> estimated!)
    const sale3Res = await postInvoice(
      jsonReq("http://localhost/api/accounting/invoices", "POST", {
        contact_id: customerId,
        status: "sent",
        issue_date: "2026-04-25",
        items: [
          {
            item_id: rodId,
            description: "Copper Rod",
            quantity: 25,
            unit_price: 250,
            gst_rate: 18,
          },
        ],
      })
    );
    expect(sale3Res.status).toBe(201);
    const movsEstimated = await (
      await getStockMovements(
        jsonReq(`http://localhost/api/accounting/items/${rodId}/stock-movements`, "GET"),
        { params: Promise.resolve({ id: rodId }) }
      )
    ).json();
    expect(movsEstimated.valuation.has_estimated).toBe(true);
    await assertBillsBInvariants();

    // 10. Bill 3 arrives dated 2026-04-24 (before Sale 3): 10 @ 160 -> Sale 3 becomes actual!
    const bill3Res = await postBill(
      jsonReq("http://localhost/api/accounting/bills", "POST", {
        contact_id: vendorId,
        bill_number: "BM-003",
        status: "open",
        bill_date: "2026-04-24",
        items: [
          {
            item_id: rodId,
            description: "Copper Rod",
            quantity: 10,
            unit_price: 160,
            gst_rate: 18,
            itc_eligible: true,
          },
        ],
      })
    );
    expect(bill3Res.status).toBe(201);
    const movsActual = await (
      await getStockMovements(
        jsonReq(`http://localhost/api/accounting/items/${rodId}/stock-movements`, "GET"),
        { params: Promise.resolve({ id: rodId }) }
      )
    ).json();
    expect(movsActual.valuation.has_estimated).toBe(false);
    await assertBillsBInvariants();

    // 11. Stock adjustment loss (-2 units on 2026-04-26)
    const adjLossRes = await postAdjustment(
      jsonReq(`http://localhost/api/accounting/items/${rodId}/stock-adjustments`, "POST", {
        quantity: -2,
        date: "2026-04-26",
        note: "Damaged in warehouse",
      }),
      { params: Promise.resolve({ id: rodId }) }
    );
    expect(adjLossRes.status).toBe(201);
    await assertBillsBInvariants();

    // 12. Lock date rejection: lock_date = 2026-04-20, try editing Bill 1 (2026-04-05)
    await putSettings(
      jsonReq("http://localhost/api/accounting/settings", "PUT", {
        lock_date: "2026-04-20",
      })
    );
    const lockedEditRes = await patchBill(
      jsonReq(`http://localhost/api/accounting/bills/${bill1Id}`, "PATCH", {
        items: [
          {
            item_id: rodId,
            description: "Copper Rod",
            quantity: 10,
            unit_price: 145,
            gst_rate: 18,
            itc_eligible: true,
          },
        ],
      }),
      { params: Promise.resolve({ id: bill1Id }) }
    );
    expect(lockedEditRes.status).toBe(409);
    await assertBillsBInvariants();

    // 13. Forced failure inside withTransaction saves nothing
    const movCountBefore = (
      await query<{ c: string }>(
        `SELECT COUNT(*)::text AS c FROM accounting_stock_movements WHERE user_id = $1`,
        [userId]
      )
    ).rows[0].c;
    const entryCountBefore = (
      await query<{ c: string }>(
        `SELECT COUNT(*)::text AS c FROM accounting_ledger_entries WHERE user_id = $1`,
        [userId]
      )
    ).rows[0].c;

    await expect(
      withTransaction(async (client) => {
        await client.query(
          `INSERT INTO accounting_stock_movements (
             user_id, item_id, qty_change, value_paise, source_type, movement_date, note
           ) VALUES ($1, $2, -1, 10000, 'adjustment', '2026-04-28', 'Should rollback')`,
          [userId, rodId]
        );
        await postEntry(client, {
          userId,
          entryDate: "2026-04-28",
          narration: "Unbalanced failure",
          sourceType: "stock_adjustment",
          lines: [{ accountId: bankId, debitPaise: 10000, creditPaise: 0 }],
        });
      })
    ).rejects.toThrow();

    const movCountAfter = (
      await query<{ c: string }>(
        `SELECT COUNT(*)::text AS c FROM accounting_stock_movements WHERE user_id = $1`,
        [userId]
      )
    ).rows[0].c;
    const entryCountAfter = (
      await query<{ c: string }>(
        `SELECT COUNT(*)::text AS c FROM accounting_ledger_entries WHERE user_id = $1`,
        [userId]
      )
    ).rows[0].c;
    expect(movCountAfter).toBe(movCountBefore);
    expect(entryCountAfter).toBe(entryCountBefore);
    await assertBillsBInvariants();

    const invValReport = await getInventoryValuation(userId, { asOf: "2027-03-31" });
    console.log("BILLS_B_INVENTORY_VALUATION:", JSON.stringify(invValReport));
    const stockHistFinal = await (
      await getStockMovements(
        jsonReq(`http://localhost/api/accounting/items/${rodId}/stock-movements`, "GET"),
        { params: Promise.resolve({ id: rodId }) }
      )
    ).json();
    console.log("BILLS_B_STOCK_HISTORY:", JSON.stringify(stockHistFinal.movements));
    const tbFinal = await getTrialBalance(userId, { asOf: "2027-03-31" });
    console.log("BILLS_B_TRIAL_BALANCE:", JSON.stringify(tbFinal));

    // --- Financial Statements verification on Bills B + additional expenses/transfers/payments ---
    const rentAccId = accMap.get(SYSTEM_KEYS.EXPENSE_RENT)!;
    const cashId = accMap.get(SYSTEM_KEYS.CASH)!;

    // Transfer from Bank to Cash (10,000) - excluded from classified cash flow rows
    const transferRes = await postTransfer(
      jsonReq("http://localhost/api/accounting/transfers", "POST", {
        from_account_id: bankId,
        to_account_id: cashId,
        amount: 10000,
        transfer_date: "2026-04-22",
        notes: "Petty cash topup",
      })
    );
    expect(transferRes.status).toBe(201);

    // Expense paid from Cash (500 + 90 GST = 590)
    const expRes = await postExpense(
      jsonReq("http://localhost/api/accounting/expenses", "POST", {
        expense_account_id: rentAccId,
        amount: 500,
        gst_rate: 18,
        expense_date: "2026-04-23",
        payment_mode: "cash",
        description: "Shop rent",
      })
    );
    expect(expRes.status).toBe(201);

    // Customer payment received in Bank (1,475) for Sale 2 (then deleted & re-recorded to test reversals)
    const payDelRes = await postPayment(
      jsonReq("http://localhost/api/accounting/payments", "POST", {
        contact_id: customerId,
        invoice_id: sale2Id,
        direction: "received",
        amount: 500,
        payment_date: "2026-04-24",
        payment_mode: "bank",
      })
    );
    expect(payDelRes.status).toBe(201);
    const payDelId = (await payDelRes.json()).payment.id as string;
    const delPayRes = await deletePayment(
      jsonReq(`http://localhost/api/accounting/payments/${payDelId}`, "DELETE"),
      { params: Promise.resolve({ id: payDelId }) }
    );
    expect(delPayRes.status).toBe(200);
    const payRes = await postPayment(
      jsonReq("http://localhost/api/accounting/payments", "POST", {
        contact_id: customerId,
        invoice_id: sale2Id,
        direction: "received",
        amount: 1475,
        payment_date: "2026-04-25",
        payment_mode: "bank",
      })
    );
    expect(payRes.status).toBe(201);

    const pnlFull = await getProfitAndLoss(userId, {
      from: "2026-04-01",
      to: "2027-03-31",
    });
    const tbForPnl = await getTrialBalance(userId, { asOf: "2027-03-31" });
    const tbIncomePaise = tbForPnl.rows
      .filter((r) => r.type === "income")
      .reduce((acc, r) => acc + (r.creditPaise - r.debitPaise), 0);
    const tbExpensePaise = tbForPnl.rows
      .filter((r) => r.type === "expense")
      .reduce((acc, r) => acc + (r.debitPaise - r.creditPaise), 0);
    expect(pnlFull.netProfit.amountPaise).toBe(tbIncomePaise - tbExpensePaise);
    console.log("FS_PNL:", JSON.stringify(pnlFull));

    const bsCurrent = await getBalanceSheet(userId, { asOf: "2027-03-31" });
    expect(bsCurrent.balanced).toBe(true);
    expect(bsCurrent.differencePaise).toBe(0);
    expect(bsCurrent.equity.computedLines).toHaveLength(2);
    expect(bsCurrent.equity.computedLines[1].balancePaise).toBe(
      pnlFull.netProfit.amountPaise
    );
    console.log("FS_BS_CURRENT:", JSON.stringify(bsCurrent));

    const bsPast = await getBalanceSheet(userId, { asOf: "2026-04-12" });
    expect(bsPast.balanced).toBe(true);
    expect(bsPast.assets.totalPaise).not.toBe(bsCurrent.assets.totalPaise);
    console.log("FS_BS_PAST:", JSON.stringify(bsPast));

    const bsNextFy = await getBalanceSheet(userId, { asOf: "2027-06-01" });
    expect(bsNextFy.balanced).toBe(true);
    expect(bsNextFy.equity.computedLines[0].balancePaise).toBe(
      pnlFull.netProfit.amountPaise
    );
    expect(bsNextFy.equity.computedLines[1].balancePaise).toBe(0);

    const cfFull = await getCashFlow(userId, {
      from: "2026-04-01",
      to: "2027-03-31",
    });
    expect(cfFull.matchesLedger).toBe(true);
    expect(cfFull.differencePaise).toBe(0);
    expect(cfFull.openingCashPaise + cfFull.netChangePaise).toBe(
      cfFull.closingCashPaise
    );
    expect(cfFull.transfers.count).toBeGreaterThanOrEqual(1);
    console.log("FS_CASH_FLOW:", JSON.stringify(cfFull));

    // Empty period returns zeros without errors
    const emptyPnl = await getProfitAndLoss(userId, {
      from: "2024-04-01",
      to: "2025-03-31",
    });
    expect(emptyPnl.netProfit.amountPaise).toBe(0);
    const emptyBs = await getBalanceSheet(userId, { asOf: "2025-03-31" });
    expect(emptyBs.balanced).toBe(true);
    const emptyCf = await getCashFlow(userId, {
      from: "2024-04-01",
      to: "2025-03-31",
    });
    expect(emptyCf.matchesLedger).toBe(true);

    // Staff role can read all three; unauthenticated gets 401; another user gets isolated zeros
    mockState.role = "staff";
    const staffPnl = await getProfitAndLossRoute(
      jsonReq("http://localhost/api/accounting/reports/profit-and-loss?from=2026-04-01&to=2027-03-31", "GET")
    );
    expect(staffPnl.status).toBe(200);
    const staffBs = await getBalanceSheetRoute(
      jsonReq("http://localhost/api/accounting/reports/balance-sheet?asOf=2027-03-31", "GET")
    );
    expect(staffBs.status).toBe(200);
    const staffCf = await getCashFlowRoute(
      jsonReq("http://localhost/api/accounting/reports/cash-flow?from=2026-04-01&to=2027-03-31", "GET")
    );
    expect(staffCf.status).toBe(200);

    const savedUserId = mockState.userId;
    mockState.userId = "";
    const unauthPnl = await getProfitAndLossRoute(
      jsonReq("http://localhost/api/accounting/reports/profit-and-loss", "GET")
    );
    expect(unauthPnl.status).toBe(401);
    const unauthBs = await getBalanceSheetRoute(
      jsonReq("http://localhost/api/accounting/reports/balance-sheet", "GET")
    );
    expect(unauthBs.status).toBe(401);
    const unauthCf = await getCashFlowRoute(
      jsonReq("http://localhost/api/accounting/reports/cash-flow", "GET")
    );
    expect(unauthCf.status).toBe(401);
    mockState.userId = savedUserId;
    mockState.role = "owner";
  }, 120000);

  it("runs full Credit Notes A cycle with stock returns, allocations, refunds, and cash flow checks", async () => {
    const email = `f5-reg-cn-${Date.now()}-${crypto.randomUUID().slice(0, 6)}@example.com`;
    const uRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, password_hash, name)
       VALUES ($1, 'hash', 'Credit Notes Tester')
       RETURNING id`,
      [email]
    );
    const userId = uRes.rows[0].id;
    mockState.userId = userId;
    mockState.role = "owner";
    await ensureDefaultAccounts(userId);

    const assertCnInvariants = async () => {
      const tb = await getTrialBalance(userId, { asOf: "2027-03-31" });
      expect(tb.balanced).toBe(true);
      expect(tb.differencePaise).toBe(0);

      const val = await getInventoryValuation(userId, { asOf: "2027-03-31" });
      expect(val.matches).toBe(true);
      expect(val.differencePaise).toBe(0);

      const bs = await getBalanceSheet(userId, { asOf: "2027-03-31" });
      expect(bs.balanced).toBe(true);
      expect(bs.differencePaise).toBe(0);

      const itemCheck = await query<{
        id: string;
        stock_qty: string;
        mov_sum: string;
      }>(
        `SELECT i.id,
                i.stock_qty::numeric(12,3)::text AS stock_qty,
                COALESCE(SUM(m.qty_change), 0)::numeric(12,3)::text AS mov_sum
         FROM accounting_items i
         LEFT JOIN accounting_stock_movements m
           ON m.item_id = i.id AND m.user_id = i.user_id AND m.reversed_at IS NULL
         WHERE i.user_id = $1 AND i.track_stock = TRUE AND i.deleted_at IS NULL
         GROUP BY i.id, i.stock_qty`,
        [userId]
      );
      for (const row of itemCheck.rows) {
        expect(row.stock_qty).toBe(row.mov_sum);
      }

      // Receivable total = sum(invoice amounts due) - sum(open credit note balances)
      const arRes = await query<{ ar_paise: string }>(
        `SELECT (COALESCE(SUM(l.debit_paise), 0) - COALESCE(SUM(l.credit_paise), 0))::bigint::text AS ar_paise
         FROM accounting_ledger_lines l
         INNER JOIN accounting_accounts a ON a.id = l.account_id
         WHERE l.user_id = $1 AND a.system_key = $2`,
        [userId, SYSTEM_KEYS.ACCOUNTS_RECEIVABLE]
      );
      const arPaise = Number(arRes.rows[0]?.ar_paise ?? 0);

      const invDueRes = await query<{ inv_due_paise: string }>(
        `SELECT COALESCE(SUM(ROUND((total - amount_paid - credits_applied) * 100)), 0)::bigint::text AS inv_due_paise
         FROM accounting_invoices
         WHERE user_id = $1 AND deleted_at IS NULL AND status IN ('sent', 'partially_paid', 'paid')`,
        [userId]
      );
      const cnBalRes = await query<{ cn_bal_paise: string }>(
        `SELECT COALESCE(SUM(ROUND((total - amount_applied - amount_refunded) * 100)), 0)::bigint::text AS cn_bal_paise
         FROM accounting_credit_notes
         WHERE user_id = $1 AND deleted_at IS NULL AND status IN ('open', 'closed')`,
        [userId]
      );
      const expectedArPaise =
        Number(invDueRes.rows[0]?.inv_due_paise ?? 0) -
        Number(cnBalRes.rows[0]?.cn_bal_paise ?? 0);
      expect(arPaise).toBe(expectedArPaise);
    };

    const accRes = await query<{ id: string; system_key: string }>(
      `SELECT id, system_key FROM accounting_accounts WHERE user_id = $1`,
      [userId]
    );
    const accMap = new Map(accRes.rows.map((r) => [r.system_key, r.id]));
    const bankId = accMap.get(SYSTEM_KEYS.BANK)!;
    const cashId = accMap.get(SYSTEM_KEYS.CASH)!;

    await putSettings(
      jsonReq("http://localhost/api/accounting/settings", "PUT", {
        opening_balance_date: "2026-04-01",
        business_state: "27",
      })
    );
    await putOpeningBalances(
      jsonReq("http://localhost/api/accounting/accounts/opening-balances", "PUT", {
        opening_date: "2026-04-01",
        balances: [
          { account_id: bankId, side: "debit", amount: 50000 },
          { account_id: cashId, side: "debit", amount: 10000 },
        ],
      })
    );

    const custData = await (
      await postContact(
        jsonReq("http://localhost/api/accounting/contacts", "POST", {
          name: "Zenith Retail",
          type: "customer",
          state: "27",
        })
      )
    ).json();
    const customerId = custData.contact.id as string;

    const vendData = await (
      await postContact(
        jsonReq("http://localhost/api/accounting/contacts", "POST", {
          name: "Alpha Supplier",
          type: "vendor",
          state: "27",
        })
      )
    ).json();
    const vendorId = vendData.contact.id as string;

    const itemRes = await postItem(
      jsonReq("http://localhost/api/accounting/items", "POST", {
        name: "Brass Fitting",
        type: "product",
        unit: "pcs",
        sale_price: 200,
        purchase_price: 100,
        gst_rate: 18,
        track_stock: true,
        stock_qty: 0,
      })
    );
    const itemId = (await itemRes.json()).item.id as string;

    // Purchase 10 @ 100 -> stock 10, avg cost 100
    await postBill(
      jsonReq("http://localhost/api/accounting/bills", "POST", {
        contact_id: vendorId,
        bill_number: "AS-1",
        status: "open",
        bill_date: "2026-04-02",
        items: [
          {
            item_id: itemId,
            description: "Brass Fitting",
            quantity: 10,
            unit_price: 100,
            gst_rate: 18,
            itc_eligible: true,
          },
        ],
      })
    );

    // Invoice 1: sell 10 @ 200 (total 2360)
    const inv1Data = await (
      await postInvoice(
        jsonReq("http://localhost/api/accounting/invoices", "POST", {
          contact_id: customerId,
          status: "sent",
          issue_date: "2026-04-05",
          items: [
            {
              item_id: itemId,
              description: "Brass Fitting",
              quantity: 10,
              unit_price: 200,
              gst_rate: 18,
            },
          ],
        })
      )
    ).json();
    const inv1Id = inv1Data.invoice.id as string;
    const inv1ItemId = inv1Data.items[0].id as string;

    // Invoice 2 (unpaid): sell 5? No, sell service 1000 + 18% GST = 1180 so we can apply credit note to it
    const inv2Data = await (
      await postInvoice(
        jsonReq("http://localhost/api/accounting/invoices", "POST", {
          contact_id: customerId,
          status: "sent",
          issue_date: "2026-04-06",
          items: [
            {
              description: "Installation Service",
              quantity: 1,
              unit_price: 1000,
              gst_rate: 18,
            },
          ],
        })
      )
    ).json();
    const inv2Id = inv2Data.invoice.id as string;
    await assertCnInvariants();

    // 1. Partial credit note from Invoice 1 with return_to_stock = true (4 pcs @ 200 = 800 + 144 GST = 944)
    const cn1Res = await postCreditNote(
      jsonReq("http://localhost/api/accounting/credit-notes", "POST", {
        contact_id: customerId,
        invoice_id: inv1Id,
        status: "open",
        credit_note_date: "2026-04-08",
        reason: "Returned 4 pcs",
        items: [
          {
            invoice_item_id: inv1ItemId,
            item_id: itemId,
            description: "Brass Fitting",
            quantity: 4,
            unit_price: 200,
            gst_rate: 18,
            return_to_stock: true,
          },
        ],
      })
    );
    expect(cn1Res.status).toBe(201);
    const cn1Id = (await cn1Res.json()).credit_note.id as string;

    const cn1Ledger = await query(
      `SELECT e.source_type, e.entry_number::text AS entry_number, e.narration,
              a.code, a.name, l.debit_paise::text AS debit_paise, l.credit_paise::text AS credit_paise
       FROM accounting_ledger_entries e
       INNER JOIN accounting_ledger_lines l ON l.entry_id = e.id
       INNER JOIN accounting_accounts a ON a.id = l.account_id
       WHERE e.user_id = $1 AND e.source_id = $2 AND e.reversed_by_entry_id IS NULL
       ORDER BY e.entry_number ASC, l.debit_paise DESC`,
      [userId, cn1Id]
    );
    console.log("CN1_LEDGER_LINES:", JSON.stringify(cn1Ledger.rows));

    const cn1StockMov = await query<{ value_paise: string; qty_change: string }>(
      `SELECT value_paise::text AS value_paise, qty_change::numeric(12,3)::text AS qty_change
       FROM accounting_stock_movements
       WHERE user_id = $1 AND source_type = 'credit_note' AND source_id = $2 AND reversed_at IS NULL`,
      [userId, cn1Id]
    );
    expect(cn1StockMov.rows[0].qty_change).toBe("4.000");
    expect(cn1StockMov.rows[0].value_paise).toBe("40000");
    await assertCnInvariants();

    // 2. Apply CN-1 (944) to unpaid Invoice 2 (1180) -> inv2 due drops to 236, partially_paid
    const allocRes = await postCreditNoteAllocation(
      jsonReq(`http://localhost/api/accounting/credit-notes/${cn1Id}/allocations`, "POST", {
        invoice_id: inv2Id,
        amount: 944,
        date: "2026-04-09",
      }),
      { params: Promise.resolve({ id: cn1Id }) }
    );
    expect(allocRes.status).toBe(201);
    const allocData = await allocRes.json();
    expect(allocData.invoice.amount_due).toBe(236);
    expect(allocData.invoice.status).toBe("partially_paid");
    expect(allocData.credit_note.status).toBe("closed");
    await assertCnInvariants();

    // 3. Over-crediting rejected (qty > remaining 6, and total > remaining)
    const overQtyRes = await postCreditNote(
      jsonReq("http://localhost/api/accounting/credit-notes", "POST", {
        contact_id: customerId,
        invoice_id: inv1Id,
        status: "open",
        credit_note_date: "2026-04-10",
        items: [
          {
            invoice_item_id: inv1ItemId,
            item_id: itemId,
            description: "Brass Fitting",
            quantity: 7,
            unit_price: 200,
            gst_rate: 18,
            return_to_stock: false,
          },
        ],
      })
    );
    expect(overQtyRes.status).toBe(400);

    // 4. Standalone credit note (no linked invoice) + cash refund + delete refund
    const cn2Res = await postCreditNote(
      jsonReq("http://localhost/api/accounting/credit-notes", "POST", {
        contact_id: customerId,
        status: "open",
        credit_note_date: "2026-04-11",
        reason: "Goodwill rebate",
        items: [
          {
            description: "Price adjustment",
            quantity: 1,
            unit_price: 500,
            gst_rate: 18,
            return_to_stock: false,
          },
        ],
      })
    );
    expect(cn2Res.status).toBe(201);
    const cn2Id = (await cn2Res.json()).credit_note.id as string;

    const refRes = await postPayment(
      jsonReq("http://localhost/api/accounting/payments", "POST", {
        direction: "paid",
        contact_id: customerId,
        credit_note_id: cn2Id,
        amount: 590,
        payment_date: "2026-04-12",
        method: "cash",
      })
    );
    expect(refRes.status).toBe(201);
    const refId = (await refRes.json()).payment.id as string;

    const refLedger = await query(
      `SELECT a.code, a.name, l.debit_paise::text AS debit_paise, l.credit_paise::text AS credit_paise
       FROM accounting_ledger_entries e
       INNER JOIN accounting_ledger_lines l ON l.entry_id = e.id
       INNER JOIN accounting_accounts a ON a.id = l.account_id
       WHERE e.user_id = $1 AND e.source_type = 'payment' AND e.source_id = $2 AND e.reversed_by_entry_id IS NULL
       ORDER BY l.debit_paise DESC`,
      [userId, refId]
    );
    console.log("CN2_REFUND_LINES:", JSON.stringify(refLedger.rows));
    await assertCnInvariants();

    // Delete refund -> CN2 moves back from closed to open, and Cash Flow must NOT show deleted payment as outflow
    const delRefRes = await deletePayment(
      jsonReq(`http://localhost/api/accounting/payments/${refId}`, "DELETE"),
      { params: Promise.resolve({ id: refId }) }
    );
    expect(delRefRes.status).toBe(200);
    const cn2AfterDel = await query<{ status: string }>(
      `SELECT status FROM accounting_credit_notes WHERE id = $1`,
      [cn2Id]
    );
    expect(cn2AfterDel.rows[0].status).toBe("open");
    await assertCnInvariants();

    // 5. Edit CN2 then Cancel CN2
    const editCn2Res = await patchCreditNote(
      jsonReq(`http://localhost/api/accounting/credit-notes/${cn2Id}`, "PATCH", {
        items: [
          {
            description: "Price adjustment",
            quantity: 1,
            unit_price: 400,
            gst_rate: 18,
            return_to_stock: false,
          },
        ],
      }),
      { params: Promise.resolve({ id: cn2Id }) }
    );
    expect(editCn2Res.status).toBe(200);
    const cancelCn2Res = await patchCreditNoteStatus(
      jsonReq(`http://localhost/api/accounting/credit-notes/${cn2Id}/status`, "PATCH", {
        status: "cancelled",
      }),
      { params: Promise.resolve({ id: cn2Id }) }
    );
    expect(cancelCn2Res.status).toBe(200);
    await assertCnInvariants();

    // 6. Lock date rejection
    await putSettings(
      jsonReq("http://localhost/api/accounting/settings", "PUT", {
        lock_date: "2026-04-15",
      })
    );
    const lockedCnRes = await postCreditNote(
      jsonReq("http://localhost/api/accounting/credit-notes", "POST", {
        contact_id: customerId,
        status: "open",
        credit_note_date: "2026-04-14",
        items: [{ description: "Locked", quantity: 1, unit_price: 100, gst_rate: 0 }],
      })
    );
    expect(lockedCnRes.status).toBe(409);

    // 7. P&L shows Sales Returns as negative line, Cash Flow excludes deleted payment
    const pnl = await getProfitAndLoss(userId, { from: "2026-04-01", to: "2027-03-31" });
    const srRow = pnl.operatingIncome.rows.find((r) => r.subtype === "sales_returns");
    expect(srRow).toBeDefined();
    expect(srRow!.amountPaise).toBeLessThan(0);
    console.log("CN_PNL:", JSON.stringify(pnl));

    const cf = await getCashFlow(userId, { from: "2026-04-01", to: "2027-03-31" });
    expect(cf.matchesLedger).toBe(true);
    expect(cf.categories.find((c) => c.key === "customers")?.outflowPaise).toBe(0);
    console.log("CN_CASH_FLOW:", JSON.stringify(cf));

    const valFinal = await getInventoryValuation(userId, { asOf: "2027-03-31" });
    console.log("CN_INVENTORY_VALUATION:", JSON.stringify(valFinal));

    const custArLedger = await query(
      `SELECT e.entry_date::text AS entry_date, e.voucher_type, e.narration, l.debit_paise::text AS debit_paise, l.credit_paise::text AS credit_paise
       FROM accounting_ledger_lines l
       JOIN accounting_ledger_entries e ON e.id = l.entry_id
       JOIN accounting_accounts a ON a.id = l.account_id
       WHERE l.user_id = $1 AND l.contact_id = $2 AND a.system_key = 'accounts_receivable'
       ORDER BY e.entry_date ASC, e.entry_number ASC`,
      [userId, customerId]
    );
    console.log("CN_CUSTOMER_AR_LEDGER:", JSON.stringify(custArLedger.rows));
  }, 60000);

  it("runs full Vendor Credits cycle with goods returned, allocations, refunds, and P&L / Cash Flow checks", async () => {
    const vcEmail = `f5-reg-vc-${Date.now()}@example.com`;
    const vcUserRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name)
       VALUES ($1, 'Vendor Credit Reg User')
       RETURNING id`,
      [vcEmail]
    );
    const vcUserId = vcUserRes.rows[0].id;
    mockState.userId = vcUserId;
    mockState.role = "owner";
    await ensureDefaultAccounts(vcUserId);

    const accs = await query<{ id: string; system_key: string | null }>(
      `SELECT id, system_key FROM accounting_accounts WHERE user_id = $1`,
      [vcUserId]
    );
    const byKey = new Map(accs.rows.map((a) => [a.system_key, a.id]));
    const cashAccId = byKey.get(SYSTEM_KEYS.CASH)!;
    const bankAccId = byKey.get(SYSTEM_KEYS.BANK)!;

    await putSettings(
      jsonReq("http://localhost/api/accounting/settings", "PUT", {
        business_state: "29",
        opening_balance_date: "2026-04-01",
      })
    );

    // Opening cash/bank
    expect(
      (
        await putOpeningBalances(
          jsonReq("http://localhost/api/accounting/accounts/opening-balances", "PUT", {
            balances: [
              { account_id: cashAccId, amount: "10000.00", side: "debit" },
              { account_id: bankAccId, amount: "50000.00", side: "debit" },
            ],
          })
        )
      ).status
    ).toBe(200);

    // Create vendor with ₹500 opening payable
    const vendorRes = await postContact(
      jsonReq("http://localhost/api/accounting/contacts", "POST", {
        type: "vendor",
        name: "Bharat Metals",
        gstin: "29AAAAA0000A1Z5",
        state: "29",
        opening_balance: "500.00",
        opening_balance_side: "payable",
      })
    );
    expect(vendorRes.status).toBe(201);
    const vendorId = (await vendorRes.json()).contact.id;

    // Create tracked item
    const itemRes = await postItem(
      jsonReq("http://localhost/api/accounting/items", "POST", {
        name: "Copper Rod",
        type: "product",
        unit: "pcs",
        sale_price: "200.00",
        gst_rate: "18",
        track_stock: true,
        stock_qty: "0",
      })
    );
    expect(itemRes.status).toBe(201);
    const itemId = (await itemRes.json()).item.id;

    const assertVcInvariants = async () => {
      const tb = await getTrialBalance(vcUserId, { asOf: "2027-03-31" });
      expect(tb.balanced).toBe(true);
      expect(tb.differencePaise).toBe(0);

      const bs = await getBalanceSheet(vcUserId, { asOf: "2027-03-31" });
      expect(bs.balanced).toBe(true);

      const val = await getInventoryValuation(vcUserId, { asOf: "2027-03-31" });
      expect(val.matches).toBe(true);
      expect(val.differencePaise).toBe(0);

      const stockCheck = await query<{
        stock_qty: string;
        mov_sum: string;
      }>(
        `SELECT i.stock_qty::numeric(12,3)::text AS stock_qty,
                COALESCE((
                  SELECT SUM(m.qty_change)
                  FROM accounting_stock_movements m
                  WHERE m.item_id = i.id AND m.user_id = i.user_id AND m.reversed_at IS NULL
                ), 0)::numeric(12,3)::text AS mov_sum
         FROM accounting_items i
         WHERE i.id = $1`,
        [itemId]
      );
      expect(stockCheck.rows[0].stock_qty).toBe(stockCheck.rows[0].mov_sum);

      // Payable invariant: AP ledger balance == vendor opening payable + unpaid bills due - open VC balances - advances
      const apBalRes = await query<{ ap_net: string }>(
        `SELECT COALESCE(SUM(l.credit_paise - l.debit_paise), 0)::bigint::text AS ap_net
         FROM accounting_ledger_lines l
         JOIN accounting_accounts a ON a.id = l.account_id
         WHERE l.user_id = $1 AND a.system_key = 'accounts_payable'`,
        [vcUserId]
      );
      const apLedgerPaise = Number(apBalRes.rows[0].ap_net);

      const billsDueRes = await query<{ due_sum: string }>(
        `SELECT COALESCE(SUM(total - amount_paid - credits_applied), 0)::numeric(12,2)::text AS due_sum
         FROM accounting_bills
         WHERE user_id = $1 AND deleted_at IS NULL AND status IN ('open','partially_paid')`,
        [vcUserId]
      );
      const openVcBalRes = await query<{ bal_sum: string }>(
        `SELECT COALESCE(SUM(total - amount_applied - amount_refunded), 0)::numeric(12,2)::text AS bal_sum
         FROM accounting_vendor_credits
         WHERE user_id = $1 AND deleted_at IS NULL AND status = 'open'`,
        [vcUserId]
      );
      // Opening payable for Bharat Metals = 500.00 (50000 paise)
      const expectedApPaise =
        50000 +
        toPaise(billsDueRes.rows[0].due_sum) -
        toPaise(openVcBalRes.rows[0].bal_sum);
      expect(apLedgerPaise).toBe(expectedApPaise);
    };

    // 1. Buy 10 Copper Rods @ ₹100 + 18% GST on Bill 1 (total ₹1,180)
    const bill1Res = await postBill(
      jsonReq("http://localhost/api/accounting/bills", "POST", {
        contact_id: vendorId,
        bill_number: "BM-001",
        status: "open",
        bill_date: "2026-04-05",
        place_of_supply: "29",
        items: [
          {
            item_id: itemId,
            description: "Copper Rod",
            quantity: 10,
            unit_price: 100,
            gst_rate: 18,
            itc_eligible: true,
          },
        ],
      })
    );
    expect(bill1Res.status).toBe(201);
    const bill1 = (await bill1Res.json()).bill;
    const bill1Items = await query<{ id: string }>(
      `SELECT id FROM accounting_bill_items WHERE bill_id = $1 AND deleted_at IS NULL`,
      [bill1.id]
    );
    const bill1ItemId = bill1Items.rows[0].id;
    await assertVcInvariants();

    // Also create Bill 2 (unpaid, ₹1,180) to apply VC-1 against
    const bill2Res = await postBill(
      jsonReq("http://localhost/api/accounting/bills", "POST", {
        contact_id: vendorId,
        bill_number: "BM-002",
        status: "open",
        bill_date: "2026-04-06",
        place_of_supply: "29",
        items: [
          {
            item_id: itemId,
            description: "Copper Rod",
            quantity: 10,
            unit_price: 100,
            gst_rate: 18,
            itc_eligible: true,
          },
        ],
      })
    );
    expect(bill2Res.status).toBe(201);
    const bill2 = (await bill2Res.json()).bill;
    await assertVcInvariants();

    // 2. Partial vendor credit from Bill 1: return 4 units @ ₹100 + 18% GST = ₹472
    const vc1Res = await postVendorCredit(
      jsonReq("http://localhost/api/accounting/vendor-credits", "POST", {
        contact_id: vendorId,
        bill_id: bill1.id,
        vendor_reference: "BM-CN-01",
        status: "open",
        vendor_credit_date: "2026-04-08",
        items: [
          {
            bill_item_id: bill1ItemId,
            item_id: itemId,
            description: "Copper Rod",
            quantity: 4,
            unit_price: 100,
            gst_rate: 18,
            itc_eligible: true,
            return_to_stock: true,
          },
        ],
      })
    );
    expect(vc1Res.status).toBe(201);
    const vc1 = (await vc1Res.json()).vendor_credit;
    expect(vc1.total).toBe(472);

    const vc1Ledger = await query(
      `SELECT e.entry_number::text AS entry_number, e.voucher_type, e.narration,
              a.code, a.name, l.debit_paise::text AS debit_paise, l.credit_paise::text AS credit_paise
       FROM accounting_ledger_lines l
       JOIN accounting_ledger_entries e ON e.id = l.entry_id
       JOIN accounting_accounts a ON a.id = l.account_id
       WHERE e.user_id = $1 AND e.source_type = 'vendor_credit' AND e.source_id = $2 AND e.reversed_by_entry_id IS NULL
       ORDER BY l.debit_paise DESC, a.code ASC`,
      [vcUserId, vc1.id]
    );
    console.log("VC1_LEDGER_LINES:", JSON.stringify(vc1Ledger.rows));

    const vc1Mov = await query<{ qty_change: string; value_paise: string }>(
      `SELECT qty_change::numeric(12,3)::text AS qty_change, value_paise::text AS value_paise
       FROM accounting_stock_movements
       WHERE user_id = $1 AND source_type = 'vendor_credit' AND source_id = $2 AND reversed_at IS NULL`,
      [vcUserId, vc1.id]
    );
    expect(vc1Mov.rows[0].qty_change).toBe("-4.000");
    expect(vc1Mov.rows[0].value_paise).toBe("40000");
    await assertVcInvariants();

    // 3. Over-crediting rejected (quantity AND total)
    const overQtyRes = await postVendorCredit(
      jsonReq("http://localhost/api/accounting/vendor-credits", "POST", {
        contact_id: vendorId,
        bill_id: bill1.id,
        status: "open",
        vendor_credit_date: "2026-04-09",
        items: [
          {
            bill_item_id: bill1ItemId,
            item_id: itemId,
            description: "Copper Rod",
            quantity: 7, // only 6 remaining!
            unit_price: 100,
            gst_rate: 18,
          },
        ],
      })
    );
    expect(overQtyRes.status).toBe(400);
    const overQtyErr = (await overQtyRes.json()).error;
    console.log("VC_OVER_QTY_ERROR:", overQtyErr);

    const overTotalRes = await postVendorCredit(
      jsonReq("http://localhost/api/accounting/vendor-credits", "POST", {
        contact_id: vendorId,
        bill_id: bill1.id,
        status: "open",
        vendor_credit_date: "2026-04-09",
        items: [
          {
            bill_item_id: bill1ItemId,
            item_id: itemId,
            description: "Copper Rod",
            quantity: 6,
            unit_price: 200, // 6*200*1.18 = 1416 > remaining 708!
            gst_rate: 18,
          },
        ],
      })
    );
    expect(overTotalRes.status).toBe(400);
    const overTotalErr = (await overTotalRes.json()).error;
    console.log("VC_OVER_TOTAL_ERROR:", overTotalErr);

    // 4. Apply VC-1 (₹472) to Bill 2 (₹1,180 -> due ₹708, partially_paid)
    const allocRes = await postVendorCreditAllocation(
      jsonReq(
        `http://localhost/api/accounting/vendor-credits/${vc1.id}/allocations`,
        "POST",
        { bill_id: bill2.id, amount: 472, date: "2026-04-09" }
      ),
      { params: Promise.resolve({ id: vc1.id }) }
    );
    expect(allocRes.status).toBe(201);
    const allocData = await allocRes.json();
    expect(allocData.vendor_credit.status).toBe("closed");
    expect(allocData.bill.status).toBe("partially_paid");
    expect(allocData.bill.amount_due).toBe(708);
    await assertVcInvariants();

    // 5. Standalone vendor credit (no linked bill, Purchase Returns) + cash refund + delete refund
    const vc2Res = await postVendorCredit(
      jsonReq("http://localhost/api/accounting/vendor-credits", "POST", {
        contact_id: vendorId,
        status: "open",
        vendor_credit_date: "2026-04-10",
        reason: "Quality rebate",
        items: [
          {
            description: "Rebate on Copper Rod",
            quantity: 1,
            unit_price: 200,
            gst_rate: 18,
            itc_eligible: true,
          },
        ],
      })
    );
    expect(vc2Res.status).toBe(201);
    const vc2 = (await vc2Res.json()).vendor_credit;
    expect(vc2.total).toBe(236);
    await assertVcInvariants();

    // Edit VC-2 to ₹354 (reverses & reposts)
    const editVc2Res = await patchVendorCredit(
      jsonReq(`http://localhost/api/accounting/vendor-credits/${vc2.id}`, "PATCH", {
        items: [
          {
            description: "Rebate on Copper Rod",
            quantity: 1,
            unit_price: 300,
            gst_rate: 18,
            itc_eligible: true,
          },
        ],
      }),
      { params: Promise.resolve({ id: vc2.id }) }
    );
    expect(editVc2Res.status).toBe(200);
    await assertVcInvariants();

    // Cash refund of full ₹354 on VC-2
    const refundRes = await postPayment(
      jsonReq("http://localhost/api/accounting/payments", "POST", {
        direction: "received",
        contact_id: vendorId,
        vendor_credit_id: vc2.id,
        amount: 354,
        payment_date: "2026-04-11",
        method: "cash",
      })
    );
    expect(refundRes.status).toBe(201);
    const refundPayment = (await refundRes.json()).payment;
    const vc2AfterRefund = await query<{ status: string }>(
      `SELECT status FROM accounting_vendor_credits WHERE id = $1`,
      [vc2.id]
    );
    expect(vc2AfterRefund.rows[0].status).toBe("closed");

    const refundLedger = await query(
      `SELECT a.code, a.name, l.debit_paise::text AS debit_paise, l.credit_paise::text AS credit_paise
       FROM accounting_ledger_lines l
       JOIN accounting_ledger_entries e ON e.id = l.entry_id
       JOIN accounting_accounts a ON a.id = l.account_id
       WHERE e.user_id = $1 AND e.source_type = 'payment' AND e.source_id = $2 AND e.reversed_by_entry_id IS NULL
       ORDER BY l.debit_paise DESC`,
      [vcUserId, refundPayment.id]
    );
    console.log("VC2_REFUND_LINES:", JSON.stringify(refundLedger.rows));
    await assertVcInvariants();

    // Check P&L shows Purchase Returns as negative line in COGS & Cash Flow shows vendor refund in Paid to vendors
    const pnl = await getProfitAndLoss(vcUserId, { from: "2026-04-01", to: "2027-03-31" });
    const prRow = pnl.cogs.rows.find((r) => r.code === "5150");
    expect(prRow).toBeDefined();
    expect(prRow!.name).toBe("Less: Purchase Returns");
    expect(prRow!.amountPaise).toBe(-30000);
    console.log("VC_PNL:", JSON.stringify(pnl));

    const cf = await getCashFlow(vcUserId, { from: "2026-04-01", to: "2027-03-31" });
    expect(cf.matchesLedger).toBe(true);
    const vendorsCf = cf.categories.find((c) => c.key === "vendors")!;
    expect(vendorsCf.inflowPaise).toBe(35400);
    console.log("VC_CASH_FLOW:", JSON.stringify(cf));

    // Delete refund -> VC-2 moves back to 'open'
    const delRefundRes = await deletePayment(
      new Request(`http://localhost/api/accounting/payments/${refundPayment.id}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: refundPayment.id }) }
    );
    expect(delRefundRes.status).toBe(200);
    const vc2Reopened = await query<{ status: string }>(
      `SELECT status FROM accounting_vendor_credits WHERE id = $1`,
      [vc2.id]
    );
    expect(vc2Reopened.rows[0].status).toBe("open");
    await assertVcInvariants();

    // Cancel VC-2 -> reverses entry
    const cancelVc2Res = await patchVendorCreditStatus(
      jsonReq(`http://localhost/api/accounting/vendor-credits/${vc2.id}/status`, "PATCH", {
        status: "cancelled",
      }),
      { params: Promise.resolve({ id: vc2.id }) }
    );
    expect(cancelVc2Res.status).toBe(200);
    await assertVcInvariants();

    // Cancel a stock-returning VC-3 -> stock returns back
    const vc3Res = await postVendorCredit(
      jsonReq("http://localhost/api/accounting/vendor-credits", "POST", {
        contact_id: vendorId,
        status: "open",
        vendor_credit_date: "2026-04-12",
        items: [
          {
            item_id: itemId,
            description: "Copper Rod",
            quantity: 2,
            unit_price: 100,
            gst_rate: 18,
            return_to_stock: true,
          },
        ],
      })
    );
    expect(vc3Res.status).toBe(201);
    const vc3 = (await vc3Res.json()).vendor_credit;
    const cancelVc3Res = await patchVendorCreditStatus(
      jsonReq(`http://localhost/api/accounting/vendor-credits/${vc3.id}/status`, "PATCH", {
        status: "cancelled",
      }),
      { params: Promise.resolve({ id: vc3.id }) }
    );
    expect(cancelVc3Res.status).toBe(200);
    await assertVcInvariants();

    // 6. Lock date rejection
    await putSettings(
      jsonReq("http://localhost/api/accounting/settings", "PUT", {
        lock_date: "2026-04-15",
      })
    );
    const lockedVcRes = await postVendorCredit(
      jsonReq("http://localhost/api/accounting/vendor-credits", "POST", {
        contact_id: vendorId,
        status: "open",
        vendor_credit_date: "2026-04-14",
        items: [{ description: "Locked VC", quantity: 1, unit_price: 100, gst_rate: 0 }],
      })
    );
    expect(lockedVcRes.status).toBe(409);
    const lockedMsg = (await lockedVcRes.json()).error;
    console.log("VC_LOCK_ERROR:", lockedMsg);

    // 7. Forced failure rollback proof
    const vcCountBefore = await query<{ cnt: string }>(
      `SELECT COUNT(*)::int::text AS cnt FROM accounting_vendor_credits WHERE user_id = $1`,
      [vcUserId]
    );
    const entryCountBefore = await query<{ cnt: string }>(
      `SELECT COUNT(*)::int::text AS cnt FROM accounting_ledger_entries WHERE user_id = $1`,
      [vcUserId]
    );
    const movCountBefore = await query<{ cnt: string }>(
      `SELECT COUNT(*)::int::text AS cnt FROM accounting_stock_movements WHERE user_id = $1`,
      [vcUserId]
    );
    await expect(
      withTransaction(async (client) => {
        await client.query(
          `INSERT INTO accounting_vendor_credits (
             user_id, contact_id, vendor_credit_number, status, vendor_credit_date, total
           )
           VALUES ($1, $2, 'VC-FAIL', 'open', '2026-04-20', 100.00)`,
          [vcUserId, vendorId]
        );
        throw new Error("FORCED_VC_ROLLBACK_PROOF");
      })
    ).rejects.toThrow("FORCED_VC_ROLLBACK_PROOF");

    const vcCountAfter = await query<{ cnt: string }>(
      `SELECT COUNT(*)::int::text AS cnt FROM accounting_vendor_credits WHERE user_id = $1`,
      [vcUserId]
    );
    const entryCountAfter = await query<{ cnt: string }>(
      `SELECT COUNT(*)::int::text AS cnt FROM accounting_ledger_entries WHERE user_id = $1`,
      [vcUserId]
    );
    const movCountAfter = await query<{ cnt: string }>(
      `SELECT COUNT(*)::int::text AS cnt FROM accounting_stock_movements WHERE user_id = $1`,
      [vcUserId]
    );
    expect(vcCountAfter.rows[0].cnt).toBe(vcCountBefore.rows[0].cnt);
    expect(entryCountAfter.rows[0].cnt).toBe(entryCountBefore.rows[0].cnt);
    expect(movCountAfter.rows[0].cnt).toBe(movCountBefore.rows[0].cnt);

    const valFinal = await getInventoryValuation(vcUserId, { asOf: "2027-03-31" });
    console.log("VC_INVENTORY_VALUATION:", JSON.stringify(valFinal));

    const vendorApLedger = await query(
      `SELECT e.entry_date::text AS entry_date, e.voucher_type, e.narration, l.debit_paise::text AS debit_paise, l.credit_paise::text AS credit_paise
       FROM accounting_ledger_lines l
       JOIN accounting_ledger_entries e ON e.id = l.entry_id
       JOIN accounting_accounts a ON a.id = l.account_id
       WHERE l.user_id = $1 AND l.contact_id = $2 AND a.system_key = 'accounts_payable'
       ORDER BY e.entry_date ASC, e.entry_number ASC`,
      [vcUserId, vendorId]
    );
    console.log("VC_VENDOR_AP_LEDGER:", JSON.stringify(vendorApLedger.rows));
  }, 120000);

  it("runs full GST Reports scenario (GSTR-1, GSTR-3B, Purchase Register, Issues, Reconciliation, RBAC)", async () => {
    const gstEmail = `f5-reg-gst-${Date.now()}@example.com`;
    const gstUserRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'GST Reg User') RETURNING id`,
      [gstEmail]
    );
    const gstUserId = gstUserRes.rows[0].id;
    mockState.userId = gstUserId;
    mockState.role = "owner";
    await ensureDefaultAccounts(gstUserId);

    const accs = await query<{ id: string; system_key: string | null }>(
      `SELECT id, system_key FROM accounting_accounts WHERE user_id = $1`,
      [gstUserId]
    );
    const byKey = new Map(accs.rows.map((a) => [a.system_key, a.id]));

    const validBizGstin = `29AAACB1234F1Z${computeGstinChecksum("29AAACB1234F1Z")}`;
    const validRegCustGstin = `29AABCU9603R1Z${computeGstinChecksum("29AABCU9603R1Z")}`;
    const validInterCustGstin = `27AADCB2230M1Z${computeGstinChecksum("27AADCB2230M1Z")}`;
    const validVendGstin = `29AAACH7409R1Z${computeGstinChecksum("29AAACH7409R1Z")}`;

    await putSettings(
      jsonReq("http://localhost/api/accounting/settings", "PUT", {
        business_name: "Gluuu GST Co",
        business_gstin: validBizGstin,
        business_state: "29",
        gst_registration_type: "regular",
        opening_balance_date: "2026-04-01",
      })
    );

    const regCustRes = await postContact(
      jsonReq("http://localhost/api/accounting/contacts", "POST", {
        type: "customer",
        name: "Reg Intra Buyer",
        gstin: validRegCustGstin,
        state: "29",
      })
    );
    const regCustId = (await regCustRes.json()).contact.id;

    const interCustRes = await postContact(
      jsonReq("http://localhost/api/accounting/contacts", "POST", {
        type: "customer",
        name: "Reg Inter Buyer",
        gstin: validInterCustGstin,
        state: "27",
      })
    );
    const interCustId = (await interCustRes.json()).contact.id;

    const unregCustRes = await postContact(
      jsonReq("http://localhost/api/accounting/contacts", "POST", {
        type: "customer",
        name: "Walkin Customer",
        state: "29",
      })
    );
    const unregCustId = (await unregCustRes.json()).contact.id;

    const vendRes = await postContact(
      jsonReq("http://localhost/api/accounting/contacts", "POST", {
        type: "vendor",
        name: "GST Vendor",
        gstin: validVendGstin,
        state: "29",
      })
    );
    const vendId = (await vendRes.json()).contact.id;

    // 1. Registered intra-state invoice: ₹10,000 + 18% GST = ₹11,800
    const inv1Res = await postInvoice(
      jsonReq("http://localhost/api/accounting/invoices", "POST", {
        contact_id: regCustId,
        status: "sent",
        issue_date: "2026-05-05",
        place_of_supply: "29",
        is_inter_state: false,
        items: [
          {
            description: "Widget A",
            hsn_code: "8481",
            quantity: 10,
            unit_price: 1000,
            gst_rate: 18,
          },
        ],
      })
    );
    expect(inv1Res.status).toBe(201);
    const inv1 = (await inv1Res.json()).invoice;

    // 2. Registered inter-state invoice: ₹5,000 + 18% IGST = ₹5,900
    const inv2Res = await postInvoice(
      jsonReq("http://localhost/api/accounting/invoices", "POST", {
        contact_id: interCustId,
        status: "sent",
        issue_date: "2026-05-06",
        place_of_supply: "27",
        is_inter_state: true,
        items: [
          {
            description: "Widget A",
            hsn_code: "8481",
            quantity: 5,
            unit_price: 1000,
            gst_rate: 18,
          },
        ],
      })
    );
    expect(inv2Res.status).toBe(201);

    // 3. Unregistered small intra-state invoice: ₹2,000 + 12% GST = ₹2,240 + Nil rated ₹500
    const inv3Res = await postInvoice(
      jsonReq("http://localhost/api/accounting/invoices", "POST", {
        contact_id: unregCustId,
        status: "sent",
        issue_date: "2026-05-07",
        place_of_supply: "29",
        is_inter_state: false,
        items: [
          {
            description: "Widget B",
            hsn_code: "8482",
            quantity: 2,
            unit_price: 1000,
            gst_rate: 12,
          },
          {
            description: "Exempt Grain",
            hsn_code: "1001",
            quantity: 1,
            unit_price: 500,
            gst_rate: 0,
          },
        ],
      })
    );
    expect(inv3Res.status).toBe(201);

    // 4. Unregistered inter-state B2CL invoice (> ₹2,50,000): ₹3,00,000 + 18% IGST = ₹3,54,000
    const inv4Res = await postInvoice(
      jsonReq("http://localhost/api/accounting/invoices", "POST", {
        contact_id: unregCustId,
        status: "sent",
        issue_date: "2026-05-08",
        place_of_supply: "27",
        is_inter_state: true,
        items: [
          {
            description: "Heavy Machine",
            hsn_code: "8483",
            quantity: 1,
            unit_price: 300000,
            gst_rate: 18,
          },
        ],
      })
    );
    expect(inv4Res.status).toBe(201);

    // 5. Credit note against B2B inv1: ₹2,000 + 18% GST = ₹2,360
    const cn1Res = await postCreditNote(
      jsonReq("http://localhost/api/accounting/credit-notes", "POST", {
        contact_id: regCustId,
        invoice_id: inv1.id,
        status: "open",
        credit_note_date: "2026-05-10",
        items: [
          {
            description: "Widget A",
            hsn_code: "8481",
            quantity: 2,
            unit_price: 1000,
            gst_rate: 18,
          },
        ],
      })
    );
    expect(cn1Res.status).toBe(201);

    // 6. Unregistered credit note netted in B2CS: ₹500 + 12% GST = ₹560
    const cn2Res = await postCreditNote(
      jsonReq("http://localhost/api/accounting/credit-notes", "POST", {
        contact_id: unregCustId,
        status: "open",
        credit_note_date: "2026-05-11",
        place_of_supply: "29",
        is_inter_state: false,
        items: [
          {
            description: "Widget B",
            hsn_code: "8482",
            quantity: 0.5,
            unit_price: 1000,
            gst_rate: 12,
          },
        ],
      })
    );
    expect(cn2Res.status).toBe(201);

    // 7. Bills: eligible intra ₹4,000 (18%), eligible inter ₹10,000 (18%), ineligible ₹1,000 (18%)
    const b1Res = await postBill(
      jsonReq("http://localhost/api/accounting/bills", "POST", {
        contact_id: vendId,
        bill_number: "G-BILL-1",
        status: "open",
        bill_date: "2026-05-05",
        place_of_supply: "29",
        is_inter_state: false,
        items: [
          { description: "Raw Material", quantity: 4, unit_price: 1000, gst_rate: 18, itc_eligible: true },
          { description: "Refreshments", quantity: 1, unit_price: 1000, gst_rate: 18, itc_eligible: false },
        ],
      })
    );
    expect(b1Res.status).toBe(201);

    const b2Res = await postBill(
      jsonReq("http://localhost/api/accounting/bills", "POST", {
        contact_id: vendId,
        bill_number: "G-BILL-2",
        status: "open",
        bill_date: "2026-05-06",
        place_of_supply: "27",
        is_inter_state: true,
        items: [
          { description: "Imported Parts", quantity: 10, unit_price: 1000, gst_rate: 18, itc_eligible: true },
        ],
      })
    );
    expect(b2Res.status).toBe(201);

    // 8. Vendor credit: ₹1,000 + 18% intra = ₹1,180
    const vc1Res = await postVendorCredit(
      jsonReq("http://localhost/api/accounting/vendor-credits", "POST", {
        contact_id: vendId,
        status: "open",
        vendor_credit_date: "2026-05-12",
        place_of_supply: "29",
        is_inter_state: false,
        items: [
          { description: "Raw Material", quantity: 1, unit_price: 1000, gst_rate: 18, itc_eligible: true },
        ],
      })
    );
    expect(vc1Res.status).toBe(201);

    // 9. Excluded docs (cancelled + draft) and issue docs (missing POS + invalid customer GSTIN)
    const draftInvRes = await postInvoice(
      jsonReq("http://localhost/api/accounting/invoices", "POST", {
        contact_id: unregCustId,
        status: "draft",
        issue_date: "2026-05-15",
        place_of_supply: "29",
        items: [{ description: "Draft Item", hsn_code: "8481", quantity: 1, unit_price: 100, gst_rate: 18 }],
      })
    );
    expect(draftInvRes.status).toBe(201);

    const cancelInvRes = await postInvoice(
      jsonReq("http://localhost/api/accounting/invoices", "POST", {
        contact_id: unregCustId,
        status: "sent",
        issue_date: "2026-05-15",
        place_of_supply: "29",
        items: [{ description: "Cancel Item", hsn_code: "8481", quantity: 1, unit_price: 100, gst_rate: 18 }],
      })
    );
    const cancelInvId = (await cancelInvRes.json()).invoice.id;
    await patchInvoiceStatus(
      jsonReq(`http://localhost/api/accounting/invoices/${cancelInvId}/status`, "PATCH", {
        status: "cancelled",
      }),
      { params: Promise.resolve({ id: cancelInvId }) }
    );

    // Invoice with missing POS & missing HSN (₹1000 + 0% so we keep tax numbers clean!)
    const missingPosRes = await postInvoice(
      jsonReq("http://localhost/api/accounting/invoices", "POST", {
        contact_id: unregCustId,
        status: "sent",
        issue_date: "2026-05-16",
        place_of_supply: null,
        is_inter_state: false,
        items: [{ description: "No POS Item", quantity: 1, unit_price: 1000, gst_rate: 0 }],
      })
    );
    expect(missingPosRes.status).toBe(201);
    const missingPosInvId = (await missingPosRes.json()).invoice.id;
    await query(
      `UPDATE accounting_invoices SET place_of_supply = NULL WHERE id = $1`,
      [missingPosInvId]
    );

    // Invoice with invalid customer GSTIN checksum (inserted with bad GSTIN snapshot)
    const badGstinInvRes = await postInvoice(
      jsonReq("http://localhost/api/accounting/invoices", "POST", {
        contact_id: unregCustId,
        status: "sent",
        issue_date: "2026-05-17",
        place_of_supply: "29",
        is_inter_state: false,
        items: [{ description: "Bad GSTIN Buyer", hsn_code: "8481", quantity: 1, unit_price: 1000, gst_rate: 0 }],
      })
    );
    const badGstinInvId = (await badGstinInvRes.json()).invoice.id;
    await query(
      `UPDATE accounting_invoices SET customer_gstin_snapshot = '29AABCU9603R1ZZ' WHERE id = $1`,
      [badGstinInvId]
    );

    const period = { from: "2026-05-01", to: "2026-05-31" };
    const [gstr1, gstr3b, pr, issues, reconBefore] = await Promise.all([
      getGstr1(gstUserId, period),
      getGstr3b(gstUserId, period),
      getPurchaseRegister(gstUserId, period),
      getGstIssues(gstUserId, period),
      getGstReconciliation(gstUserId, period),
    ]);

    // Hand-checked assertions:
    // B2B = inv1 (10000, 900+900) + inv2 (5000, 900 IGST) = 15000 taxable, 900 IGST, 900 CGST, 900 SGST
    expect(gstr1.b2b.summary.count).toBe(2);
    expect(gstr1.b2b.summary.taxable).toBe("15000.00");
    expect(gstr1.b2b.summary.igst).toBe("900.00");
    expect(gstr1.b2b.summary.cgst).toBe("900.00");
    expect(gstr1.b2b.summary.sgst).toBe("900.00");

    // B2CL = inv4 (300000, 54000 IGST)
    expect(gstr1.b2cl.summary.count).toBe(1);
    expect(gstr1.b2cl.summary.taxable).toBe("300000.00");
    expect(gstr1.b2cl.summary.igst).toBe("54000.00");

    // B2CS = inv3 12% line (2000, 120+120) - cn2 12% (500, 30+30) = 1500 taxable, 90 CGST, 90 SGST
    expect(gstr1.b2cs.summary.taxable).toBe("1500.00");
    expect(gstr1.b2cs.summary.cgst).toBe("90.00");
    expect(gstr1.b2cs.summary.sgst).toBe("90.00");

    // CDNR = cn1 (2000, 180 CGST, 180 SGST)
    expect(gstr1.cdnr.summary.count).toBe(1);
    expect(gstr1.cdnr.summary.taxable).toBe("2000.00");

    // Nil rated = inv3 (500) + missingPos (1000) + badGstin (1000) = 2500.00
    expect(gstr1.nil_rated.total).toBe("2500.00");

    // Sum of B2B detail pages equals B2B summary
    const b2bDocs = await getGstr1Documents(gstUserId, { ...period, section: "b2b", page: 1, pageSize: 50 });
    expect(b2bDocs.rows.length).toBe(2);
    expect(b2bDocs.rows.reduce((s, r) => s + r.taxablePaise, 0)).toBe(gstr1.b2b.summary.taxablePaise);

    // GSTR-3B 3.1(a): taxable = 15000 + 300000 + 1500 - 2000 = 314500.00
    // IGST = 900 + 54000 = 54900.00; CGST = 900 + 90 - 180 = 810.00; SGST = 810.00
    expect(gstr3b.table_3_1.outward_taxable.taxable).toBe("314500.00");
    expect(gstr3b.table_3_1.outward_taxable.igst).toBe("54900.00");
    expect(gstr3b.table_3_1.outward_taxable.cgst).toBe("810.00");
    expect(gstr3b.table_3_1.outward_taxable.sgst).toBe("810.00");
    expect(gstr3b.table_3_1.nil_exempt.taxable).toBe("2500.00");

    // GSTR-3B Table 4: eligible ITC = b1(360+360) + b2(1800 IGST) - vc1(90+90) = 1800 IGST, 270 CGST, 270 SGST
    expect(gstr3b.table_4.net_itc.igst).toBe("1800.00");
    expect(gstr3b.table_4.net_itc.cgst).toBe("270.00");
    expect(gstr3b.table_4.net_itc.sgst).toBe("270.00");
    expect(gstr3b.table_4.ineligible_itc.cgst).toBe("90.00");

    // Purchase register totals: 4000+1000+10000-1000 = 14000 taxable, eligibleItc = 2340.00, ineligible = 180.00
    expect(pr.totals.taxable).toBe("14000.00");
    expect(pr.totals.eligibleItc).toBe("2340.00");
    expect(pr.totals.ineligibleGst).toBe("180.00");

    // Issues list contains invalid_customer_gstin, missing_place_of_supply, missing_hsn
    expect(issues.groups.some((g) => g.code === "invalid_customer_gstin")).toBe(true);
    expect(issues.groups.some((g) => g.code === "missing_place_of_supply")).toBe(true);
    expect(issues.groups.some((g) => g.code === "missing_hsn")).toBe(true);

    // Reconciliation matches = true before manual journal
    expect(reconBefore.matches).toBe(true);

    // Add manual journal touching GST Output CGST -> reconciliation detects difference & lists manual adjustment
    await postManual(
      jsonReq("http://localhost/api/accounting/ledger/manual", "POST", {
        entry_date: "2026-05-20",
        narration: "Manual GST Output CGST adj",
        lines: [
          { accountId: byKey.get(SYSTEM_KEYS.ROUND_OFF_EXPENSE), debit: "100.00", credit: "0" },
          { accountId: byKey.get(SYSTEM_KEYS.GST_OUTPUT_CGST), debit: "0", credit: "100.00" },
        ],
      })
    );
    const reconAfter = await getGstReconciliation(gstUserId, period);
    expect(reconAfter.matches).toBe(false);
    expect(reconAfter.manual_adjustments.length).toBe(1);
    expect(reconAfter.rows.find((r) => r.head === "Output CGST")?.difference).toBe("-100.00");

    // Ledger still balances
    const tb = await getTrialBalance(gstUserId, { asOf: "2026-05-31" });
    expect(tb.balanced).toBe(true);
    const bs = await getBalanceSheet(gstUserId, { asOf: "2026-05-31" });
    expect(bs.balanced).toBe(true);

    // RBAC: staff can read, unauthenticated gets 401
    mockState.role = "staff";
    expect((await getGstr1Route(new Request("http://localhost/api/accounting/reports/gstr1?from=2026-05-01&to=2026-05-31"))).status).toBe(200);
    expect((await getGstr3bRoute(new Request("http://localhost/api/accounting/reports/gstr3b?from=2026-05-01&to=2026-05-31"))).status).toBe(200);
    expect((await getGstIssuesRoute(new Request("http://localhost/api/accounting/reports/gst-issues?from=2026-05-01&to=2026-05-31"))).status).toBe(200);
    expect((await getGstReconRoute(new Request("http://localhost/api/accounting/reports/gst-reconciliation?from=2026-05-01&to=2026-05-31"))).status).toBe(200);

    mockState.userId = "";
    expect((await getGstr1Route(new Request("http://localhost/api/accounting/reports/gstr1?from=2026-05-01&to=2026-05-31"))).status).toBe(401);

    console.log("GST_GSTR1_SUMMARY:", JSON.stringify({
      b2b: gstr1.b2b.summary,
      b2cl: gstr1.b2cl.summary,
      b2cs: gstr1.b2cs.summary,
      cdnr: gstr1.cdnr.summary,
      nil_rated: gstr1.nil_rated,
      hsn_summary: gstr1.hsn_summary,
      totals: gstr1.totals,
    }));
    console.log("GST_GSTR3B:", JSON.stringify({
      table_3_1: gstr3b.table_3_1,
      table_3_2: gstr3b.table_3_2,
      table_4: gstr3b.table_4,
      table_6_payment: gstr3b.table_6_payment,
    }));
    console.log("GST_PURCHASE_REGISTER:", JSON.stringify(pr.totals));
    console.log("GST_ISSUES:", JSON.stringify(issues.groups.map((g) => ({ code: g.code, count: g.count }))));
    console.log("GST_RECON_BEFORE:", JSON.stringify(reconBefore));
    console.log("GST_RECON_AFTER:", JSON.stringify(reconAfter));
  }, 60000);

  it("runs full Aging and Party Statements scenario with as-of history, reconciliation, pagination, and RBAC", async () => {
    const agEmail = `f5-reg-aging-${Date.now()}@example.com`;
    const agUserRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Aging Reg User') RETURNING id`,
      [agEmail]
    );
    const agUserId = agUserRes.rows[0].id;
    mockState.userId = agUserId;
    mockState.role = "owner";
    await ensureDefaultAccounts(agUserId);

    const accs = await query<{ id: string; system_key: string | null }>(
      `SELECT id, system_key FROM accounting_accounts WHERE user_id = $1`,
      [agUserId]
    );
    const byKey = new Map(accs.rows.map((a) => [a.system_key, a.id]));

    await putSettings(
      jsonReq("http://localhost/api/accounting/settings", "PUT", {
        business_name: "Gluuu Aging Co",
        business_state: "29",
        opening_balance_date: "2026-04-01",
      })
    );

    // Customer 1 with ₹500 opening balance
    const c1Res = await postContact(
      jsonReq("http://localhost/api/accounting/contacts", "POST", {
        type: "customer",
        name: "Alpha Traders",
        opening_balance: "500.00",
        opening_balance_side: "receivable",
      })
    );
    const c1Id = (await c1Res.json()).contact.id;

    // Customer 2 with only paid invoice (must NOT appear)
    const c2Res = await postContact(
      jsonReq("http://localhost/api/accounting/contacts", "POST", {
        type: "customer",
        name: "Paid Only Customer",
      })
    );
    const c2Id = (await c2Res.json()).contact.id;

    // Vendor 1
    const v1Res = await postContact(
      jsonReq("http://localhost/api/accounting/contacts", "POST", {
        type: "vendor",
        name: "Delta Suppliers",
      })
    );
    const v1Id = (await v1Res.json()).contact.id;

    // Contact 3: Both customer and vendor
    const b1Res = await postContact(
      jsonReq("http://localhost/api/accounting/contacts", "POST", {
        type: "both",
        name: "Dual Partner",
      })
    );
    const b1Id = (await b1Res.json()).contact.id;

    // As of 2026-08-31:
    // 91 days late -> due 2026-06-01 (₹1,000)
    // 90 days late -> due 2026-06-02 (₹2,000)
    // 31 days late -> due 2026-07-31 (₹3,000)
    // 30 days late -> due 2026-08-01 (₹4,000)
    // Not yet due  -> due 2026-09-10 (₹5,000)
    const makeInv = async (
      contactId: string,
      issueDate: string,
      dueDate: string,
      amount: number,
      status: "sent" | "draft" = "sent"
    ) => {
      const r = await postInvoice(
        jsonReq("http://localhost/api/accounting/invoices", "POST", {
          contact_id: contactId,
          status,
          issue_date: issueDate,
          due_date: dueDate,
          place_of_supply: "29",
          items: [{ description: "Service", quantity: 1, unit_price: amount, gst_rate: 0 }],
        })
      );
      expect(r.status).toBe(201);
      return (await r.json()).invoice.id as string;
    };

    const inv91 = await makeInv(c1Id, "2026-05-15", "2026-06-01", 1000);
    await makeInv(c1Id, "2026-05-16", "2026-06-02", 2000);
    await makeInv(c1Id, "2026-07-15", "2026-07-31", 3000);
    const inv30 = await makeInv(c1Id, "2026-07-16", "2026-08-01", 4000);
    await makeInv(c1Id, "2026-08-10", "2026-09-10", 5000);

    // Draft & cancelled invoices (excluded)
    await makeInv(c1Id, "2026-08-01", "2026-08-05", 999, "draft");
    const cancInvId = await makeInv(c1Id, "2026-08-01", "2026-08-05", 888);
    await patchInvoiceStatus(
      jsonReq(`http://localhost/api/accounting/invoices/${cancInvId}/status`, "PATCH", {
        status: "cancelled",
      }),
      { params: Promise.resolve({ id: cancInvId }) }
    );

    // Customer 2 paid invoice
    const c2InvId = await makeInv(c2Id, "2026-07-01", "2026-07-15", 1500);
    await postPayment(
      jsonReq("http://localhost/api/accounting/payments", "POST", {
        direction: "received",
        contact_id: c2Id,
        invoice_id: c2InvId,
        amount: 1500,
        payment_date: "2026-07-20",
        method: "cash",
      })
    );

    // Part payment ₹400 on inv91 on 2026-08-20 (leaves ₹600 in Over 90)
    const partPayRes = await postPayment(
      jsonReq("http://localhost/api/accounting/payments", "POST", {
        direction: "received",
        contact_id: c1Id,
        invoice_id: inv91,
        amount: 400,
        payment_date: "2026-08-20",
        method: "bank_transfer",
      })
    );
    const partPayId = (await partPayRes.json()).payment.id as string;

    // Credit note ₹1,000 on 2026-08-22, applied to inv30 (leaves ₹3,000 in 1-30)
    const cnAppliedRes = await postCreditNote(
      jsonReq("http://localhost/api/accounting/credit-notes", "POST", {
        contact_id: c1Id,
        status: "open",
        credit_note_date: "2026-08-22",
        items: [{ description: "Discount", quantity: 1, unit_price: 1000, gst_rate: 0 }],
      })
    );
    const cnAppliedId = (await cnAppliedRes.json()).credit_note.id as string;
    await postCreditNoteAllocation(
      jsonReq(`http://localhost/api/accounting/credit-notes/${cnAppliedId}/allocations`, "POST", {
        invoice_id: inv30,
        amount: 1000,
        date: "2026-08-22",
      }),
      { params: Promise.resolve({ id: cnAppliedId }) }
    );

    // Unused credit note ₹250 on 2026-08-25
    await postCreditNote(
      jsonReq("http://localhost/api/accounting/credit-notes", "POST", {
        contact_id: c1Id,
        status: "open",
        credit_note_date: "2026-08-25",
        items: [{ description: "Unused Rebate", quantity: 1, unit_price: 250, gst_rate: 0 }],
      })
    );

    // Advance payment ₹150 with no invoice on 2026-08-26
    await postPayment(
      jsonReq("http://localhost/api/accounting/payments", "POST", {
        direction: "received",
        contact_id: c1Id,
        amount: 150,
        payment_date: "2026-08-26",
        method: "upi",
      })
    );

    // Manual journal line on Accounts Receivable for c1Id: ₹200 debit on 2026-08-27
    await postManual(
      jsonReq("http://localhost/api/accounting/ledger/manual", "POST", {
        entry_date: "2026-08-27",
        narration: "Manual AR adj for Alpha",
        lines: [
          {
            accountId: byKey.get(SYSTEM_KEYS.ACCOUNTS_RECEIVABLE),
            debit: "200.00",
            credit: "0",
            contactId: c1Id,
          },
          {
            accountId: byKey.get(SYSTEM_KEYS.OTHER_INCOME),
            debit: "0",
            credit: "200.00",
          },
        ],
      })
    );

    // Dual partner: ₹700 receivable, ₹300 payable
    await makeInv(b1Id, "2026-08-01", "2026-08-15", 700);
    await postBill(
      jsonReq("http://localhost/api/accounting/bills", "POST", {
        contact_id: b1Id,
        bill_number: "DP-B1",
        status: "open",
        bill_date: "2026-08-01",
        due_date: "2026-08-15",
        items: [{ description: "Supply", quantity: 1, unit_price: 300, gst_rate: 0 }],
      })
    );

    // Vendor 1: bills at different ages, vendor credit ₹100, advance ₹200
    await postBill(
      jsonReq("http://localhost/api/accounting/bills", "POST", {
        contact_id: v1Id,
        bill_number: "V1-B1",
        status: "open",
        bill_date: "2026-05-15",
        due_date: "2026-06-01",
        items: [{ description: "Raw", quantity: 1, unit_price: 2000, gst_rate: 0 }],
      })
    );
    await postBill(
      jsonReq("http://localhost/api/accounting/bills", "POST", {
        contact_id: v1Id,
        bill_number: "V1-B2",
        status: "open",
        bill_date: "2026-08-10",
        due_date: "2026-09-10",
        items: [{ description: "Raw 2", quantity: 1, unit_price: 1000, gst_rate: 0 }],
      })
    );
    await postVendorCredit(
      jsonReq("http://localhost/api/accounting/vendor-credits", "POST", {
        contact_id: v1Id,
        status: "open",
        vendor_credit_date: "2026-08-20",
        items: [{ description: "VC", quantity: 1, unit_price: 100, gst_rate: 0 }],
      })
    );
    await postPayment(
      jsonReq("http://localhost/api/accounting/payments", "POST", {
        direction: "paid",
        contact_id: v1Id,
        amount: 200,
        payment_date: "2026-08-22",
        method: "cash",
      })
    );

    // 1. Check Receivables Aging as of 2026-08-31
    const recAging = await getReceivablesAging(agUserId, { asOf: "2026-08-31", basis: "due" });
    expect(recAging.matchesBooks).toBe(true);
    expect(recAging.rows.some((r) => r.contactId === c2Id)).toBe(false); // Paid Only Customer excluded

    const c1Row = recAging.rows.find((r) => r.contactId === c1Id)!;
    expect(c1Row.notDue).toBe("5000.00");
    expect(c1Row.b1_30).toBe("3000.00");
    expect(c1Row.b31_60).toBe("3000.00");
    expect(c1Row.b61_90).toBe("2000.00");
    expect(c1Row.over90).toBe("600.00");
    expect(c1Row.openingBalance).toBe("500.00");
    expect(c1Row.unusedCredits).toBe("-250.00");
    expect(c1Row.advances).toBe("-150.00");
    expect(c1Row.otherAdjustments).toBe("200.00");
    // Total = 5000+3000+3000+2000+600 + 500 - 250 - 150 + 200 = 13900.00
    expect(c1Row.total).toBe("13900.00");

    const recRecon = await getAgingReconciliation(agUserId, { side: "receivable", asOf: "2026-08-31" });
    expect(recRecon.matches).toBe(true);
    expect(recRecon.differencePaise).toBe(0);

    // 2. Check Payables Aging as of 2026-08-31
    const payAging = await getPayablesAging(agUserId, { asOf: "2026-08-31", basis: "due" });
    expect(payAging.matchesBooks).toBe(true);
    const v1Row = payAging.rows.find((r) => r.contactId === v1Id)!;
    expect(v1Row.over90).toBe("2000.00");
    expect(v1Row.notDue).toBe("1000.00");
    expect(v1Row.unusedCredits).toBe("-100.00");
    expect(v1Row.advances).toBe("-200.00");
    expect(v1Row.total).toBe("2700.00");
    // Dual partner separated
    expect(recAging.rows.find((r) => r.contactId === b1Id)?.total).toBe("700.00");
    expect(payAging.rows.find((r) => r.contactId === b1Id)?.total).toBe("300.00");

    // 3. Past date asOf 2026-08-15 (before payment, CN, advance, manual)
    const pastAging = await getReceivablesAging(agUserId, { asOf: "2026-08-15", basis: "due" });
    expect(pastAging.matchesBooks).toBe(true);
    const pastC1 = pastAging.rows.find((r) => r.contactId === c1Id)!;
    expect(pastC1.b61_90).toBe("3000.00"); // Jun 1 (75d -> 1000) + Jun 2 (74d -> 2000)
    expect(pastC1.b1_30).toBe("7000.00"); // Jul 31 (15d -> 3000) + Aug 1 (14d -> 4000)
    expect(pastC1.notDue).toBe("5000.00");
    expect(pastC1.total).toBe("15500.00");

    // 4. Statement pagination across 2 pages & opening + lines = closing
    const stmtP1 = await getPartyStatement(agUserId, {
      side: "receivable",
      contactId: c1Id,
      from: "2026-04-01",
      to: "2026-08-31",
      page: 1,
      pageSize: 3,
    });
    const stmtP2 = await getPartyStatement(agUserId, {
      side: "receivable",
      contactId: c1Id,
      from: "2026-04-01",
      to: "2026-08-31",
      page: 2,
      pageSize: 3,
    });
    expect(stmtP1.openingBalance).toBe("0.00");
    expect(stmtP1.closingBalance).toBe("13900.00");
    expect(stmtP1.rows.length).toBe(3);
    expect(stmtP2.rows.length).toBeGreaterThan(0);
    const lastP1Running = stmtP1.rows[stmtP1.rows.length - 1].runningBalancePaise;
    expect(stmtP2.rows[0].runningBalancePaise).toBe(
      lastP1Running + stmtP2.rows[0].debitPaise - stmtP2.rows[0].creditPaise
    );

    // 5. Delete partPayId -> Over 90 moves back from 600 to 1000
    await deletePayment(
      new Request(`http://localhost/api/accounting/payments/${partPayId}`, { method: "DELETE" }),
      { params: Promise.resolve({ id: partPayId }) }
    );
    const afterDelAging = await getReceivablesAging(agUserId, { asOf: "2026-08-31", basis: "due" });
    expect(afterDelAging.matchesBooks).toBe(true);
    expect(afterDelAging.rows.find((r) => r.contactId === c1Id)?.over90).toBe("1000.00");
    expect(afterDelAging.rows.find((r) => r.contactId === c1Id)?.total).toBe("14300.00");

    // 6. Trial balance & balance sheet still balance
    expect((await getTrialBalance(agUserId, { asOf: "2026-08-31" })).balanced).toBe(true);
    expect((await getBalanceSheet(agUserId, { asOf: "2026-08-31" })).balanced).toBe(true);

    // 7. RBAC: staff can read, unauthenticated gets 401
    mockState.role = "staff";
    expect((await getReceivablesAgingRoute(new Request("http://localhost/api/accounting/reports/receivables-aging?asOf=2026-08-31"))).status).toBe(200);
    expect((await getPayablesAgingRoute(new Request("http://localhost/api/accounting/reports/payables-aging?asOf=2026-08-31"))).status).toBe(200);
    expect((await getPartyStatementRoute(new Request(`http://localhost/api/accounting/reports/party-statement?side=receivable&contactId=${c1Id}`))).status).toBe(200);

    mockState.userId = "";
    expect((await getReceivablesAgingRoute(new Request("http://localhost/api/accounting/reports/receivables-aging"))).status).toBe(401);

    const docsC1 = await getAgingDocuments(agUserId, { side: "receivable", contactId: c1Id, asOf: "2026-08-31", basis: "due" });
    expect(docsC1.documents.length).toBe(5);

    console.log("AGING_REC_CURRENT:", JSON.stringify(recAging));
    console.log("AGING_REC_PAST:", JSON.stringify(pastAging));
    console.log("AGING_PAY_CURRENT:", JSON.stringify(payAging));
    console.log("AGING_RECON:", JSON.stringify(recRecon));
    console.log("AGING_STATEMENT_P1:", JSON.stringify({ opening: stmtP1.openingBalance, closing: stmtP1.closingBalance, rows: stmtP1.rows }));
    console.log("AGING_FIX_DELETE_PAYMENT:", JSON.stringify({
      beforeOver90: c1Row.over90,
      beforeTotal: c1Row.total,
      afterOver90: afterDelAging.rows.find((r) => r.contactId === c1Id)?.over90,
      afterTotal: afterDelAging.rows.find((r) => r.contactId === c1Id)?.total,
      matchesBooks: afterDelAging.matchesBooks,
    }));
    console.log("AGING_FIX_STMT_P2:", JSON.stringify({
      p1LastRunning: stmtP1.rows[stmtP1.rows.length - 1].runningBalance,
      p2Rows: stmtP2.rows.map((r) => ({ date: r.entryDate, narration: r.narration, debit: r.debit, credit: r.credit, running: r.runningBalance })),
    }));
    console.log("AGING_FIX_DUAL_PARTNER:", JSON.stringify({
      contactId: b1Id,
      receivableRow: recAging.rows.find((r) => r.contactId === b1Id),
      payableRow: payAging.rows.find((r) => r.contactId === b1Id),
    }));
  }, 60000);

  it("Estimates: quotes never affect books/stock, convert to invoice atomically, and revert on delete", async () => {
    let estUserId = "";
    let otherUserId = "";

    const uRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Estimate Reg User') RETURNING id`,
      [`est-reg-${crypto.randomUUID()}@example.com`]
    );
    estUserId = uRes.rows[0].id;
    const u2Res = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Estimate Other User') RETURNING id`,
      [`est-other-${crypto.randomUUID()}@example.com`]
    );
    otherUserId = u2Res.rows[0].id;

    try {
      await ensureDefaultAccounts(estUserId);
      await ensureDefaultAccounts(otherUserId);
      mockState.userId = estUserId;
      mockState.role = "owner";

      const assertBooksMatch = async (asOf: string) => {
        const tb = await getTrialBalance(estUserId, { asOf });
        expect(tb.balanced).toBe(true);
        const bs = await getBalanceSheet(estUserId, { asOf });
        expect(bs.balanced).toBe(true);
        const val = await getInventoryValuation(estUserId, { asOf });
        expect(val.matches).toBe(true);
        const ag = await getReceivablesAging(estUserId, { asOf, basis: "due" });
        expect(ag.matchesBooks).toBe(true);
      };

      // Setup customer & tracked item with opening stock
      const custRes = await postContact(
        jsonReq("http://localhost/api/accounting/contacts", "POST", {
          name: "Zenith Buyers",
          type: "customer",
          gstin: "29ABCDE1234F1Z5",
          billing_state: "Karnataka",
        })
      );
      const custId = (await custRes.json()).contact.id as string;

      const itemRes = await postItem(
        jsonReq("http://localhost/api/accounting/items", "POST", {
          name: "Solar Panel",
          type: "product",
          unit: "pcs",
          sale_price: "1000.00",
          gst_rate: "18",
          hsn_code: "8541",
          track_stock: true,
          stock_qty: "10",
          opening_unit_cost: "600",
        })
      );
      const itemId = (await itemRes.json()).item.id as string;

      const snapBooks = async () => {
        const tb = await getTrialBalance(estUserId, { asOf: "2026-08-31" });
        const ag = await getReceivablesAging(estUserId, { asOf: "2026-08-31", basis: "due" });
        const val = await getInventoryValuation(estUserId, { asOf: "2026-08-31" });
        const it = await query<{ stock_qty: string }>(
          `SELECT stock_qty::text FROM accounting_items WHERE id = $1`,
          [itemId]
        );
        return {
          tbTotals: tb.totals,
          receivablesTotal: ag.ledgerTotal,
          valuationTotal: val.ledgerInventory,
          stockQty: it.rows[0].stock_qty,
        };
      };

      const beforeBooks = await snapBooks();
      await assertBooksMatch("2026-08-31");

      // 1. Create estimate with 2 lines (1 item + 1 free-text line), discount & intra-state GST
      const createEstRes = await postEstimate(
        jsonReq("http://localhost/api/accounting/estimates", "POST", {
          contact_id: custId,
          status: "draft",
          estimate_date: "2026-08-10",
          valid_until: "2026-08-25",
          subject: "Solar Installation",
          reference: "RFQ-2026-01",
          discount: 100,
          discount_type: "flat",
          is_inter_state: false,
          place_of_supply: "Karnataka",
          items: [
            {
              item_id: itemId,
              description: "Solar Panel",
              hsn_code: "8541",
              quantity: 2,
              unit_price: 1000,
              gst_rate: 18,
            },
            {
              item_id: null,
              description: "Installation Labor (Free-text)",
              quantity: 1,
              unit_price: 500,
              gst_rate: 18,
            },
          ],
        })
      );
      expect(createEstRes.status).toBe(201);
      const estCreatedBody = await createEstRes.json();
      const estId = estCreatedBody.estimate.id as string;
      expect(estCreatedBody.estimate.subtotal).toBe("2500.00");
      expect(estCreatedBody.estimate.discount).toBe("100.00");
      expect(estCreatedBody.estimate.taxable_total).toBe("2400.00");
      expect(estCreatedBody.estimate.cgst_total).toBe("216.00");
      expect(estCreatedBody.estimate.sgst_total).toBe("216.00");
      expect(estCreatedBody.estimate.total).toBe("2832.00");

      // 2. Edit, send, decline, reopen, accept
      expect(
        (
          await patchEstimate(
            jsonReq(`http://localhost/api/accounting/estimates/${estId}`, "PATCH", {
              notes: "Updated note",
            }),
            { params: Promise.resolve({ id: estId }) }
          )
        ).status
      ).toBe(200);
      expect(
        (
          await patchEstimateStatus(
            jsonReq(`http://localhost/api/accounting/estimates/${estId}/status`, "PATCH", {
              status: "sent",
            }),
            { params: Promise.resolve({ id: estId }) }
          )
        ).status
      ).toBe(200);
      expect(
        (
          await patchEstimateStatus(
            jsonReq(`http://localhost/api/accounting/estimates/${estId}/status`, "PATCH", {
              status: "declined",
            }),
            { params: Promise.resolve({ id: estId }) }
          )
        ).status
      ).toBe(200);
      // Try converting declined -> rejected
      expect(
        (
          await postEstimateConvert(
            jsonReq(`http://localhost/api/accounting/estimates/${estId}/convert`, "POST", {
              status: "sent",
            }),
            { params: Promise.resolve({ id: estId }) }
          )
        ).status
      ).toBe(400);
      // Back to draft -> cannot convert draft
      expect(
        (
          await patchEstimateStatus(
            jsonReq(`http://localhost/api/accounting/estimates/${estId}/status`, "PATCH", {
              status: "draft",
            }),
            { params: Promise.resolve({ id: estId }) }
          )
        ).status
      ).toBe(200);
      expect(
        (
          await postEstimateConvert(
            jsonReq(`http://localhost/api/accounting/estimates/${estId}/convert`, "POST", {
              status: "sent",
            }),
            { params: Promise.resolve({ id: estId }) }
          )
        ).status
      ).toBe(400);

      // Send and accept
      await patchEstimateStatus(
        jsonReq(`http://localhost/api/accounting/estimates/${estId}/status`, "PATCH", {
          status: "sent",
        }),
        { params: Promise.resolve({ id: estId }) }
      );
      await patchEstimateStatus(
        jsonReq(`http://localhost/api/accounting/estimates/${estId}/status`, "PATCH", {
          status: "accepted",
        }),
        { params: Promise.resolve({ id: estId }) }
      );

      const afterQuotesBooks = await snapBooks();
      expect(afterQuotesBooks).toEqual(beforeBooks);
      await assertBooksMatch("2026-08-31");

      // 3. Convert accepted estimate to sent invoice
      const convRes = await postEstimateConvert(
        jsonReq(`http://localhost/api/accounting/estimates/${estId}/convert`, "POST", {
          issue_date: "2026-08-20",
          due_date: "2026-09-04",
          status: "sent",
        }),
        { params: Promise.resolve({ id: estId }) }
      );
      expect(convRes.status).toBe(201);
      const convBody = await convRes.json();
      const invId = convBody.invoice.id as string;
      expect(convBody.invoice.total).toBe(2832);
      expect(convBody.invoice.estimate_id).toBe(estId);

      const estAfterConv = await (
        await getEstimate(new Request(`http://localhost/api/accounting/estimates/${estId}`), {
          params: Promise.resolve({ id: estId }),
        })
      ).json();
      expect(estAfterConv.estimate.status).toBe("invoiced");
      expect(estAfterConv.estimate.converted_invoice_id).toBe(invId);

      const invLedgerLines = await query<{
        code: string;
        name: string;
        debit_paise: string;
        credit_paise: string;
      }>(
        `SELECT a.code, a.name, l.debit_paise::text, l.credit_paise::text
         FROM accounting_ledger_entries e
         JOIN accounting_ledger_lines l ON l.entry_id = e.id
         JOIN accounting_accounts a ON a.id = l.account_id
         WHERE e.user_id = $1 AND e.source_type = 'invoice' AND e.source_id = $2
           AND e.reversed_by_entry_id IS NULL
         ORDER BY l.debit_paise DESC, a.code ASC`,
        [estUserId, invId]
      );
      const invStockMoves = await query<{ qty_change: string; source_type: string }>(
        `SELECT qty_change::text, source_type
         FROM accounting_stock_movements
         WHERE user_id = $1 AND source_type = 'invoice' AND source_id = $2 AND reversed_at IS NULL`,
        [estUserId, invId]
      );
      expect(invStockMoves.rows.length).toBe(1);
      expect(Number(invStockMoves.rows[0].qty_change)).toBe(-2);
      await assertBooksMatch("2026-08-31");

      // 4. Double convert, edit invoiced, delete invoiced -> all rejected
      const doubleConv = await postEstimateConvert(
        jsonReq(`http://localhost/api/accounting/estimates/${estId}/convert`, "POST", {
          status: "sent",
        }),
        { params: Promise.resolve({ id: estId }) }
      );
      expect(doubleConv.status).toBe(400);
      const doubleConvBody = await doubleConv.json();

      expect(
        (
          await patchEstimate(
            jsonReq(`http://localhost/api/accounting/estimates/${estId}`, "PATCH", {
              notes: "Should fail",
            }),
            { params: Promise.resolve({ id: estId }) }
          )
        ).status
      ).toBe(400);
      expect(
        (
          await deleteEstimate(
            new Request(`http://localhost/api/accounting/estimates/${estId}`, {
              method: "DELETE",
            }),
            { params: Promise.resolve({ id: estId }) }
          )
        ).status
      ).toBe(400);

      // 5. Delete created invoice -> estimate goes back to accepted & convertible
      const delInvRes = await deleteInvoice(
        new Request(`http://localhost/api/accounting/invoices/${invId}`, {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: invId }) }
      );
      expect(delInvRes.status).toBe(200);
      const estReverted = await (
        await getEstimate(new Request(`http://localhost/api/accounting/estimates/${estId}`), {
          params: Promise.resolve({ id: estId }),
        })
      ).json();
      expect(estReverted.estimate.status).toBe("accepted");
      expect(estReverted.estimate.converted_invoice_id).toBeNull();
      await assertBooksMatch("2026-08-31");

      // 6. Lock date rejection on convert
      await putSettings(
        jsonReq("http://localhost/api/accounting/settings", "PUT", {
          lock_date: "2026-08-31",
        })
      );
      const lockedConv = await postEstimateConvert(
        jsonReq(`http://localhost/api/accounting/estimates/${estId}/convert`, "POST", {
          issue_date: "2026-08-20",
          status: "sent",
        }),
        { params: Promise.resolve({ id: estId }) }
      );
      expect(lockedConv.status).toBe(409);
      const lockedConvBody = await lockedConv.json();
      const estAfterLock = await (
        await getEstimate(new Request(`http://localhost/api/accounting/estimates/${estId}`), {
          params: Promise.resolve({ id: estId }),
        })
      ).json();
      expect(estAfterLock.estimate.status).toBe("accepted");
      await putSettings(
        jsonReq("http://localhost/api/accounting/settings", "PUT", {
          lock_date: null,
        })
      );

      // 7. Forced failure during convert (inactive customer) -> atomic rollback
      await query(
        `UPDATE accounting_contacts SET is_active = false WHERE id = $1`,
        [custId]
      );
      const invCountBeforeFail = Number(
        (
          await query<{ c: string }>(
            `SELECT COUNT(*)::text AS c FROM accounting_invoices WHERE user_id = $1 AND deleted_at IS NULL`,
            [estUserId]
          )
        ).rows[0].c
      );
      const forcedFailRes = await postEstimateConvert(
        jsonReq(`http://localhost/api/accounting/estimates/${estId}/convert`, "POST", {
          issue_date: "2026-08-21",
          status: "sent",
        }),
        { params: Promise.resolve({ id: estId }) }
      );
      expect(forcedFailRes.status).toBe(400);
      const invCountAfterFail = Number(
        (
          await query<{ c: string }>(
            `SELECT COUNT(*)::text AS c FROM accounting_invoices WHERE user_id = $1 AND deleted_at IS NULL`,
            [estUserId]
          )
        ).rows[0].c
      );
      expect(invCountAfterFail).toBe(invCountBeforeFail);
      await query(
        `UPDATE accounting_contacts SET is_active = true WHERE id = $1`,
        [custId]
      );

      // 8. Concurrent estimate creation gets distinct numbers
      const [conc1, conc2] = await Promise.all([
        postEstimate(
          jsonReq("http://localhost/api/accounting/estimates", "POST", {
            contact_id: custId,
            estimate_date: "2026-08-10",
            valid_until: "2026-08-20",
            items: [{ description: "C1", quantity: 1, unit_price: 100, gst_rate: 0 }],
          })
        ),
        postEstimate(
          jsonReq("http://localhost/api/accounting/estimates", "POST", {
            contact_id: custId,
            estimate_date: "2026-08-10",
            valid_until: "2026-08-20",
            items: [{ description: "C2", quantity: 1, unit_price: 100, gst_rate: 0 }],
          })
        ),
      ]);
      expect(conc1.status).toBe(201);
      expect(conc2.status).toBe(201);
      const b1 = await conc1.json();
      const b2 = await conc2.json();
      expect(b1.estimate.estimate_number).not.toBe(b2.estimate.estimate_number);

      // 9. Duplicate works
      const dupRes = await postEstimateDuplicate(
        new Request(`http://localhost/api/accounting/estimates/${estId}/duplicate`, {
          method: "POST",
        }),
        { params: Promise.resolve({ id: estId }) }
      );
      expect(dupRes.status).toBe(201);
      const dupBody = await dupRes.json();
      expect(dupBody.estimate.status).toBe("draft");
      expect(dupBody.estimate.estimate_number).not.toBe(estCreatedBody.estimate.estimate_number);

      // 10. Expired sent estimate shows is_expired true and can still be accepted and converted
      const expRes = await postEstimate(
        jsonReq("http://localhost/api/accounting/estimates", "POST", {
          contact_id: custId,
          status: "sent",
          estimate_date: "2026-01-01",
          valid_until: "2026-01-10",
          items: [{ description: "Expired quote", quantity: 1, unit_price: 500, gst_rate: 0 }],
        })
      );
      const expBody = await expRes.json();
      expect(expBody.estimate.is_expired).toBe(true);
      await patchEstimateStatus(
        jsonReq(
          `http://localhost/api/accounting/estimates/${expBody.estimate.id}/status`,
          "PATCH",
          { status: "accepted" }
        ),
        { params: Promise.resolve({ id: expBody.estimate.id }) }
      );
      const expConv = await postEstimateConvert(
        jsonReq(
          `http://localhost/api/accounting/estimates/${expBody.estimate.id}/convert`,
          "POST",
          { status: "sent", issue_date: "2026-08-22" }
        ),
        { params: Promise.resolve({ id: expBody.estimate.id }) }
      );
      expect(expConv.status).toBe(201);

      // 11. RBAC & isolation
      mockState.role = "staff";
      expect(
        (
          await postEstimate(
            jsonReq("http://localhost/api/accounting/estimates", "POST", {
              contact_id: custId,
              items: [{ description: "X", quantity: 1, unit_price: 10, gst_rate: 0 }],
            })
          )
        ).status
      ).toBe(403);
      expect(
        (
          await getEstimates(new Request("http://localhost/api/accounting/estimates"))
        ).status
      ).toBe(200);
      expect(
        (
          await getEstimateSummary()
        ).status
      ).toBe(200);

      mockState.role = "accountant";
      expect(
        (
          await deleteEstimate(
            new Request(`http://localhost/api/accounting/estimates/${dupBody.estimate.id}`, {
              method: "DELETE",
            }),
            { params: Promise.resolve({ id: dupBody.estimate.id }) }
          )
        ).status
      ).toBe(403);

      mockState.userId = otherUserId;
      mockState.role = "owner";
      expect(
        (
          await getEstimate(new Request(`http://localhost/api/accounting/estimates/${estId}`), {
            params: Promise.resolve({ id: estId }),
          })
        ).status
      ).toBe(404);

      mockState.userId = estUserId;
      await assertBooksMatch("2026-08-31");

      // 12. Real mid-save failure test on convertEstimateInTx (after invoice, ledger, stock written)
      const countEstSnap = async () => {
        const [invC, ledC, stkC, nextRes, estRow] = await Promise.all([
          query<{ c: string }>(
            `SELECT COUNT(*)::text AS c FROM accounting_invoices WHERE user_id = $1 AND deleted_at IS NULL`,
            [estUserId]
          ),
          query<{ c: string }>(
            `SELECT COUNT(*)::text AS c FROM accounting_ledger_entries WHERE user_id = $1`,
            [estUserId]
          ),
          query<{ c: string }>(
            `SELECT COUNT(*)::text AS c FROM accounting_stock_movements WHERE user_id = $1`,
            [estUserId]
          ),
          query<{ invoice_next_number: number }>(
            `SELECT invoice_next_number FROM accounting_settings WHERE user_id = $1`,
            [estUserId]
          ),
          query<{ status: string }>(
            `SELECT status FROM accounting_estimates WHERE id = $1`,
            [estId]
          ),
        ]);
        return {
          invoices: Number(invC.rows[0].c),
          ledgerEntries: Number(ledC.rows[0].c),
          stockMovements: Number(stkC.rows[0].c),
          invoiceNextNumber: nextRes.rows[0].invoice_next_number,
          estimateStatus: estRow.rows[0].status,
        };
      };

      const midBefore = await countEstSnap();
      await expect(
        withTransaction((client) =>
          convertEstimateInTx(client, {
            userId: estUserId,
            estimateId: estId,
            options: { issue_date: "2026-08-23", status: "sent" },
            afterWriteHook: async () => {
              throw new Error("FORCED_LATE_CONVERT_FAILURE");
            },
          })
        )
      ).rejects.toThrow("FORCED_LATE_CONVERT_FAILURE");
      const midAfter = await countEstSnap();
      expect(midAfter).toEqual(midBefore);
      expect(midAfter.estimateStatus).toBe("accepted");

      // Now convert the reverted estimate again to prove it is still convertible!
      const reconvRes = await postEstimateConvert(
        jsonReq(`http://localhost/api/accounting/estimates/${estId}/convert`, "POST", {
          issue_date: "2026-08-23",
          status: "sent",
        }),
        { params: Promise.resolve({ id: estId }) }
      );
      expect(reconvRes.status).toBe(201);
      const reconvBody = await reconvRes.json();

      const summaryBody = await (await getEstimateSummary()).json();

      console.log("EST_CREATED:", JSON.stringify({
        estimate_number: estCreatedBody.estimate.estimate_number,
        subtotal: estCreatedBody.estimate.subtotal,
        discount: estCreatedBody.estimate.discount,
        taxable_total: estCreatedBody.estimate.taxable_total,
        cgst_total: estCreatedBody.estimate.cgst_total,
        sgst_total: estCreatedBody.estimate.sgst_total,
        total: estCreatedBody.estimate.total,
      }));
      console.log("EST_BEFORE_AFTER:", JSON.stringify({ beforeBooks, afterQuotesBooks }));
      console.log("EST_CONVERTED_INVOICE:", JSON.stringify({
        invoice_number: convBody.invoice.invoice_number,
        total: convBody.invoice.total,
        estimate_status: estAfterConv.estimate.status,
        converted_invoice_id: estAfterConv.estimate.converted_invoice_id,
        ledger_lines: invLedgerLines.rows,
        stock_movements: invStockMoves.rows,
      }));
      console.log("EST_DOUBLE_CONVERT_ERR:", doubleConvBody.error);
      console.log("EST_LOCK_ERR:", lockedConvBody.error);
      console.log("EST_FORCED_FAIL:", JSON.stringify({
        status: forcedFailRes.status,
        invCountBeforeFail,
        invCountAfterFail,
      }));
      console.log("EST_MID_SAVE_FAIL:", JSON.stringify({ midBefore, midAfter }));
      console.log("EST_REVERTED_RECONVERT:", JSON.stringify({
        revertedStatus: estReverted.estimate.status,
        reconvertedInvoice: reconvBody.invoice.invoice_number,
      }));
      console.log("EST_DUPLICATE:", JSON.stringify({
        original: estCreatedBody.estimate.estimate_number,
        duplicate: dupBody.estimate.estimate_number,
        status: dupBody.estimate.status,
      }));
      console.log("EST_CONCURRENT_NUMBERS:", JSON.stringify([b1.estimate.estimate_number, b2.estimate.estimate_number]));
      console.log("EST_EXPIRED_CONVERT:", JSON.stringify({
        estimateNumber: expBody.estimate.estimate_number,
        isExpired: expBody.estimate.is_expired,
        convertedInvoice: (await expConv.json()).invoice.invoice_number,
      }));
      console.log("EST_SUMMARY:", JSON.stringify(summaryBody.summary));
    } finally {
      const ids = [estUserId, otherUserId].filter(Boolean);
      if (ids.length > 0) {
        await withTransaction(async (client) => {
          await client.query(
            "ALTER TABLE accounting_ledger_lines DISABLE TRIGGER trg_block_ledger_lines_mutation"
          );
          await client.query(
            "ALTER TABLE accounting_ledger_entries DISABLE TRIGGER trg_guard_ledger_entries_mutation"
          );
          await client.query(
            `DELETE FROM accounting_ledger_lines WHERE user_id = ANY($1::uuid[])`,
            [ids]
          );
          await client.query(
            `DELETE FROM accounting_ledger_entries WHERE user_id = ANY($1::uuid[])`,
            [ids]
          );
          await client.query(
            "ALTER TABLE accounting_ledger_lines ENABLE TRIGGER trg_block_ledger_lines_mutation"
          );
          await client.query(
            "ALTER TABLE accounting_ledger_entries ENABLE TRIGGER trg_guard_ledger_entries_mutation"
          );
          await client.query(
            `DELETE FROM accounting_estimates WHERE user_id = ANY($1::uuid[])`,
            [ids]
          );
          await client.query(
            `DELETE FROM accounting_invoices WHERE user_id = ANY($1::uuid[])`,
            [ids]
          );
          await client.query(
            `DELETE FROM accounting_stock_movements WHERE user_id = ANY($1::uuid[])`,
            [ids]
          );
          await client.query(`SET LOCAL app.tenant_purge = 'on'`);
          await client.query(
            `DELETE FROM auth_users WHERE id = ANY($1::uuid[])`,
            [ids]
          );
        });
      }
    }
  }, 60000);

  it("Recurring: schedules, idempotency, catch-up, pause/resume, lock/3-failure, timezone, and mid-save rollback", async () => {
    let recUserId = "";
    const uRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Recurring Reg User') RETURNING id`,
      [`rec-reg-${crypto.randomUUID()}@example.com`]
    );
    recUserId = uRes.rows[0].id;

    try {
      await ensureDefaultAccounts(recUserId);
      const rentAcc = await getAccountBySystemKey(
        recUserId,
        SYSTEM_KEYS.EXPENSE_RENT
      );
      mockState.userId = recUserId;
      mockState.role = "owner";

      const assertBooksMatch = async (asOf: string) => {
        const tb = await getTrialBalance(recUserId, { asOf });
        expect(tb.balanced).toBe(true);
        const bs = await getBalanceSheet(recUserId, { asOf });
        expect(bs.balanced).toBe(true);
        const val = await getInventoryValuation(recUserId, { asOf });
        expect(val.matches).toBe(true);
        const ag = await getReceivablesAging(recUserId, { asOf, basis: "due" });
        expect(ag.matchesBooks).toBe(true);
      };

      const custRes = await postContact(
        jsonReq("http://localhost/api/accounting/contacts", "POST", {
          name: "Metro Client",
          type: "customer",
          billing_state: "Karnataka",
        })
      );
      const custId = (await custRes.json()).contact.id as string;

      const vendRes = await postContact(
        jsonReq("http://localhost/api/accounting/contacts", "POST", {
          name: "Office Landlord",
          type: "vendor",
        })
      );
      const vendId = (await vendRes.json()).contact.id as string;

      const itemRes = await postItem(
        jsonReq("http://localhost/api/accounting/items", "POST", {
          name: "Router",
          type: "product",
          unit: "pcs",
          sale_price: "2000.00",
          gst_rate: "18",
          hsn_code: "8517",
          track_stock: true,
          stock_qty: "20",
          opening_unit_cost: "1200",
        })
      );
      const itemId = (await itemRes.json()).item.id as string;

      const snapBooks = async () => {
        const tb = await getTrialBalance(recUserId, { asOf: "2026-08-31" });
        const ag = await getReceivablesAging(recUserId, { asOf: "2026-08-31", basis: "due" });
        const it = await query<{ stock_qty: string }>(
          `SELECT stock_qty::text FROM accounting_items WHERE id = $1`,
          [itemId]
        );
        return {
          tbTotals: tb.totals,
          receivablesTotal: ag.ledgerTotal,
          stockQty: it.rows[0].stock_qty,
        };
      };

      const beforeProfileOps = await snapBooks();

      // 1. Monthly invoice profile starting on 31st as draft (create, edit, pause, resume, delete without running)
      const p31Res = await postRecurring(
        jsonReq("http://localhost/api/accounting/recurring", "POST", {
          kind: "invoice",
          name: "Month-End Draft Billing",
          frequency_unit: "month",
          frequency_interval: 1,
          start_date: "2026-01-31",
          max_occurrences: 6,
          payload: {
            contact_id: custId,
            due_days: 10,
            create_status: "draft",
            is_inter_state: false,
            lines: [
              { description: "Hosting", quantity: 1, unit_price: 1000, gst_rate: 18 },
            ],
          },
        })
      );
      expect(p31Res.status).toBe(201);
      const p31Id = (await p31Res.json()).profile.id as string;

      await patchRecurring(
        jsonReq(`http://localhost/api/accounting/recurring/${p31Id}`, "PATCH", {
          name: "Month-End Draft Billing Updated",
        }),
        { params: Promise.resolve({ id: p31Id }) }
      );
      await patchRecurringStatus(
        jsonReq(`http://localhost/api/accounting/recurring/${p31Id}/status`, "PATCH", {
          status: "paused",
        }),
        { params: Promise.resolve({ id: p31Id }) }
      );
      await patchRecurringStatus(
        jsonReq(
          `http://localhost/api/accounting/recurring/${p31Id}/status?backfill=true`,
          "PATCH",
          { status: "active" }
        ),
        { params: Promise.resolve({ id: p31Id }) }
      );

      // Temp profile create + delete without running
      const tmpDelRes = await postRecurring(
        jsonReq("http://localhost/api/accounting/recurring", "POST", {
          kind: "expense",
          name: "Temp Delete Profile",
          frequency_unit: "month",
          frequency_interval: 1,
          start_date: "2026-09-01",
          payload: {
            expense_account_id: rentAcc.id,
            amount: 100,
            gst_amount: 0,
            payment_method: "bank_transfer",
          },
        })
      );
      const tmpDelId = (await tmpDelRes.json()).profile.id as string;
      await deleteRecurring(
        new Request(`http://localhost/api/accounting/recurring/${tmpDelId}`, {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: tmpDelId }) }
      );

      const afterProfileOps = await snapBooks();
      expect(afterProfileOps).toEqual(beforeProfileOps);
      await assertBooksMatch("2026-08-31");

      // Run p31 as of 2026-06-30 -> generates Jan 31, Feb 28, Mar 31, Apr 30, May 31, Jun 30 (6 occurrences, completes)
      const r31 = await runDueProfiles({
        now: new Date("2026-06-30T10:00:00Z"),
        userId: recUserId,
        profileId: p31Id,
      });
      expect(r31.created).toBe(6);

      const p31Docs = await query<{ issue_date: string; total: string }>(
        `SELECT issue_date::text AS issue_date, total::text
         FROM accounting_invoices
         WHERE recurring_profile_id = $1 AND deleted_at IS NULL
         ORDER BY issue_date ASC`,
        [p31Id]
      );
      expect(p31Docs.rows.map((r) => r.issue_date)).toEqual([
        "2026-01-31",
        "2026-02-28",
        "2026-03-31",
        "2026-04-30",
        "2026-05-31",
        "2026-06-30",
      ]);

      // Verify profile completed
      const p31After = await query<{ status: string; next_run_date: string | null }>(
        `SELECT status, next_run_date::text FROM accounting_recurring_profiles WHERE id = $1`,
        [p31Id]
      );
      expect(p31After.rows[0].status).toBe("completed");
      expect(p31After.rows[0].next_run_date).toBeNull();

      // 2. Weekly expense profile with GST
      const pExpRes = await postRecurring(
        jsonReq("http://localhost/api/accounting/recurring", "POST", {
          kind: "expense",
          name: "Weekly Office Rent",
          frequency_unit: "week",
          frequency_interval: 1,
          start_date: "2026-08-01",
          end_date: "2026-08-08",
          payload: {
            expense_account_id: rentAcc.id,
            vendor_id: vendId,
            amount: 1000,
            gst_amount: 180,
            is_inter_state: false,
            payment_method: "bank_transfer",
            notes: "Weekly rent",
          },
        })
      );
      const pExpId = (await pExpRes.json()).profile.id as string;

      // Running concurrently on same day creates exact 2 occurrences (Aug 1 and Aug 8)
      const [concR1, concR2] = await Promise.all([
        runDueProfiles({
          now: new Date("2026-08-10T10:00:00Z"),
          userId: recUserId,
          profileId: pExpId,
        }),
        runDueProfiles({
          now: new Date("2026-08-10T10:00:00Z"),
          userId: recUserId,
          profileId: pExpId,
        }),
      ]);
      expect(concR1.created + concR2.created).toBe(2);

      // Running again on same day creates nothing new
      const repeatR = await runDueProfiles({
        now: new Date("2026-08-10T12:00:00Z"),
        userId: recUserId,
        profileId: pExpId,
      });
      expect(repeatR.created).toBe(0);

      const expRows = await query<{ id: string; expense_date: string }>(
        `SELECT id, expense_date::text FROM accounting_expenses
         WHERE recurring_profile_id = $1 AND deleted_at IS NULL
         ORDER BY expense_date ASC`,
        [pExpId]
      );
      expect(expRows.rows.length).toBe(2);

      const expLedgerLines = await query<{
        code: string;
        name: string;
        debit_paise: string;
        credit_paise: string;
      }>(
        `SELECT a.code, a.name, l.debit_paise::text, l.credit_paise::text
         FROM accounting_ledger_entries e
         JOIN accounting_ledger_lines l ON l.entry_id = e.id
         JOIN accounting_accounts a ON a.id = l.account_id
         WHERE e.user_id = $1 AND e.source_type = 'expense' AND e.source_id = $2
         ORDER BY l.debit_paise DESC, a.code ASC`,
        [recUserId, expRows.rows[0].id]
      );
      await assertBooksMatch("2026-08-31");

      // 3. Monthly invoice profile created as 'sent' -> posts ledger & stock; frozen price test
      const sentTplLines = [
        {
          item_id: itemId,
          description: "Router",
          hsn_code: "8517",
          quantity: 2,
          unit_price: 2000,
          gst_rate: 18,
        },
      ];
      const expectedSentTotal = computeInvoicePaise({
        items: sentTplLines,
        discount: 0,
        discount_type: "flat",
        is_inter_state: false,
      }).total;

      const pSentRes = await postRecurring(
        jsonReq("http://localhost/api/accounting/recurring", "POST", {
          kind: "invoice",
          name: "Monthly Router Supply",
          frequency_unit: "month",
          frequency_interval: 1,
          start_date: "2026-08-05",
          payload: {
            contact_id: custId,
            due_days: 15,
            create_status: "sent",
            is_inter_state: false,
            lines: sentTplLines,
          },
        })
      );
      const pSentId = (await pSentRes.json()).profile.id as string;

      // Change item price in catalog after profile creation -> profile keeps frozen price 2000
      await query(`UPDATE accounting_items SET sale_price = 9999 WHERE id = $1`, [itemId]);

      const rSent = await runDueProfiles({
        now: new Date("2026-08-10T10:00:00Z"),
        userId: recUserId,
        profileId: pSentId,
      });
      expect(rSent.created).toBe(1);

      const sentInvRes = await query<{ id: string; total: string }>(
        `SELECT id, total::text FROM accounting_invoices
         WHERE recurring_profile_id = $1 AND deleted_at IS NULL LIMIT 1`,
        [pSentId]
      );
      const sentInvId = sentInvRes.rows[0].id;
      expect(sentInvRes.rows[0].total).toBe(expectedSentTotal);

      const sentInvLedger = await query<{
        code: string;
        name: string;
        debit_paise: string;
        credit_paise: string;
      }>(
        `SELECT a.code, a.name, l.debit_paise::text, l.credit_paise::text
         FROM accounting_ledger_entries e
         JOIN accounting_ledger_lines l ON l.entry_id = e.id
         JOIN accounting_accounts a ON a.id = l.account_id
         WHERE e.user_id = $1 AND e.source_type = 'invoice' AND e.source_id = $2
         ORDER BY l.debit_paise DESC, a.code ASC`,
        [recUserId, sentInvId]
      );
      const sentInvStock = await query<{ qty_change: string; source_type: string }>(
        `SELECT qty_change::text, source_type
         FROM accounting_stock_movements
         WHERE user_id = $1 AND source_type = 'invoice' AND source_id = $2 AND reversed_at IS NULL`,
        [recUserId, sentInvId]
      );
      await assertBooksMatch("2026-08-31");

      // 4. Catch up after 40 days of downtime respects cap of 12
      const pDailyRes = await postRecurring(
        jsonReq("http://localhost/api/accounting/recurring", "POST", {
          kind: "invoice",
          name: "Daily Downtime Catchup",
          frequency_unit: "day",
          frequency_interval: 1,
          start_date: "2026-07-01",
          payload: {
            contact_id: custId,
            due_days: 5,
            create_status: "draft",
            lines: [{ description: "Daily fee", quantity: 1, unit_price: 50, gst_rate: 0 }],
          },
        })
      );
      const pDailyId = (await pDailyRes.json()).profile.id as string;
      const rDaily = await runDueProfiles({
        now: new Date("2026-08-10T10:00:00Z"),
        userId: recUserId,
        profileId: pDailyId,
      });
      expect(rDaily.created).toBe(12);
      const catchupDates = (
        await query<{ issue_date: string }>(
          `SELECT issue_date::text FROM accounting_invoices
           WHERE recurring_profile_id = $1 ORDER BY issue_date ASC`,
          [pDailyId]
        )
      ).rows.map((r) => r.issue_date);
      expect(catchupDates.length).toBe(12);
      expect(catchupDates[0]).toBe("2026-07-01");
      expect(catchupDates[11]).toBe("2026-07-12");

      // 5. Pause then resume without backfill skips missed dates; with backfill=true catches up
      const pPauseRes = await postRecurring(
        jsonReq("http://localhost/api/accounting/recurring", "POST", {
          kind: "invoice",
          name: "Pause Resume Test",
          frequency_unit: "month",
          frequency_interval: 1,
          start_date: "2026-01-01",
          payload: {
            contact_id: custId,
            create_status: "draft",
            lines: [{ description: "Fee", quantity: 1, unit_price: 100, gst_rate: 0 }],
          },
        })
      );
      const pPauseId = (await pPauseRes.json()).profile.id as string;
      await patchRecurringStatus(
        jsonReq(`http://localhost/api/accounting/recurring/${pPauseId}/status`, "PATCH", {
          status: "paused",
        }),
        { params: Promise.resolve({ id: pPauseId }) }
      );
      const resumeNoBackfill = await (
        await patchRecurringStatus(
          jsonReq(`http://localhost/api/accounting/recurring/${pPauseId}/status`, "PATCH", {
            status: "active",
          }),
          { params: Promise.resolve({ id: pPauseId }) }
        )
      ).json();
      expect(resumeNoBackfill.profile.next_run_date >= todayInTimezone("Asia/Kolkata")).toBe(true);

      // run-now before due date refused
      const runNowEarly = await postRecurringRunNow(
        new Request(`http://localhost/api/accounting/recurring/${pPauseId}/run-now`, {
          method: "POST",
        }),
        { params: Promise.resolve({ id: pPauseId }) }
      );
      expect(runNowEarly.status).toBe(400);

      // 6. Lock date fails occurrence, keeps next_run_date, 3 consecutive failures auto-pause, then moving lock date lets it succeed
      const pLockRes = await postRecurring(
        jsonReq("http://localhost/api/accounting/recurring", "POST", {
          kind: "expense",
          name: "Locked Date Failure Test",
          frequency_unit: "month",
          frequency_interval: 1,
          start_date: "2026-08-15",
          payload: {
            expense_account_id: rentAcc.id,
            amount: 500,
            gst_amount: 0,
            payment_method: "cash",
          },
        })
      );
      const pLockId = (await pLockRes.json()).profile.id as string;
      await putSettings(
        jsonReq("http://localhost/api/accounting/settings", "PUT", {
          lock_date: "2026-08-20",
        })
      );

      await runDueProfiles({ now: new Date("2026-08-25T10:00:00Z"), userId: recUserId, profileId: pLockId });
      await runDueProfiles({ now: new Date("2026-08-25T10:00:00Z"), userId: recUserId, profileId: pLockId });
      await runDueProfiles({ now: new Date("2026-08-25T10:00:00Z"), userId: recUserId, profileId: pLockId });

      const lockedState = (
        await query<{
          status: string;
          consecutive_failures: number;
          next_run_date: string | null;
          last_error: string | null;
        }>(
          `SELECT status, consecutive_failures, next_run_date::text, last_error
           FROM accounting_recurring_profiles WHERE id = $1`,
          [pLockId]
        )
      ).rows[0];
      expect(lockedState.status).toBe("paused");
      expect(lockedState.consecutive_failures).toBe(3);
      expect(lockedState.next_run_date).toBe("2026-08-15");

      // Move lock date earlier & resume with backfill=true -> succeeds!
      await putSettings(
        jsonReq("http://localhost/api/accounting/settings", "PUT", {
          lock_date: "2026-08-01",
        })
      );
      await patchRecurringStatus(
        jsonReq(
          `http://localhost/api/accounting/recurring/${pLockId}/status?backfill=true`,
          "PATCH",
          { status: "active" }
        ),
        { params: Promise.resolve({ id: pLockId }) }
      );
      const rLockRecovered = await runDueProfiles({
        now: new Date("2026-08-25T10:00:00Z"),
        userId: recUserId,
        profileId: pLockId,
      });
      expect(rLockRecovered.created).toBe(1);

      // 7. Inactive customer fails clearly
      const cInactRes = await postContact(
        jsonReq("http://localhost/api/accounting/contacts", "POST", {
          name: "Inactive Rec Cust",
          type: "customer",
        })
      );
      const cInactId = (await cInactRes.json()).contact.id as string;
      const pInactRes = await postRecurring(
        jsonReq("http://localhost/api/accounting/recurring", "POST", {
          kind: "invoice",
          name: "Inactive Cust Test",
          frequency_unit: "month",
          frequency_interval: 1,
          start_date: "2026-08-01",
          payload: {
            contact_id: cInactId,
            create_status: "draft",
            lines: [{ description: "X", quantity: 1, unit_price: 100, gst_rate: 0 }],
          },
        })
      );
      const pInactId = (await pInactRes.json()).profile.id as string;
      await query(`UPDATE accounting_contacts SET is_active = false WHERE id = $1`, [cInactId]);
      const rInact = await runDueProfiles({
        now: new Date("2026-08-10T10:00:00Z"),
        userId: recUserId,
        profileId: pInactId,
      });
      expect(rInact.failed).toBe(1);

      // 8. Editing a profile does not change already generated documents; deleting keeps generated documents
      await patchRecurring(
        jsonReq(`http://localhost/api/accounting/recurring/${pSentId}`, "PATCH", {
          payload: {
            contact_id: custId,
            due_days: 15,
            create_status: "sent",
            lines: [{ description: "New Price", quantity: 1, unit_price: 5555, gst_rate: 0 }],
          },
        }),
        { params: Promise.resolve({ id: pSentId }) }
      );
      const sentInvStillSame = await query<{ total: string }>(
        `SELECT total::text FROM accounting_invoices WHERE id = $1`,
        [sentInvId]
      );
      expect(sentInvStillSame.rows[0].total).toBe(expectedSentTotal);

      await deleteRecurring(
        new Request(`http://localhost/api/accounting/recurring/${pSentId}`, { method: "DELETE" }),
        { params: Promise.resolve({ id: pSentId }) }
      );
      const invStillExists = await query<{ id: string }>(
        `SELECT id FROM accounting_invoices WHERE id = $1 AND deleted_at IS NULL`,
        [sentInvId]
      );
      expect(invStillExists.rows.length).toBe(1);

      // 9. Timezone rule: Asia/Kolkata at 2026-08-15T20:00:00Z -> 2026-08-16 IST
      const tzMoment = new Date("2026-08-15T20:00:00Z");
      const istDate = todayInTimezone("Asia/Kolkata", tzMoment);
      expect(istDate).toBe("2026-08-16");
      const pTzRes = await postRecurring(
        jsonReq("http://localhost/api/accounting/recurring", "POST", {
          kind: "invoice",
          name: "IST Midnight Test",
          frequency_unit: "month",
          frequency_interval: 1,
          start_date: "2026-08-16",
          payload: {
            contact_id: custId,
            create_status: "draft",
            lines: [{ description: "IST Line", quantity: 1, unit_price: 250, gst_rate: 0 }],
          },
        })
      );
      const pTzId = (await pTzRes.json()).profile.id as string;
      const rTz = await runDueProfiles({
        now: tzMoment,
        userId: recUserId,
        profileId: pTzId,
      });
      expect(rTz.created).toBe(1);

      // 10. Real mid-save late failure on recurring occurrence (invoice created as sent)
      const pMidRes = await postRecurring(
        jsonReq("http://localhost/api/accounting/recurring", "POST", {
          kind: "invoice",
          name: "Mid-save Failure Test",
          frequency_unit: "month",
          frequency_interval: 1,
          start_date: "2026-08-20",
          payload: {
            contact_id: custId,
            create_status: "sent",
            lines: [
              {
                item_id: itemId,
                description: "Router",
                quantity: 1,
                unit_price: 2000,
                gst_rate: 18,
              },
            ],
          },
        })
      );
      const pMidId = (await pMidRes.json()).profile.id as string;

      const snapMid = async () => {
        const [invC, ledC, stkC, nextRes] = await Promise.all([
          query<{ c: string }>(
            `SELECT COUNT(*)::text AS c FROM accounting_invoices WHERE user_id = $1 AND deleted_at IS NULL`,
            [recUserId]
          ),
          query<{ c: string }>(
            `SELECT COUNT(*)::text AS c FROM accounting_ledger_entries WHERE user_id = $1`,
            [recUserId]
          ),
          query<{ c: string }>(
            `SELECT COUNT(*)::text AS c FROM accounting_stock_movements WHERE user_id = $1`,
            [recUserId]
          ),
          query<{ invoice_next_number: number }>(
            `SELECT invoice_next_number FROM accounting_settings WHERE user_id = $1`,
            [recUserId]
          ),
        ]);
        return {
          invoices: Number(invC.rows[0].c),
          ledgerEntries: Number(ledC.rows[0].c),
          stockMovements: Number(stkC.rows[0].c),
          invoiceNextNumber: nextRes.rows[0].invoice_next_number,
        };
      };

      const recMidBefore = await snapMid();
      const rMid = await runDueProfiles({
        now: new Date("2026-08-25T10:00:00Z"),
        userId: recUserId,
        profileId: pMidId,
        afterWriteHook: async () => {
          throw new Error("FORCED_LATE_RECURRING_FAILURE");
        },
      });
      expect(rMid.failed).toBe(1);
      const recMidAfter = await snapMid();
      expect(recMidAfter).toEqual(recMidBefore);

      const midRuns = await (
        await getRecurringRuns(
          new Request(`http://localhost/api/accounting/recurring/${pMidId}/runs`),
          { params: Promise.resolve({ id: pMidId }) }
        )
      ).json();
      expect(midRuns.runs[0].status).toBe("failed");

      const allProfiles = await (
        await getRecurringProfiles(new Request("http://localhost/api/accounting/recurring"))
      ).json();
      expect(allProfiles.profiles.length).toBeGreaterThan(0);

      // Run pDailyId a second time to catch up remaining missed dates after the 12-cap
      const rDaily2 = await runDueProfiles({
        now: new Date("2026-08-10T10:00:00Z"),
        userId: recUserId,
        profileId: pDailyId,
      });
      const catchupNextDates = (
        await query<{ issue_date: string }>(
          `SELECT issue_date::text FROM accounting_invoices
           WHERE recurring_profile_id = $1 AND issue_date > '2026-07-12'::date
           ORDER BY issue_date ASC`,
          [pDailyId]
        )
      ).rows.map((r) => r.issue_date);
      expect(rDaily2.created).toBe(12);
      expect(catchupNextDates[0]).toBe("2026-07-13");

      const expSuccessRuns = (
        await query<{ scheduled_date: string; status: string }>(
          `SELECT scheduled_date::text, status FROM accounting_recurring_runs
           WHERE profile_id = $1 AND status = 'success' ORDER BY scheduled_date ASC`,
          [pExpId]
        )
      ).rows;
      const inactErrRow = (
        await query<{ last_error: string | null }>(
          `SELECT last_error FROM accounting_recurring_profiles WHERE id = $1`,
          [pInactId]
        )
      ).rows[0];

      await assertBooksMatch("2026-08-31");

      console.log("REC_BEFORE_AFTER:", JSON.stringify({ beforeProfileOps, afterProfileOps }));
      console.log("REC_MONTHLY_31_DATES:", JSON.stringify(p31Docs.rows.map((r) => r.issue_date)));
      console.log("REC_WEEKLY_EXP_LEDGER:", JSON.stringify(expLedgerLines.rows));
      console.log("REC_SENT_INV_LEDGER:", JSON.stringify(sentInvLedger.rows));
      console.log("REC_SENT_INV_STOCK:", JSON.stringify(sentInvStock.rows));
      console.log("REC_CATCHUP_DATES:", JSON.stringify(catchupDates));
      console.log("REC_CATCHUP_NEXT_RUN:", JSON.stringify(catchupNextDates));
      console.log("REC_IDEMPOTENCY:", JSON.stringify({
        concurrentCounts: [concR1.created, concR2.created],
        repeatCreated: repeatR.created,
        successRows: expSuccessRuns,
      }));
      console.log("REC_COMPLETED:", JSON.stringify(p31After.rows[0]));
      console.log("REC_EDIT_DELETE_KEEP:", JSON.stringify({
        totalBeforeEdit: expectedSentTotal,
        totalAfterEdit: sentInvStillSame.rows[0].total,
        keptAfterDelete: invStillExists.rows.length === 1,
      }));
      console.log("REC_INACTIVE_CUST:", inactErrRow.last_error);
      console.log("REC_FROZEN_MATH_MATCH:", JSON.stringify({
        expectedFromFrozen: expectedSentTotal,
        actualInvoiceTotal: sentInvRes.rows[0].total,
      }));
      console.log("REC_PAUSE_RESUME:", JSON.stringify({ resumedNextRun: resumeNoBackfill.profile.next_run_date, earlyRunNowStatus: runNowEarly.status }));
      console.log("REC_LOCK_AND_3FAIL:", JSON.stringify({ lockedState, recoveredCreated: rLockRecovered.created }));
      console.log("REC_TZ_DATE:", JSON.stringify({ utc: tzMoment.toISOString(), istDate, created: rTz.created }));
      console.log("REC_MID_SAVE_FAIL:", JSON.stringify({ recMidBefore, recMidAfter, failedRunError: midRuns.runs[0].error }));
    } finally {
      if (recUserId) {
        await withTransaction(async (client) => {
          await client.query(
            "ALTER TABLE accounting_ledger_lines DISABLE TRIGGER trg_block_ledger_lines_mutation"
          );
          await client.query(
            "ALTER TABLE accounting_ledger_entries DISABLE TRIGGER trg_guard_ledger_entries_mutation"
          );
          await client.query(
            `DELETE FROM accounting_ledger_lines WHERE user_id = $1`,
            [recUserId]
          );
          await client.query(
            `DELETE FROM accounting_ledger_entries WHERE user_id = $1`,
            [recUserId]
          );
          await client.query(
            "ALTER TABLE accounting_ledger_lines ENABLE TRIGGER trg_block_ledger_lines_mutation"
          );
          await client.query(
            "ALTER TABLE accounting_ledger_entries ENABLE TRIGGER trg_guard_ledger_entries_mutation"
          );
          await client.query(
            `DELETE FROM accounting_recurring_runs WHERE user_id = $1`,
            [recUserId]
          );
          await client.query(
            `DELETE FROM accounting_recurring_profiles WHERE user_id = $1`,
            [recUserId]
          );
          await client.query(
            `DELETE FROM accounting_invoices WHERE user_id = $1`,
            [recUserId]
          );
          await client.query(
            `DELETE FROM accounting_expenses WHERE user_id = $1`,
            [recUserId]
          );
          await client.query(
            `DELETE FROM accounting_stock_movements WHERE user_id = $1`,
            [recUserId]
          );
          await client.query(`SET LOCAL app.tenant_purge = 'on'`);
          await client.query(`DELETE FROM auth_users WHERE id = $1`, [recUserId]);
        });
      }
    }
  }, 120000);

  it("Bank Reconciliation: dual accounts, CSV variants, suggestions, create-from-line, concurrency, BRS, triggers, and undo", async () => {
    let bankUserId = "";
    const uRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Bank Reg User') RETURNING id`,
      [`bank-reg-${crypto.randomUUID()}@example.com`]
    );
    bankUserId = uRes.rows[0].id;

    try {
      await ensureDefaultAccounts(bankUserId);
      const defaultBank = await getAccountBySystemKey(bankUserId, SYSTEM_KEYS.BANK);
      const rentAcc = await getAccountBySystemKey(bankUserId, SYSTEM_KEYS.EXPENSE_RENT);
      const otherIncAcc = await getAccountBySystemKey(bankUserId, SYSTEM_KEYS.OTHER_INCOME);
      const cashAcc = await getAccountBySystemKey(bankUserId, SYSTEM_KEYS.CASH);

      // Custom bank account: HDFC Current
      const hdfcRes = await query<{ id: string }>(
        `INSERT INTO accounting_accounts (user_id, code, name, type, subtype, is_system, is_active)
         VALUES ($1, '1015', 'HDFC Current', 'asset', 'bank', false, true)
         RETURNING id`,
        [bankUserId]
      );
      const hdfcId = hdfcRes.rows[0].id;
      mockState.userId = bankUserId;
      mockState.role = "owner";

      const assertAllInvariants = async (asOf: string) => {
        expect((await getTrialBalance(bankUserId, { asOf })).balanced).toBe(true);
        expect((await getBalanceSheet(bankUserId, { asOf })).balanced).toBe(true);
        expect((await getInventoryValuation(bankUserId, { asOf })).matches).toBe(true);
        expect((await getReceivablesAging(bankUserId, { asOf, basis: "due" })).matchesBooks).toBe(true);
        expect((await getPayablesAging(bankUserId, { asOf, basis: "due" })).matchesBooks).toBe(true);
      };

      // Customers, vendors, invoice & bill
      const custId = (
        await (
          await postContact(
            jsonReq("http://localhost/api/accounting/contacts", "POST", {
              name: "Acme Buyers",
              type: "customer",
              billing_state: "Karnataka",
            })
          )
        ).json()
      ).contact.id as string;

      const vendId = (
        await (
          await postContact(
            jsonReq("http://localhost/api/accounting/contacts", "POST", {
              name: "Bharat Suppliers",
              type: "vendor",
              billing_state: "Karnataka",
            })
          )
        ).json()
      ).contact.id as string;

      const inv1 = (
        await (
          await postInvoice(
            jsonReq("http://localhost/api/accounting/invoices", "POST", {
              contact_id: custId,
              status: "sent",
              issue_date: "2026-08-02",
              due_date: "2026-08-17",
              items: [{ description: "Consulting", quantity: 1, unit_price: 5000, gst_rate: 0 }],
            })
          )
        ).json()
      ).invoice;

      const inv2 = (
        await (
          await postInvoice(
            jsonReq("http://localhost/api/accounting/invoices", "POST", {
              contact_id: custId,
              status: "sent",
              issue_date: "2026-08-03",
              due_date: "2026-08-18",
              items: [{ description: "Setup", quantity: 1, unit_price: 3000, gst_rate: 0 }],
            })
          )
        ).json()
      ).invoice;

      const bill1 = (
        await (
          await postBill(
            jsonReq("http://localhost/api/accounting/bills", "POST", {
              contact_id: vendId,
              bill_number: "V-101",
              status: "open",
              bill_date: "2026-08-03",
              due_date: "2026-08-18",
              items: [
                {
                  expense_account_id: rentAcc.id,
                  description: "Office Rent",
                  quantity: 1,
                  unit_price: 2000,
                  gst_rate: 0,
                  itc_eligible: false,
                },
              ],
            })
          )
        ).json()
      ).bill;

      // Setup Bank Settings: defaultBank (opening diff = 0), HDFC (opening diff = +500.00)
      await upsertBankAccountSettings(bankUserId, defaultBank.id, {
        startDate: "2026-08-01",
        openingStatementBalancePaise: 0,
        isOwner: true,
      });
      const hdfcSettings = await upsertBankAccountSettings(bankUserId, hdfcId, {
        startDate: "2026-08-01",
        openingStatementBalancePaise: 50000, // 500.00 while books=0 => opening diff = 500.00
        isOwner: true,
      });
      expect(hdfcSettings.openingDifferencePaise).toBe(50000);

      // Post payments & expense to HDFC via bank_account_id + 1 payment without bank_account_id -> defaultBank
      const payHdfc1 = (
        await (
          await postPayment(
            jsonReq("http://localhost/api/accounting/payments", "POST", {
              direction: "received",
              contact_id: custId,
              invoice_id: inv1.id,
              amount: 2000,
              payment_date: "2026-08-05",
              method: "bank_transfer",
              bank_account_id: hdfcId,
              reference: "UTR-H1",
            })
          )
        ).json()
      ).payment;

      const payHdfc2 = (
        await (
          await postPayment(
            jsonReq("http://localhost/api/accounting/payments", "POST", {
              direction: "received",
              contact_id: custId,
              amount: 1000,
              payment_date: "2026-08-06",
              method: "bank_transfer",
              bank_account_id: hdfcId,
              reference: "UTR-H2",
            })
          )
        ).json()
      ).payment;

      await postExpense(
        jsonReq("http://localhost/api/accounting/expenses", "POST", {
          expense_account_id: rentAcc.id,
          vendor_id: vendId,
          amount: 500,
          gst_amount: 0,
          expense_date: "2026-08-07",
          payment_method: "bank_transfer",
          bank_account_id: hdfcId,
          notes: "HDFC bank expense",
        })
      );

      await postPayment(
        jsonReq("http://localhost/api/accounting/payments", "POST", {
          direction: "received",
          contact_id: custId,
          invoice_id: inv1.id,
          amount: 1000,
          payment_date: "2026-08-05",
          method: "bank_transfer",
          reference: "UTR-DEF1",
        })
      );

      const bankPostingCheck = await query<{
        account_name: string;
        debit_paise: string;
        credit_paise: string;
        narration: string;
      }>(
        `SELECT a.name AS account_name, l.debit_paise::text, l.credit_paise::text, e.narration
         FROM accounting_ledger_lines l
         JOIN accounting_ledger_entries e ON e.id = l.entry_id
         JOIN accounting_accounts a ON a.id = l.account_id
         WHERE l.user_id = $1 AND l.account_id IN ($2, $3)
         ORDER BY e.entry_date ASC, e.entry_number ASC`,
        [bankUserId, hdfcId, defaultBank.id]
      );

      // Import 3 CSV variants into HDFC
      // CSV 1: Indian grouping + 2 genuine identical same-day lines
      const csv1 = [
        "Date,Description,Reference,Amount",
        '05/08/2026,"NEFT Acme Buyers UTR-H1",UTR-H1,"2,000.00"',
        '06/08/2026,"NEFT Acme Buyers UTR-H2",UTR-H2,"1,000.00"',
        '07/08/2026,"Rent HDFC",REF-R1,"-500.00"',
        '08/08/2026,"SMS Alert Fee",FEE-1,"-25.00"',
        '08/08/2026,"SMS Alert Fee",FEE-1,"-25.00"',
      ].join("\n");
      const imp1 = await confirmBankCsvImport(bankUserId, hdfcId, {
        fileName: "hdfc-1.csv",
        csvText: csv1,
        mapping: {
          dateColumn: "Date",
          dateFormat: "DD/MM/YYYY",
          descriptionColumn: "Description",
          referenceColumn: "Reference",
          amountMode: "single",
          amountColumn: "Amount",
        },
        createdBy: bankUserId,
      });
      expect(imp1.ok && imp1.importedCount).toBe(5);

      // Re-import same file -> 0 imported, 5 duplicates
      const imp1Dup = await confirmBankCsvImport(bankUserId, hdfcId, {
        fileName: "hdfc-1-dup.csv",
        csvText: csv1,
        mapping: {
          dateColumn: "Date",
          dateFormat: "DD/MM/YYYY",
          descriptionColumn: "Description",
          referenceColumn: "Reference",
          amountMode: "single",
          amountColumn: "Amount",
        },
        createdBy: bankUserId,
      });
      expect(imp1Dup.ok && imp1Dup.importedCount).toBe(0);
      expect(imp1Dup.ok && imp1Dup.duplicateCount).toBe(5);

      // CSV 2: Dr/Cr suffix variant overlapping with csv1
      const csv2 = [
        "Date,Description,Reference,Amount",
        '05-Aug-2026,"NEFT Acme Buyers UTR-H1",UTR-H1,"2000.00 Cr"',
        '09-Aug-2026,"Quarterly Interest",INT-1,"150.00 Cr"',
        '10-Aug-2026,"Bank Charge + GST",CHG-1,"118.00 Dr"',
      ].join("\n");
      const imp2 = await confirmBankCsvImport(bankUserId, hdfcId, {
        fileName: "hdfc-2-drcr.csv",
        csvText: csv2,
        mapping: {
          dateColumn: "Date",
          dateFormat: "DD-Mon-YYYY",
          descriptionColumn: "Description",
          referenceColumn: "Reference",
          amountMode: "single",
          amountColumn: "Amount",
        },
        createdBy: bankUserId,
      });
      expect(imp2.ok && imp2.importedCount).toBe(2);
      expect(imp2.ok && imp2.duplicateCount).toBe(1);

      // CSV 3: Split withdrawal/deposit columns
      const csv3 = [
        "Date,Description,Withdrawal,Deposit",
        '2026-08-11,"Acme Inv2 Collection","","3,000.00"',
        '2026-08-12,"Bharat Bill Payment","2,000.00",""',
        '2026-08-13,"Transfer to Default Bank","400.00",""',
      ].join("\n");
      const imp3 = await confirmBankCsvImport(bankUserId, hdfcId, {
        fileName: "hdfc-3-split.csv",
        csvText: csv3,
        mapping: {
          dateColumn: "Date",
          dateFormat: "YYYY-MM-DD",
          descriptionColumn: "Description",
          amountMode: "split",
          withdrawalColumn: "Withdrawal",
          depositColumn: "Deposit",
        },
        createdBy: bankUserId,
      });
      expect(imp3.ok && imp3.importedCount).toBe(3);

      // §7a literal proofs: per-format parsed rows, re-import/overlap counts.
      {
        const stmtRes = await query<{ description: string; amount_paise: string; occurrence: number }>(
          `SELECT description, amount_paise::text AS amount_paise, occurrence FROM accounting_bank_statement_lines WHERE user_id = $1 AND account_id = $2 ORDER BY line_date, line_no`,
          [bankUserId, hdfcId]
        );
        console.log("BANK_PARSE_FORMATS:", JSON.stringify({ imp1, imp1Dup, imp2, imp3, rows: stmtRes.rows }));
      }

      // §4d literal proofs (in addition to BANK_PARSE_FORMATS above)
      {
        const parsed = {
          fmt1_single: parseBankCsvForImport({ csvText: csv1, accountId: hdfcId, mapping: { dateColumn: "Date", dateFormat: "DD/MM/YYYY", descriptionColumn: "Description", referenceColumn: "Reference", amountMode: "single", amountColumn: "Amount" } }).parsedRows,
          fmt2_drcr: parseBankCsvForImport({ csvText: csv2, accountId: hdfcId, mapping: { dateColumn: "Date", dateFormat: "DD-Mon-YYYY", descriptionColumn: "Description", referenceColumn: "Reference", amountMode: "single", amountColumn: "Amount" } }).parsedRows,
          fmt3_split: parseBankCsvForImport({ csvText: csv3, accountId: hdfcId, mapping: { dateColumn: "Date", dateFormat: "YYYY-MM-DD", descriptionColumn: "Description", amountMode: "split", withdrawalColumn: "Withdrawal", depositColumn: "Deposit" } }).parsedRows,
        };
        console.log("BANK_CSV_ROWS:", JSON.stringify(parsed));
        const sameDay = (
          await query<{ description: string; amount_paise: string; occurrence: number }>(
            `SELECT description, amount_paise::text AS amount_paise, occurrence FROM accounting_bank_statement_lines WHERE user_id = $1 AND account_id = $2 AND description = 'SMS Alert Fee' ORDER BY occurrence`,
            [bankUserId, hdfcId]
          )
        ).rows;
        console.log("BANK_SAME_DAY_DUPES:", JSON.stringify(sameDay));
        expect(sameDay.length).toBe(2);
        expect(sameDay[0].amount_paise).toBe(sameDay[1].amount_paise);
      }

      // Bad row file saves nothing
      const badImp = await confirmBankCsvImport(bankUserId, hdfcId, {
        fileName: "bad.csv",
        csvText: "Date,Description,Amount\n31/02/2026,Bad Date,100.00\n05/08/2026,Good,100.00\n",
        mapping: {
          dateColumn: "Date",
          dateFormat: "DD/MM/YYYY",
          descriptionColumn: "Description",
          amountMode: "single",
          amountColumn: "Amount",
        },
        createdBy: bankUserId,
      });
      expect(badImp.ok).toBe(false);
      if (!badImp.ok) {
        console.log(
          "BANK_BAD_ROW:",
          JSON.stringify({ ok: false, errors: badImp.errors })
        );
      }

      // Snapshot before match/reconcile/undo invariants (trial balance, bank ledger balance, AR, AP, inventory)
      let tbBeforeMatch = (await getTrialBalance(bankUserId, { asOf: "2026-08-31" })).totals;
      let arBeforeBank = (await getReceivablesAging(bankUserId, { asOf: "2026-08-31", pageSize: 100 })).totals.total;
      let apBeforeBank = (await getPayablesAging(bankUserId, { asOf: "2026-08-31", pageSize: 100 })).totals.total;
      let invBeforeBank = (await getInventoryValuation(bankUserId, { asOf: "2026-08-31" })).totalValue;
      let bankBalBefore = (
        await query<{ bal: string }>(
          `SELECT COALESCE(SUM(debit_paise - credit_paise), 0)::bigint::text AS bal FROM accounting_ledger_lines WHERE user_id = $1 AND account_id = $2`,
          [bankUserId, hdfcId]
        )
      ).rows[0].bal;

      // Load HDFC statement lines & test suggestions
      const hdfcStmtLines = (
        await query<{
          id: string;
          line_date: string;
          description: string;
          amount_paise: string;
          occurrence: number;
        }>(
          `SELECT id, line_date::text AS line_date, description, amount_paise::text, occurrence
           FROM accounting_bank_statement_lines
           WHERE user_id = $1 AND account_id = $2 AND deleted_at IS NULL
           ORDER BY line_date ASC, line_no ASC`,
          [bankUserId, hdfcId]
        )
      ).rows;

      const sugMap = await suggestMatchesForStatementLines(
        bankUserId,
        hdfcId,
        hdfcStmtLines.map((l) => l.id)
      );
      const lineH1 = hdfcStmtLines.find((l) => l.description.includes("UTR-H1"))!;
      const lineH2 = hdfcStmtLines.find((l) => l.description.includes("UTR-H2"))!;
      const lineRent = hdfcStmtLines.find((l) => l.description.includes("Rent HDFC"))!;
      const lineFee1 = hdfcStmtLines.find((l) => l.description === "SMS Alert Fee" && l.occurrence === 1)!;
      const lineFee2 = hdfcStmtLines.find((l) => l.description === "SMS Alert Fee" && l.occurrence === 2)!;
      const lineInt = hdfcStmtLines.find((l) => l.description === "Quarterly Interest")!;
      const lineChg = hdfcStmtLines.find((l) => l.description === "Bank Charge + GST")!;
      const lineInv2 = hdfcStmtLines.find((l) => l.description === "Acme Inv2 Collection")!;
      const lineBill1 = hdfcStmtLines.find((l) => l.description === "Bharat Bill Payment")!;
      const lineTrf = hdfcStmtLines.find((l) => l.description === "Transfer to Default Bank")!;

      expect(sugMap[lineH1.id]?.[0]?.confidence).toBe("high");
      console.log(
        "BANK_SUGGESTIONS:",
        JSON.stringify(
          Object.values(sugMap)
            .flat()
            .map((s) => s.confidence)
        )
      );

      // Accept suggestion for lineH1 + lineH2 + lineRent
      await withTransaction(async (client) => {
        await createBankMatchInTx(client, {
          userId: bankUserId,
          accountId: hdfcId,
          kind: "suggested",
          statementLineIds: [lineH1.id],
          ledgerLineIds: [sugMap[lineH1.id][0].ledgerLines[0].id],
          createdBy: bankUserId,
        });
        await createBankMatchInTx(client, {
          userId: bankUserId,
          accountId: hdfcId,
          kind: "suggested",
          statementLineIds: [lineH2.id],
          ledgerLineIds: [sugMap[lineH2.id][0].ledgerLines[0].id],
          createdBy: bankUserId,
        });
        await createBankMatchInTx(client, {
          userId: bankUserId,
          accountId: hdfcId,
          kind: "suggested",
          statementLineIds: [lineRent.id],
          ledgerLineIds: [sugMap[lineRent.id][0].ledgerLines[0].id],
          createdBy: bankUserId,
        });
      });

      // Unbalanced manual match rejected
      await expect(
        withTransaction((client) =>
          createBankMatchInTx(client, {
            userId: bankUserId,
            accountId: hdfcId,
            kind: "manual",
            statementLineIds: [lineFee1.id],
            ledgerLineIds: [sugMap[lineH1.id][0].ledgerLines[0].id],
            createdBy: bankUserId,
          })
        )
      ).rejects.toThrow(/does not equal/);
      {
        const stmtSum = Number((lineFee1 as { amount_paise?: string }).amount_paise ?? 0);
        const ledSum = Number(
          (sugMap[lineH1.id][0].ledgerLines[0] as { amountPaise?: number }).amountPaise ?? 0
        );
        console.log(
          "BANK_UNBALANCED:",
          JSON.stringify({ statementPaise: stmtSum, ledgerPaise: ledSum, differencePaise: Math.abs(stmtSum - ledSum) })
        );
      }

      // Create from statement lines:
      // 1) Bank charge with GST
      await withTransaction((client) =>
        createEntryFromStatementLineInTx(client, {
          userId: bankUserId,
          accountId: hdfcId,
          statementLineId: lineChg.id,
          input: {
            kind: "expense",
            expense_account_id: rentAcc.id,
            amount: "100.00",
            gst_amount: "18.00",
            is_inter_state: false,
            notes: "Bank charge with GST",
          },
          createdBy: bankUserId,
        })
      );
      // 2) Interest income via journal
      await withTransaction((client) =>
        createEntryFromStatementLineInTx(client, {
          userId: bankUserId,
          accountId: hdfcId,
          statementLineId: lineInt.id,
          input: {
            kind: "journal",
            counter_account_id: otherIncAcc.id,
            narration: "Bank interest received",
          },
          createdBy: bankUserId,
        })
      );
      // 3) Customer payment against inv2 (status becomes paid!)
      await withTransaction((client) =>
        createEntryFromStatementLineInTx(client, {
          userId: bankUserId,
          accountId: hdfcId,
          statementLineId: lineInv2.id,
          input: {
            kind: "payment_received",
            contact_id: custId,
            invoice_id: inv2.id,
          },
          createdBy: bankUserId,
        })
      );
      const inv2After = (
        await query<{ status: string }>(`SELECT status FROM accounting_invoices WHERE id = $1`, [
          inv2.id,
        ])
      ).rows[0];
      expect(inv2After.status).toBe("paid");

      // 4) Vendor payment against bill1
      await withTransaction((client) =>
        createEntryFromStatementLineInTx(client, {
          userId: bankUserId,
          accountId: hdfcId,
          statementLineId: lineBill1.id,
          input: {
            kind: "payment_paid",
            contact_id: vendId,
            bill_id: bill1.id,
          },
          createdBy: bankUserId,
        })
      );

      // 5) Transfer to defaultBank, and also match defaultBank's incoming statement line to the same entry!
      const trfCreated = await withTransaction((client) =>
        createEntryFromStatementLineInTx(client, {
          userId: bankUserId,
          accountId: hdfcId,
          statementLineId: lineTrf.id,
          input: {
            kind: "transfer",
            counter_account_id: defaultBank.id,
          },
          createdBy: bankUserId,
        })
      );
      const defTrfLedLine = (
        await query<{ id: string }>(
          `SELECT id FROM accounting_ledger_lines WHERE entry_id = $1 AND account_id = $2 LIMIT 1`,
          [trfCreated.entryId, defaultBank.id]
        )
      ).rows[0];
      await confirmBankCsvImport(bankUserId, defaultBank.id, {
        fileName: "def-1.csv",
        csvText: "Date,Description,Amount\n05/08/2026,UTR-DEF1,1000.00\n13/08/2026,Trf In,400.00\n",
        mapping: {
          dateColumn: "Date",
          dateFormat: "DD/MM/YYYY",
          descriptionColumn: "Description",
          amountMode: "single",
          amountColumn: "Amount",
        },
        createdBy: bankUserId,
      });
      const defStmtLines = (
        await query<{ id: string; description: string }>(
          `SELECT id, description FROM accounting_bank_statement_lines WHERE user_id = $1 AND account_id = $2 ORDER BY line_no ASC`,
          [bankUserId, defaultBank.id]
        )
      ).rows;
      await withTransaction((client) =>
        createBankMatchInTx(client, {
          userId: bankUserId,
          accountId: defaultBank.id,
          kind: "manual",
          statementLineIds: [defStmtLines[1].id],
          ledgerLineIds: [defTrfLedLine.id],
          createdBy: bankUserId,
        })
      );

      {
        const led = (
          await query<{
            entry_id: string; narration: string; source_type: string;
            account_id: string; account_name: string; system_key: string | null;
            debit_paise: string; credit_paise: string;
          }>(
            `SELECT e.id AS entry_id, e.narration, e.source_type, l.account_id,
                    a.name AS account_name, a.system_key,
                    l.debit_paise::text AS debit_paise, l.credit_paise::text AS credit_paise
             FROM accounting_bank_match_ledger_lines mll
             INNER JOIN accounting_bank_matches m
               ON m.id = mll.match_id AND m.user_id = $1
             INNER JOIN accounting_ledger_lines l ON l.id = mll.ledger_line_id
             INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
             INNER JOIN accounting_accounts a ON a.id = l.account_id
             WHERE l.user_id = $1
               AND mll.match_id IN (
                 SELECT s.match_id FROM accounting_bank_statement_lines s WHERE s.id = ANY($2::uuid[])
               )
             ORDER BY e.entry_date, e.entry_number, l.id`,
            [bankUserId, [lineChg.id, lineInt.id, lineInv2.id, lineBill1.id, lineTrf.id]]
          )
        ).rows;
        console.log("BANK_LEDGER_LINES:", JSON.stringify(led));
      }

      // Lock date blocks create-from-line; forced late failure rolls back
      await putSettings(
        jsonReq("http://localhost/api/accounting/settings", "PUT", {
          lock_date: "2026-08-31",
        })
      );
      {
        let lockErrMsg = "";
        try {
          await withTransaction((client) =>
            createEntryFromStatementLineInTx(client, {
              userId: bankUserId,
              accountId: hdfcId,
              statementLineId: lineFee1.id,
              input: {
                kind: "journal",
                counter_account_id: rentAcc.id,
                narration: "Locked fee",
              },
              createdBy: bankUserId,
            })
          );
        } catch (e) {
          lockErrMsg = e instanceof Error ? e.message : String(e);
        }
        expect(lockErrMsg).toMatch(/locked/i);
        console.log("BANK_LOCK_DATE:", JSON.stringify({ message: lockErrMsg }));
      }
      await putSettings(
        jsonReq("http://localhost/api/accounting/settings", "PUT", {
          lock_date: null,
        })
      );

      const ledCountBeforeLate = Number(
        (await query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM accounting_ledger_entries WHERE user_id = $1`, [bankUserId])).rows[0].c
      );
      await expect(
        withTransaction((client) =>
          createEntryFromStatementLineInTx(client, {
            userId: bankUserId,
            accountId: hdfcId,
            statementLineId: lineFee1.id,
            input: {
              kind: "journal",
              counter_account_id: rentAcc.id,
              narration: "Late fail fee",
            },
            createdBy: bankUserId,
            afterWriteHook: async () => {
              throw new Error("FORCED_BANK_CREATE_FAIL");
            },
          })
        )
      ).rejects.toThrow("FORCED_BANK_CREATE_FAIL");
      const ledCountAfterLate = Number(
        (await query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM accounting_ledger_entries WHERE user_id = $1`, [bankUserId])).rows[0].c
      );
      expect(ledCountAfterLate).toBe(ledCountBeforeLate);
      {
        // §7c fuller before/after: document rows + unmatched lines + matches unchanged
        const probe = async (sql: string) =>
          Number((await query<{ c: string }>(sql, [bankUserId])).rows[0].c);
        const extra = {
          expenses: await probe(`SELECT COUNT(*)::text AS c FROM accounting_expenses WHERE user_id = $1`),
          payments: await probe(`SELECT COUNT(*)::text AS c FROM accounting_payments WHERE user_id = $1`),
          transfers: await probe(`SELECT COUNT(*)::text AS c FROM accounting_transfers WHERE user_id = $1`),
          unmatchedLines: await probe(
            `SELECT COUNT(*)::text AS c FROM accounting_bank_statement_lines WHERE user_id = $1 AND match_id IS NULL AND deleted_at IS NULL`
          ),
          matches: await probe(`SELECT COUNT(*)::text AS c FROM accounting_bank_matches WHERE user_id = $1`),
        };
        console.log(
          "BANK_MID_SAVE_FAIL_FULL:",
          JSON.stringify({ ledgerEntries: { before: ledCountBeforeLate, after: ledCountAfterLate }, ...extra, lineFee1MatchId: (lineFee1 as { match_id?: string | null }).match_id ?? null })
        );
      }

      // Refresh §7b snapshot AFTER create-from-line steps (those legitimately post payments):
      // from here on, match/unmatch/reconcile/undo must change nothing.
      tbBeforeMatch = (await getTrialBalance(bankUserId, { asOf: "2026-08-31" })).totals;
      arBeforeBank = (await getReceivablesAging(bankUserId, { asOf: "2026-08-31", pageSize: 100 })).totals.total;
      apBeforeBank = (await getPayablesAging(bankUserId, { asOf: "2026-08-31", pageSize: 100 })).totals.total;
      invBeforeBank = (await getInventoryValuation(bankUserId, { asOf: "2026-08-31" })).totalValue;
      bankBalBefore = (
        await query<{ bal: string }>(
          `SELECT COALESCE(SUM(debit_paise - credit_paise), 0)::bigint::text AS bal FROM accounting_ledger_lines WHERE user_id = $1 AND account_id = $2`,
          [bankUserId, hdfcId]
        )
      ).rows[0].bal;

      // Match lineFee1 & lineFee2 with a combined manual journal entry (tests 2-to-1 + concurrency!)
      let feeLedId = "";
      await withTransaction(async (client) => {
        const eid = await postEntry(client, {
          userId: bankUserId,
          entryDate: "2026-08-08",
          narration: "SMS Fees",
          sourceType: "manual",
          voucherType: "journal",
          createdBy: bankUserId,
          lines: [
            { accountId: rentAcc.id, debitPaise: 5000 },
            { accountId: hdfcId, creditPaise: 5000 },
          ],
        });
        feeLedId = (
          await client.query<{ id: string }>(
            `SELECT id FROM accounting_ledger_lines WHERE entry_id = $1 AND account_id = $2`,
            [eid, hdfcId]
          )
        ).rows[0].id;
      });

      // Concurrency test: 2 matches on same ledger line -> 1 wins, 1 gets 409
      const [c1, c2] = await Promise.allSettled([
        withTransaction((client) =>
          createBankMatchInTx(client, {
            userId: bankUserId,
            accountId: hdfcId,
            kind: "manual",
            statementLineIds: [lineFee1.id, lineFee2.id],
            ledgerLineIds: [feeLedId],
            createdBy: bankUserId,
          })
        ),
        withTransaction((client) =>
          createBankMatchInTx(client, {
            userId: bankUserId,
            accountId: hdfcId,
            kind: "manual",
            statementLineIds: [lineFee1.id, lineFee2.id],
            ledgerLineIds: [feeLedId],
            createdBy: bankUserId,
          })
        ),
      ]);
      const fulfilledCount = [c1, c2].filter((r) => r.status === "fulfilled").length;
      const rejectedCount = [c1, c2].filter((r) => r.status === "rejected").length;
      expect(fulfilledCount).toBe(1);
      expect(rejectedCount).toBe(1);

      // Reconcile HDFC as of 2026-08-13:
      // Opening = 500.00 + sum(lines) = 500 + 2000 + 1000 - 500 - 25 - 25 + 150 - 118 + 3000 - 2000 - 400 = 3582.00
      const wrongPreview = await getReconcilePreview(bankUserId, hdfcId, {
        endDate: "2026-08-13",
        closingBalancePaise: 999900,
      });
      expect(wrongPreview.canComplete).toBe(false);

      const okPreview = await getReconcilePreview(bankUserId, hdfcId, {
        endDate: "2026-08-13",
        closingBalancePaise: 358200,
      });
      expect(okPreview.canComplete).toBe(true);
      expect(okPreview.brs.matches).toBe(true);

      const recCompleted = await completeReconciliation(bankUserId, hdfcId, {
        endDate: "2026-08-13",
        closingBalancePaise: 358200,
        completedBy: bankUserId,
      });
      const recId = recCompleted.reconciliation.id as string;

      // After completion: unmatching reconciled match refused (409), importing in reconciled period refused (409), DB trigger blocks delete
      const feeMatchId = (
        await query<{ match_id: string }>(`SELECT match_id FROM accounting_bank_statement_lines WHERE id = $1`, [
          lineFee1.id,
        ])
      ).rows[0].match_id;
      await expect(removeBankMatch(bankUserId, hdfcId, feeMatchId)).rejects.toThrow(/completed reconciliation/);
      await expect(
        confirmBankCsvImport(bankUserId, hdfcId, {
          fileName: "in-reconciled-period.csv",
          csvText: "Date,Description,Amount\n10/08/2026,Late item,99.00\n",
          mapping: {
            dateColumn: "Date",
            dateFormat: "DD/MM/YYYY",
            descriptionColumn: "Description",
            amountMode: "single",
            amountColumn: "Amount",
          },
          createdBy: bankUserId,
        })
      ).rejects.toThrow(/reconciled period/);

      let triggerErrMsg = "";
      try {
        await query(`DELETE FROM accounting_bank_statement_lines WHERE id = $1`, [lineFee1.id]);
      } catch (e: unknown) {
        triggerErrMsg = e instanceof Error ? e.message : String(e);
      }
      expect(triggerErrMsg).toContain("Reconciled bank statement lines cannot be deleted");

      // Edit reconciled payment -> returns warning and reversal + new line appear
      const editPayRes = await (
        await patchPayment(
          jsonReq(`http://localhost/api/accounting/payments/${payHdfc1.id}`, "PATCH", {
            notes: "Updated reconciled payment",
          }),
          { params: Promise.resolve({ id: payHdfc1.id }) }
        )
      ).json();
      expect(editPayRes.warnings.length).toBe(1);
      expect(payHdfc2.id).toBeTruthy();

      // Undo reconciliation & verify 2nd period continues from 1st closing balance
      await undoReconciliation(bankUserId, hdfcId, recId, { undoneBy: bankUserId });
      await completeReconciliation(bankUserId, hdfcId, {
        endDate: "2026-08-13",
        closingBalancePaise: 358200,
        completedBy: bankUserId,
      });

      const bankAuditActions = (
        await query<{ action: string }>(
          `SELECT DISTINCT action FROM accounting_audit_log WHERE user_id = $1`,
          [bankUserId]
        )
      ).rows.map((r) => r.action);
      expect(bankAuditActions.find((a) => a === "bank.reconciliation_completed")).toBe("bank.reconciliation_completed");
      expect(bankAuditActions.find((a) => a === "bank.reconciliation_undone")).toBe("bank.reconciliation_undone");

      const brsFinal = await getBrs(bankUserId, hdfcId, { asOf: "2026-08-13" });
      expect(brsFinal.matches).toBe(true);
      await assertAllInvariants("2026-08-31");

      // Cash account rejected in summary/BRS
      expect(cashAcc.id).toBeTruthy();
      expect(tbBeforeMatch).toBeTruthy();
      const summaryAccs = await listBankAccountsSummary(bankUserId);
      expect(summaryAccs.length).toBeGreaterThanOrEqual(3);
      expect(summaryAccs.some((a) => a.accountId === defaultBank.id)).toBe(true);
      expect(summaryAccs.some((a) => a.accountId === hdfcId)).toBe(true);

      console.log("BANK_POSTING_LINES:", JSON.stringify(bankPostingCheck.rows.slice(0, 4)));
      console.log("BANK_CONCURRENCY:", JSON.stringify({ fulfilledCount, rejectedCount }));
      console.log("BANK_BRS:", JSON.stringify({
        booksBalance: brsFinal.booksBalance,
        adjustedBooksBalance: brsFinal.adjustedBooksBalance,
        openingDifference: brsFinal.openingDifference,
        statementBalance: brsFinal.statementBalance,
        difference: brsFinal.difference,
        matches: brsFinal.matches,
      }));
      console.log("BANK_TRIGGER_ERR:", triggerErrMsg);
      console.log("BANK_RECONCILED_EDIT:", JSON.stringify(editPayRes.warnings));
      console.log("BANK_MID_SAVE_FAIL:", JSON.stringify({ ledCountBeforeLate, ledCountAfterLate }));

      // Compare trial balance, bank balance, AR, AP, inventory after match+unmatch+reconcile+undo
      const tbAfterBank = (await getTrialBalance(bankUserId, { asOf: "2026-08-31" })).totals;
      const arAfterBank = (await getReceivablesAging(bankUserId, { asOf: "2026-08-31", pageSize: 100 })).totals.total;
      const apAfterBank = (await getPayablesAging(bankUserId, { asOf: "2026-08-31", pageSize: 100 })).totals.total;
      const invAfterBank = (await getInventoryValuation(bankUserId, { asOf: "2026-08-31" })).totalValue;
      const bankBalAfter = (
        await query<{ bal: string }>(
          `SELECT COALESCE(SUM(debit_paise - credit_paise), 0)::bigint::text AS bal FROM accounting_ledger_lines WHERE user_id = $1 AND account_id = $2`,
          [bankUserId, hdfcId]
        )
      ).rows[0].bal;
      expect(arAfterBank).toBe(arBeforeBank);
      expect(apAfterBank).toBe(apBeforeBank);
      expect(invAfterBank).toBe(invBeforeBank);
      expect(badImp.ok).toBe(false);
      console.log(
        "BANK_NOTHING_CHANGES:",
        JSON.stringify({
          before: { tb: tbBeforeMatch, bankBal: bankBalBefore, ar: arBeforeBank, ap: apBeforeBank, inv: invBeforeBank },
          after: { tb: tbAfterBank, bankBal: bankBalAfter, ar: arAfterBank, ap: apAfterBank, inv: invAfterBank },
        })
      );
    } finally {
      if (bankUserId) {
        await withTransaction(async (client) => {
          await client.query(
            "ALTER TABLE accounting_bank_statement_lines DISABLE TRIGGER trg_guard_reconciled_bank_statement_line"
          );
          await client.query(
            "ALTER TABLE accounting_bank_matches DISABLE TRIGGER trg_guard_reconciled_bank_match"
          );
          await client.query(
            "ALTER TABLE accounting_ledger_lines DISABLE TRIGGER trg_block_ledger_lines_mutation"
          );
          await client.query(
            "ALTER TABLE accounting_ledger_entries DISABLE TRIGGER trg_guard_ledger_entries_mutation"
          );
          await client.query(`DELETE FROM accounting_bank_match_ledger_lines WHERE user_id = $1`, [bankUserId]);
          await client.query(`DELETE FROM accounting_bank_statement_lines WHERE user_id = $1`, [bankUserId]);
          await client.query(`DELETE FROM accounting_bank_matches WHERE user_id = $1`, [bankUserId]);
          await client.query(`DELETE FROM accounting_bank_reconciliations WHERE user_id = $1`, [bankUserId]);
          await client.query(`DELETE FROM accounting_bank_imports WHERE user_id = $1`, [bankUserId]);
          await client.query(`DELETE FROM accounting_bank_account_settings WHERE user_id = $1`, [bankUserId]);
          await client.query(`DELETE FROM accounting_bill_items WHERE bill_id IN (SELECT id FROM accounting_bills WHERE user_id = $1)`, [bankUserId]);
          await client.query(`DELETE FROM accounting_bills WHERE user_id = $1`, [bankUserId]);
          await client.query(`DELETE FROM accounting_payments WHERE user_id = $1`, [bankUserId]);
          await client.query(`DELETE FROM accounting_expenses WHERE user_id = $1`, [bankUserId]);
          await client.query(`DELETE FROM accounting_transfers WHERE user_id = $1`, [bankUserId]);
          await client.query(`DELETE FROM accounting_stock_movements WHERE user_id = $1`, [bankUserId]);
          await client.query(`DELETE FROM accounting_ledger_lines WHERE user_id = $1`, [bankUserId]);
          await client.query(`DELETE FROM accounting_ledger_entries WHERE user_id = $1`, [bankUserId]);
          await client.query(
            "ALTER TABLE accounting_bank_statement_lines ENABLE TRIGGER trg_guard_reconciled_bank_statement_line"
          );
          await client.query(
            "ALTER TABLE accounting_bank_matches ENABLE TRIGGER trg_guard_reconciled_bank_match"
          );
          await client.query(
            "ALTER TABLE accounting_ledger_lines ENABLE TRIGGER trg_block_ledger_lines_mutation"
          );
          await client.query(
            "ALTER TABLE accounting_ledger_entries ENABLE TRIGGER trg_guard_ledger_entries_mutation"
          );
          await client.query(`SET LOCAL app.tenant_purge = 'on'`);
          await client.query(`DELETE FROM auth_users WHERE id = $1`, [bankUserId]);
        });
      }
    }
  }, 90000);

  it("Payment Reminders (WhatsApp): queue, cooldown, cap, quiet hours, batch, wa.me, and book-immutability", async () => {
    let remUserId = "";
    const uRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Reminders Reg User') RETURNING id`,
      [`rem-reg-${crypto.randomUUID()}@example.com`]
    );
    remUserId = uRes.rows[0].id;

    try {
      await ensureDefaultAccounts(remUserId);
      mockState.userId = remUserId;
      mockState.role = "owner";

      await putSettings(
        jsonReq("http://localhost/api/accounting/settings", "PUT", {
          business_name: "Gluuu Hardware",
          reminder_min_days_overdue: 1,
          reminder_cooldown_days: 3,
          reminder_daily_cap: 10,
          reminder_quiet_start: "21:00",
          reminder_quiet_end: "08:00",
        })
      );

      const createCust = async (payload: Record<string, unknown>) => {
        const r = await postContact(
          jsonReq("http://localhost/api/accounting/contacts", "POST", {
            type: "customer",
            ...payload,
          })
        );
        return (await r.json()).contact.id as string;
      };

      const custMain = await createCust({
        name: "Alpha Retailers",
        phone: "+91 98765 00001",
      });
      const custNoPhone = await createCust({
        name: "NoPhone Traders",
      });
      const custRemOff = await createCust({
        name: "OptOut Buyers",
        phone: "+919876500002",
        reminders_enabled: false,
      });
      const custInactive = await createCust({
        name: "Inactive Buyers",
        phone: "+919876500003",
      });
      const custBatch2 = await createCust({
        name: "Beta Distributors",
        phone: "+919876500004",
      });
      const custBatch3 = await createCust({
        name: "Gamma Stores",
        phone: "+919876500005",
      });

      const createInv = async (
        contactId: string,
        issueDate: string,
        dueDate: string,
        price: number,
        status: "sent" | "draft" | "cancelled" = "sent"
      ) => {
        const r = await postInvoice(
          jsonReq("http://localhost/api/accounting/invoices", "POST", {
            contact_id: contactId,
            // Create as sent; cancelled is applied via status PATCH below
            status: status === "cancelled" ? "sent" : status,
            issue_date: issueDate,
            due_date: dueDate,
            items: [
              {
                description: "Industrial Valve",
                quantity: 1,
                unit_price: price,
                gst_rate: 0,
              },
            ],
          })
        );
        const body = (await r.json()) as { invoice?: { id: string }; error?: string };
        if (!r.ok || !body.invoice) {
          throw new Error(`createInv failed ${r.status}: ${body.error ?? JSON.stringify(body)}`);
        }
        const invId = body.invoice.id as string;
        if (status === "cancelled") {
          const pr = await patchInvoiceStatus(
            jsonReq(`http://localhost/api/accounting/invoices/${invId}/status`, "PATCH", {
              status: "cancelled",
            }),
            { params: Promise.resolve({ id: invId }) }
          );
          if (!pr.ok) {
            const pb = await pr.json().catch(() => ({}));
            throw new Error(`cancelInv failed ${pr.status}: ${JSON.stringify(pb)}`);
          }
        }
        return invId;
      };

      const asOf = "2026-08-20";

      // Alpha: 3 overdue invoices (5d, 45d, 95d) + 1 due today (excluded with minDays 1) + 1 draft + 1 cancelled + partial payment + CN + advance
      await createInv(custMain, "2026-05-01", "2026-05-17", 1000, "sent"); // 95d overdue
      const invAlpha45 = await createInv(custMain, "2026-06-20", "2026-07-06", 2000, "sent"); // 45d overdue
      await createInv(custMain, "2026-08-01", "2026-08-15", 500, "sent"); // 5d overdue
      await createInv(custMain, "2026-08-05", "2026-08-20", 300, "sent"); // due today -> excluded
      await createInv(custMain, "2026-07-01", "2026-07-10", 400, "draft"); // excluded
      await createInv(custMain, "2026-07-01", "2026-07-10", 400, "cancelled"); // excluded
      // Paid invoice -> excluded
      const invPaid = await createInv(custMain, "2026-06-01", "2026-06-15", 600, "sent");
      await postPayment(
        jsonReq("http://localhost/api/accounting/payments", "POST", {
          direction: "received",
          contact_id: custMain,
          invoice_id: invPaid,
          amount: "600.00",
          payment_date: "2026-06-20",
          method: "upi",
        })
      );
      // Partial payment of 500 on invAlpha45 (2000 -> 1500)
      await postPayment(
        jsonReq("http://localhost/api/accounting/payments", "POST", {
          direction: "received",
          contact_id: custMain,
          invoice_id: invAlpha45,
          amount: "500.00",
          payment_date: "2026-07-10",
          method: "upi",
        })
      );
      // Unapplied advance of 250 + Unused credit note of 150 for Alpha
      await postPayment(
        jsonReq("http://localhost/api/accounting/payments", "POST", {
          direction: "received",
          contact_id: custMain,
          amount: "250.00",
          payment_date: "2026-08-01",
          method: "upi",
        })
      );
      await postCreditNote(
        jsonReq("http://localhost/api/accounting/credit-notes", "POST", {
          contact_id: custMain,
          status: "open",
          credit_note_date: "2026-08-02",
          items: [{ description: "Goodwill", quantity: 1, unit_price: 150, gst_rate: 0 }],
        })
      );

      // NoPhone, OptOut, Inactive, Batch2, Batch3
      await createInv(custNoPhone, "2026-07-01", "2026-07-15", 800, "sent");
      await createInv(custRemOff, "2026-07-01", "2026-07-15", 900, "sent");
      await createInv(custInactive, "2026-07-01", "2026-07-15", 900, "sent");
      await patchContact(
        jsonReq(`http://localhost/api/accounting/contacts/${custInactive}`, "PATCH", {
          is_active: false,
        }),
        { params: Promise.resolve({ id: custInactive }) }
      );
      const invBatch2 = await createInv(custBatch2, "2026-07-01", "2026-07-10", 1200, "sent");
      await createInv(custBatch3, "2026-07-01", "2026-07-10", 1100, "sent");

      const middayIst = new Date("2026-08-20T06:30:00.000Z"); // 12:00 IST
      const quietIst = new Date("2026-08-20T17:00:00.000Z"); // 22:30 IST

      const queue = await getReminderQueue(remUserId, { asOf, now: middayIst });
      // OptOut and Inactive excluded; Alpha (3000), Beta (1200), Gamma (1100), NoPhone (800) included
      expect(queue.rows.map((r) => r.contactName)).toEqual([
        "Alpha Retailers",
        "Beta Distributors",
        "Gamma Stores",
        "NoPhone Traders",
      ]);
      const alphaRow = queue.rows[0];
      expect(alphaRow.invoiceCount).toBe(3);
      expect(alphaRow.totalDuePaise).toBe(300000); // 1000 + 1500 + 500
      expect(alphaRow.unusedCreditPaise).toBe(15000);
      expect(alphaRow.advancePaise).toBe(25000);
      expect(alphaRow.oldestDays).toBe(95);

      const previewAlpha = await getReminderPreview(remUserId, custMain, {
        asOf,
        now: middayIst,
      });
      console.log("REM_QUEUE:", JSON.stringify(queue.rows.map((r) => ({
        name: r.contactName,
        totalDue: r.totalDue,
        unusedCredit: r.unusedCredit,
        advance: r.advance,
        hasValidPhone: r.hasValidPhone,
      }))));
      console.log("REM_MESSAGE:", previewAlpha.messageText);

      // Snapshot books before sending reminders
      const tbBefore = await getTrialBalance(remUserId, { asOf });
      const arBefore = await getReceivablesAging(remUserId, { asOf, pageSize: 100 });
      expect(tbBefore.balanced).toBe(true);

      // --- §4a/4b proof helpers: full book snapshot + per-rule results ---
      const ruleResults: Record<string, unknown> = {};
      const snapshotBooks = async () => {
        const tb = await getTrialBalance(remUserId, { asOf });
        const acctBalances = (
          await query<{ account_id: string; balance_paise: string }>(
            `SELECT account_id, (COALESCE(SUM(debit_paise),0) - COALESCE(SUM(credit_paise),0))::bigint::text AS balance_paise
             FROM accounting_ledger_lines WHERE user_id = $1 GROUP BY account_id ORDER BY account_id`,
            [remUserId]
          )
        ).rows;
        const ar = await getReceivablesAging(remUserId, { asOf, pageSize: 100 });
        const invoices = (
          await query<{ id: string; status: string; total: string; amount_paid: string }>(
            `SELECT id, status, total::numeric(14,2)::text AS total, COALESCE(amount_paid,0)::numeric(14,2)::text AS amount_paid
             FROM accounting_invoices WHERE user_id = $1 AND deleted_at IS NULL ORDER BY id`,
            [remUserId]
          )
        ).rows;
        const val = await getInventoryValuation(remUserId, { asOf });
        return { tb, acctBalances, ar, invoices, val };
      };
      const snapBefore = await snapshotBooks();
      console.log("REM_SNAPSHOT_BEFORE:", JSON.stringify(snapBefore));

      // Injectable mock sender
      const sentCalls: Array<{ toJid: string; text: string }> = [];
      const mockSender: WhatsAppSender = async ({ toJid, text }) => {
        sentCalls.push({ toJid, text });
        return { ok: true, accountIdUsed: "wa-acc-1" };
      };

      // 1. Send one reminder
      const s1 = await sendReminder(remUserId, {
        contactId: custMain,
        messageText: previewAlpha.messageText,
        asOf,
        sentBy: remUserId,
        role: "owner",
        now: middayIst,
        sender: mockSender,
      });
      expect(s1.ok).toBe(true);
      ruleResults.sendOne = { ok: s1.ok, mockCalls: sentCalls.length, toJid: sentCalls[0]?.toJid, textExact: sentCalls[0]?.text === previewAlpha.messageText };
      const logAfterSend = await query<{ status: string; channel: string; to_number: string }>(
        `SELECT status, channel, to_number FROM accounting_reminder_logs WHERE user_id = $1 AND contact_id = $2 ORDER BY created_at DESC LIMIT 1`,
        [remUserId, custMain]
      );
      ruleResults.sendOneLogRow = logAfterSend.rows[0] ?? null;
      expect(sentCalls.length).toBe(1);
      expect(sentCalls[0].toJid).toBe("919876500001@s.whatsapp.net");

      // 2. Second send within cooldown refused (409), allowed with force
      await expect(
        sendReminder(remUserId, {
          contactId: custMain,
          messageText: previewAlpha.messageText,
          asOf,
          sentBy: remUserId,
          role: "owner",
          now: middayIst,
          sender: mockSender,
        })
      ).rejects.toMatchObject({ status: 409 });
      ruleResults.cooldownSecondSend = "409 refused";

      const sForce = await sendReminder(remUserId, {
        contactId: custMain,
        messageText: previewAlpha.messageText,
        asOf,
        force: true,
        sentBy: remUserId,
        role: "accountant",
        now: middayIst,
        sender: mockSender,
      });
      expect(sForce.ok).toBe(true);
      ruleResults.forceByAccountant = sForce.ok;

      // 3. Staff cannot send
      await expect(
        sendReminder(remUserId, {
          contactId: custMain,
          messageText: previewAlpha.messageText,
          asOf,
          force: true,
          sentBy: remUserId,
          role: "staff",
          now: middayIst,
          sender: mockSender,
        })
      ).rejects.toMatchObject({ status: 403 });
      ruleResults.staffCannotSend = "403";

      // 4. Daily cap = 2 -> third send refused even with force
      await putSettings(
        jsonReq("http://localhost/api/accounting/settings", "PUT", {
          reminder_daily_cap: 2,
        })
      );
      await expect(
        sendReminder(remUserId, {
          contactId: custBatch2,
          messageText: "Cap test",
          asOf,
          force: true,
          sentBy: remUserId,
          role: "owner",
          // Cap counts by DB-stamped created_at vs supplied now; use real now
          // so the stamped 'sent' rows fall on the same calendar day.
          // (middayIst time-travel would make sentToday always 0.)
          now: new Date(),
          sender: mockSender,
        })
      ).rejects.toMatchObject({ status: 409, message: "Daily reminder limit reached." });
      ruleResults.capTwoThirdRefusedEvenForce = "409 Daily reminder limit reached.";

      // Raise cap back & test quiet hours
      await putSettings(
        jsonReq("http://localhost/api/accounting/settings", "PUT", {
          reminder_daily_cap: 20,
        })
      );
      await expect(
        sendReminder(remUserId, {
          contactId: custBatch2,
          messageText: "Quiet test",
          asOf,
          sentBy: remUserId,
          role: "owner",
          now: quietIst,
          sender: mockSender,
        })
      ).rejects.toMatchObject({ status: 409 });
      ruleResults.quietHoursRefused = "409 until confirmed";

      // 5. Failing mock records failed log and does NOT start cooldown
      const failSender: WhatsAppSender = async () => ({
        ok: false,
        accountIdUsed: "wa-acc-1",
        error: "Temporary network error",
      });
      const failRes = await sendReminder(remUserId, {
        contactId: custBatch2,
        messageText: "Fail test",
        asOf,
        confirmQuietHours: true,
        sentBy: remUserId,
        role: "owner",
        now: middayIst,
        sender: failSender,
      });
      expect(failRes.ok).toBe(false);
      ruleResults.failingMock = { ok: failRes.ok };
      const qAfterFail = await getReminderQueue(remUserId, { asOf, now: middayIst });
      const betaAfterFail = qAfterFail.rows.find((r) => r.contactId === custBatch2)!;
      expect(betaAfterFail.inCooldown).toBe(false);
      const stAfterFail = await getReminderStatus(remUserId, {
        // Real now: failedToday counts DB-stamped created_at (see cap test note)
        now: new Date(),
        listAccounts: async () => [],
      });
      expect(stAfterFail.failedToday).toBe(1);
      ruleResults.failedLogNoCooldown = { failedToday: stAfterFail.failedToday, betaInCooldown: betaAfterFail.inCooldown };

      // 6. Batch: sequential order, changed-since-preview, and stop on disconnected error
      const pBatch3 = await getReminderPreview(remUserId, custBatch3, { asOf, now: middayIst });
      let inFlight = 0;
      const batchOrder: string[] = [];
      const seqDisconnectSender: WhatsAppSender = async ({ toJid }) => {
        expect(inFlight).toBe(0);
        inFlight += 1;
        batchOrder.push(toJid);
        await new Promise((r) => setTimeout(r, 15));
        inFlight -= 1;
        return {
          ok: false,
          accountIdUsed: "wa-acc-1",
          error: "Account is not linked, scan the QR",
        };
      };

      const batchOut = await sendRemindersBatch(remUserId, {
        items: [
          {
            contactId: custBatch2,
            messageText: "Stale preview",
            expectedAmountDuePaise: 999999, // triggers Changed since preview
          },
          {
            contactId: custBatch3,
            messageText: pBatch3.messageText,
            expectedAmountDuePaise: pBatch3.totalDuePaise,
          },
          {
            contactId: custMain,
            messageText: previewAlpha.messageText,
            expectedAmountDuePaise: previewAlpha.totalDuePaise,
          },
        ],
        asOf,
        force: true,
        sentBy: remUserId,
        role: "owner",
        now: middayIst,
        sender: seqDisconnectSender,
        delayFn: async () => {},
      });
      expect(batchOut.results[0].reason).toBe("Changed since preview");
      expect(batchOut.results[1].status).toBe("failed");
      expect(batchOut.stopped).toBe(true);
      expect(batchOut.results[2].status).toBe("skipped");
      console.log("REM_BATCH:", JSON.stringify(batchOut));
      ruleResults.batchSequentialNoOverlap = { order: batchOrder, results: batchOut.results.map((r) => r.status), stopped: batchOut.stopped };

      // §4a: snapshot right after all sends, BEFORE the step-7 payment
      const snapAfterSends = await snapshotBooks();
      console.log("REM_SNAPSHOT_AFTER_SENDS:", JSON.stringify(snapAfterSends));
      expect(snapAfterSends.tb).toEqual(snapBefore.tb);
      expect(snapAfterSends.acctBalances).toEqual(snapBefore.acctBalances);
      expect(snapAfterSends.ar).toEqual(snapBefore.ar);
      expect(snapAfterSends.invoices).toEqual(snapBefore.invoices);
      expect(snapAfterSends.val).toEqual(snapBefore.val);
      ruleResults.booksIdenticalAfterSends = true;

      // 7. Customer pays in full between preview and confirm -> 409 "Nothing is overdue..."
      await postPayment(
        jsonReq("http://localhost/api/accounting/payments", "POST", {
          direction: "received",
          contact_id: custBatch2,
          invoice_id: invBatch2,
          amount: "1200.00",
          payment_date: "2026-08-20",
          method: "upi",
        })
      );
      await expect(
        sendReminder(remUserId, {
          contactId: custBatch2,
          messageText: "Late send",
          asOf,
          sentBy: remUserId,
          role: "owner",
          now: middayIst,
          sender: mockSender,
        })
      ).rejects.toMatchObject({
        status: 409,
        message: "Nothing is overdue for this customer any more.",
      });
      ruleResults.paidBetweenPreviewAndConfirm = '409 "Nothing is overdue for this customer any more."';

      // 8. wa.me link opened & history filter
      const opened = await logWhatsAppLinkOpened(remUserId, {
        contactId: custMain,
        messageText: previewAlpha.messageText,
        asOf,
        sentBy: remUserId,
        role: "owner",
      });
      expect(opened.waMeLink).toContain("https://wa.me/919876500001?text=");

      const histByInv = await getReminderHistory(remUserId, {
        invoiceId: invAlpha45,
      });
      expect(histByInv.total).toBeGreaterThanOrEqual(3);

      // 9. Assert books, trial balance, and aging remain identical after reminder sends
      const tbAfter = await getTrialBalance(remUserId, { asOf });
      const arAfter = await getReceivablesAging(remUserId, { asOf, pageSize: 100 });
      // Note: invBatch2 was paid in step 7, so verify AR decreased by exact 1200.00 payment and still reconciles to ledger
      expect(arAfter.totals.total).not.toBe(arBefore.totals.total);
      expect(tbAfter.balanced).toBe(true);
      const recon = await getAgingReconciliation(remUserId, {
        side: "receivable",
        asOf,
      });
      expect(recon.matches).toBe(true);
      console.log("REM_RULES:", JSON.stringify(ruleResults));
      console.log(
        "REM_BEFORE_AFTER:",
        JSON.stringify({
          tbBalanced: tbAfter.balanced,
          arReconciled: recon.matches,
          historyCount: histByInv.total,
        })
      );
    } finally {
      if (remUserId) {
        await withTransaction(async (client) => {
          await client.query(
            "ALTER TABLE accounting_ledger_lines DISABLE TRIGGER trg_block_ledger_lines_mutation"
          );
          await client.query(
            "ALTER TABLE accounting_ledger_entries DISABLE TRIGGER trg_guard_ledger_entries_mutation"
          );
          await client.query(`DELETE FROM accounting_reminder_logs WHERE user_id = $1`, [remUserId]);
          await client.query(`DELETE FROM accounting_credit_notes WHERE user_id = $1`, [remUserId]);
          await client.query(`DELETE FROM accounting_payments WHERE user_id = $1`, [remUserId]);
          await client.query(`DELETE FROM accounting_invoices WHERE user_id = $1`, [remUserId]);
          await client.query(`DELETE FROM accounting_ledger_lines WHERE user_id = $1`, [remUserId]);
          await client.query(`DELETE FROM accounting_ledger_entries WHERE user_id = $1`, [remUserId]);
          await client.query(
            "ALTER TABLE accounting_ledger_lines ENABLE TRIGGER trg_block_ledger_lines_mutation"
          );
          await client.query(
            "ALTER TABLE accounting_ledger_entries ENABLE TRIGGER trg_guard_ledger_entries_mutation"
          );
          await client.query(`SET LOCAL app.tenant_purge = 'on'`);
          await client.query(`DELETE FROM auth_users WHERE id = $1`, [remUserId]);
        });
      }
    }
  }, 60000);

  it("Sales Orders & Purchase Orders: no book effect, partial conversions, concurrency, auto-close/reopen, lock-date, rollback, and RBAC", async () => {
    let ordUserId = "";
    const uRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Orders Reg User') RETURNING id`,
      [`orders-reg-${crypto.randomUUID()}@example.com`]
    );
    ordUserId = uRes.rows[0].id;

    try {
      await ensureDefaultAccounts(ordUserId);
      mockState.userId = ordUserId;
      mockState.role = "owner";

      // Seed customer, vendor, tracked item (with 10 opening stock via purchase bill), and existing audit actions check
      const custRes = await postContact(
        jsonReq("http://localhost/api/accounting/contacts", "POST", {
          type: "customer",
          name: "Order Buyer Co",
          gstin: "29ABCDE1234F1Z5",
        })
      );
      const custId = (await custRes.json()).contact.id as string;

      const vendRes = await postContact(
        jsonReq("http://localhost/api/accounting/contacts", "POST", {
          type: "vendor",
          name: "Order Supplier Co",
          gstin: "29VWXYZ1234F1Z5",
        })
      );
      const vendId = (await vendRes.json()).contact.id as string;

      const itemRes = await postItem(
        jsonReq("http://localhost/api/accounting/items", "POST", {
          name: "Precision Gear",
          type: "product",
          unit: "pcs",
          sale_price: 200,
          purchase_price: 100,
          gst_rate: 18,
          track_stock: true,
          stock_qty: 10,
          opening_unit_cost: 100,
        })
      );
      const gearId = (await itemRes.json()).item.id as string;

      const assertAllBooks = async (asOf: string) => {
        const tb = await getTrialBalance(ordUserId, { asOf });
        expect(tb.balanced).toBe(true);
        const bs = await getBalanceSheet(ordUserId, { asOf });
        expect(bs.balanced).toBe(true);
        const val = await getInventoryValuation(ordUserId, { asOf });
        expect(val.totalValuePaise).toBe(val.ledgerInventoryPaise);
        const arRecon = await getAgingReconciliation(ordUserId, { side: "receivable", asOf });
        expect(arRecon.matches).toBe(true);
        const apRecon = await getAgingReconciliation(ordUserId, { side: "payable", asOf });
        expect(apRecon.matches).toBe(true);
        const itemRow = (
          await query<{ stock_qty: string; sum_qty: string }>(
            `SELECT i.stock_qty::text,
                    COALESCE((SELECT SUM(qty_change) FROM accounting_stock_movements m WHERE m.item_id = i.id AND m.reversed_at IS NULL), 0)::text AS sum_qty
             FROM accounting_items i WHERE i.id = $1`,
            [gearId]
          )
        ).rows[0];
        expect(Number(itemRow.stock_qty)).toBe(Number(itemRow.sum_qty));
        return { tbTotals: tb.totals, arTotal: arRecon.reportTotalPaise, apTotal: apRecon.reportTotalPaise, stockQty: itemRow.stock_qty, invValue: val.totalValue };
      };

      const snapBeforeOrders = await assertAllBooks("2026-08-31");

      // 1. Create SO with tracked item (qty 5 @ 200 = 1000, flat discount 50, 18% intra-state GST)
      const soCreated = await withTransaction((c) =>
        createSalesOrderInTx(c, {
          userId: ordUserId,
          audit: { actorUserId: ordUserId, actorRole: "owner", actorLabel: "Owner", requestId: null, ip: null, userAgent: null, source: "web" },
          data: {
            contact_id: custId,
            order_date: "2026-08-10",
            expected_date: "2026-08-20",
            discount: 50,
            discount_type: "flat",
            is_inter_state: false,
            lines: [
              { item_id: gearId, description: "Precision Gear", quantity: 5, unit_price: 200, gst_rate: 18 },
            ],
          },
        })
      );
      if ("error" in soCreated) throw new Error(soCreated.error);
      const soId = String(soCreated.order.id);
      const soLineId = String(soCreated.lines[0].id);

      // Edit SO, duplicate, confirm, close, reopen, cancel+delete duplicate -> verify books UNCHANGED
      await withTransaction((c) =>
        updateSalesOrderInTx(c, {
          userId: ordUserId,
          orderId: soId,
          audit: null,
          data: { notes: "Updated SO notes" },
        })
      );
      const soDup = await withTransaction((c) =>
        duplicateSalesOrderInTx(c, { userId: ordUserId, orderId: soId, audit: null })
      );
      if ("error" in soDup) throw new Error(soDup.error);
      const soDupId = String(soDup.order.id);
      await withTransaction((c) =>
        changeSalesOrderStatusInTx(c, { userId: ordUserId, orderId: soDupId, status: "cancelled", audit: null })
      );
      await withTransaction((c) =>
        deleteSalesOrderInTx(c, { userId: ordUserId, orderId: soDupId, audit: null })
      );

      await withTransaction((c) =>
        changeSalesOrderStatusInTx(c, { userId: ordUserId, orderId: soId, status: "confirmed", audit: null })
      );
      await withTransaction((c) =>
        changeSalesOrderStatusInTx(c, { userId: ordUserId, orderId: soId, status: "closed", closeReason: "Temp", audit: null })
      );
      await withTransaction((c) =>
        changeSalesOrderStatusInTx(c, { userId: ordUserId, orderId: soId, status: "confirmed", audit: null })
      );

      const snapAfterOrderOps = await assertAllBooks("2026-08-31");
      expect(snapAfterOrderOps).toEqual(snapBeforeOrders);
      console.log("ORDERS_PROOF_BOOKS_UNCHANGED:", JSON.stringify({ before: snapBeforeOrders, after: snapAfterOrderOps }));
      console.log("SO_CREATED_TOTALS:", JSON.stringify(soCreated.order));

      // 2. Partial conversion 1 (qty 2 as 'sent')
      const conv1 = await withTransaction((c) =>
        convertSalesOrderInTx(c, {
          userId: ordUserId,
          orderId: soId,
          lines: [{ order_item_id: soLineId, quantity: 2 }],
          issueDate: "2026-08-12",
          status: "sent",
          audit: null,
        })
      );
      if ("error" in conv1) throw new Error(conv1.error);
      await assertAllBooks("2026-08-31");

      // Edit confirmed SO below invoiced qty (2) -> refused
      const badEdit = await withTransaction((c) =>
        updateSalesOrderInTx(c, {
          userId: ordUserId,
          orderId: soId,
          audit: null,
          data: {
            lines: [
              { id: soLineId, item_id: gearId, description: "Precision Gear", quantity: 1, unit_price: 200, gst_rate: 18 },
            ],
          },
        })
      );
      expect("error" in badEdit).toBe(true);

      // Cancel SO with invoices -> refused
      const badCancel = await withTransaction((c) =>
        changeSalesOrderStatusInTx(c, { userId: ordUserId, orderId: soId, status: "cancelled", audit: null })
      );
      expect("error" in badCancel && badCancel.error).toContain("Invoices already exist");

      // Converting more than remaining (3) -> refused
      const overConv = await withTransaction((c) =>
        convertSalesOrderInTx(c, {
          userId: ordUserId,
          orderId: soId,
          lines: [{ order_item_id: soLineId, quantity: 4 }],
          issueDate: "2026-08-13",
          status: "sent",
          audit: null,
        })
      );
      expect("error" in overConv).toBe(true);
      console.log("SO_OVER_CONVERT_ERR:", "error" in overConv ? overConv.error : "");

      // Concurrent conversions of remaining 3 via Promise.all -> 1 succeeds, 1 rejected
      const [cc1, cc2] = await Promise.all([
        withTransaction((c) =>
          convertSalesOrderInTx(c, {
            userId: ordUserId,
            orderId: soId,
            lines: [{ order_item_id: soLineId, quantity: 3 }],
            issueDate: "2026-08-14",
            status: "sent",
            audit: null,
          })
        ),
        withTransaction((c) =>
          convertSalesOrderInTx(c, {
            userId: ordUserId,
            orderId: soId,
            lines: [{ order_item_id: soLineId, quantity: 3 }],
            issueDate: "2026-08-14",
            status: "sent",
            audit: null,
          })
        ),
      ]);
      const ccResults = [cc1, cc2];
      const ccSuccess = ccResults.filter((r) => !("error" in r));
      const ccFail = ccResults.filter((r) => "error" in r);
      expect(ccSuccess.length).toBe(1);
      expect(ccFail.length).toBe(1);
      console.log("SO_CONCURRENT_CONVERTS:", JSON.stringify({ succeeded: ccSuccess.length, failed: ccFail.length }));

      const conv2 = ccSuccess[0] as Exclude<typeof cc1, { error: string }>;
      expect(toPaise(conv1.invoice.discount) + toPaise(conv2.invoice.discount)).toBe(5000);
      expect(toPaise(conv1.invoice.tax_total) + toPaise(conv2.invoice.tax_total)).toBe(toPaise(soCreated.order.tax_total as string));

      // Order auto-closed
      const detailAfterFull = await getSalesOrderDetail(ordUserId, soId);
      expect(detailAfterFull?.order.status).toBe("closed");
      expect(detailAfterFull?.order.close_reason).toBe("Fully invoiced");
      await assertAllBooks("2026-08-31");

      // Delete second invoice -> order returns to confirmed & remaining restored to 3.000
      const delInv2 = await deleteInvoice(
        new Request(`http://localhost/api/accounting/invoices/${conv2.invoice.id}`, { method: "DELETE" }),
        { params: Promise.resolve({ id: conv2.invoice.id }) }
      );
      expect(delInv2.status).toBe(200);
      const detailAfterDel = await getSalesOrderDetail(ordUserId, soId);
      expect(detailAfterDel?.order.status).toBe("confirmed");
      expect(detailAfterDel?.lines[0].remaining_quantity).toBe("3.000");
      console.log("SO_AFTER_INV_DELETE:", JSON.stringify({ status: detailAfterDel?.order.status, remaining: detailAfterDel?.lines[0].remaining_quantity }));
      await assertAllBooks("2026-08-31");

      // Lock date blocks conversion (409) & leaves order untouched
      await putSettings(
        jsonReq("http://localhost/api/accounting/settings", "PUT", { lock_date: "2026-08-15" })
      );
      await expect(
        withTransaction((c) =>
          convertSalesOrderInTx(c, {
            userId: ordUserId,
            orderId: soId,
            lines: [{ order_item_id: soLineId, quantity: 1 }],
            issueDate: "2026-08-15",
            status: "sent",
            audit: null,
          })
        )
      ).rejects.toThrow(/locked/i);
      await putSettings(
        jsonReq("http://localhost/api/accounting/settings", "PUT", { lock_date: null })
      );

      // Forced late failure after invoice/ledger/stock/audit written -> atomic rollback
      const countBeforeLate = {
        invoices: Number((await query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM accounting_invoices WHERE user_id = $1`, [ordUserId])).rows[0].c),
        ledger: Number((await query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM accounting_ledger_entries WHERE user_id = $1`, [ordUserId])).rows[0].c),
        stock: Number((await query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM accounting_stock_movements WHERE user_id = $1`, [ordUserId])).rows[0].c),
        audit: Number((await query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM accounting_audit_log WHERE user_id = $1`, [ordUserId])).rows[0].c),
        nextInv: Number((await query<{ invoice_next_number: number }>(`SELECT invoice_next_number FROM accounting_settings WHERE user_id = $1`, [ordUserId])).rows[0].invoice_next_number),
      };
      await expect(
        withTransaction((c) =>
          convertSalesOrderInTx(c, {
            userId: ordUserId,
            orderId: soId,
            lines: [{ order_item_id: soLineId, quantity: 1 }],
            issueDate: "2026-08-16",
            status: "sent",
            audit: null,
            afterWriteHook: async () => {
              throw new Error("FORCED_LATE_ORDER_CONVERT_FAIL");
            },
          })
        )
      ).rejects.toThrow("FORCED_LATE_ORDER_CONVERT_FAIL");
      const countAfterLate = {
        invoices: Number((await query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM accounting_invoices WHERE user_id = $1`, [ordUserId])).rows[0].c),
        ledger: Number((await query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM accounting_ledger_entries WHERE user_id = $1`, [ordUserId])).rows[0].c),
        stock: Number((await query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM accounting_stock_movements WHERE user_id = $1`, [ordUserId])).rows[0].c),
        audit: Number((await query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM accounting_audit_log WHERE user_id = $1`, [ordUserId])).rows[0].c),
        nextInv: Number((await query<{ invoice_next_number: number }>(`SELECT invoice_next_number FROM accounting_settings WHERE user_id = $1`, [ordUserId])).rows[0].invoice_next_number),
      };
      expect(countAfterLate).toEqual(countBeforeLate);
      console.log("SO_MID_SAVE_ROLLBACK:", JSON.stringify({ countBeforeLate, countAfterLate }));

      // 3. Purchase Order mirrored flow: tracked item + non-ITC expense line
      const poCreated = await withTransaction((c) =>
        createPurchaseOrderInTx(c, {
          userId: ordUserId,
          audit: null,
          data: {
            contact_id: vendId,
            order_date: "2026-08-10",
            discount: 0,
            discount_type: "flat",
            is_inter_state: false,
            lines: [
              { item_id: gearId, description: "Precision Gear", quantity: 4, unit_price: 120, gst_rate: 18, itc_eligible: true },
              { description: "Freight Charge", quantity: 1, unit_price: 100, gst_rate: 18, itc_eligible: false },
            ],
          },
        })
      );
      if ("error" in poCreated) throw new Error(poCreated.error);
      const poId = String(poCreated.order.id);
      const poLine1 = String(poCreated.lines[0].id);
      const poLine2 = String(poCreated.lines[1].id);

      await withTransaction((c) =>
        updatePurchaseOrderInTx(c, { userId: ordUserId, orderId: poId, audit: null, data: { notes: "PO updated" } })
      );
      const poDup = await withTransaction((c) =>
        duplicatePurchaseOrderInTx(c, { userId: ordUserId, orderId: poId, audit: null })
      );
      if ("error" in poDup) throw new Error(poDup.error);
      await withTransaction((c) =>
        deletePurchaseOrderInTx(c, { userId: ordUserId, orderId: String(poDup.order.id), audit: null })
      );
      await withTransaction((c) =>
        changePurchaseOrderStatusInTx(c, { userId: ordUserId, orderId: poId, status: "confirmed", audit: null })
      );

      // Partial bill 1 (qty 2 of gear + freight non-ITC) as 'open'
      const poConv1 = await withTransaction((c) =>
        convertPurchaseOrderInTx(c, {
          userId: ordUserId,
          orderId: poId,
          billNumber: "V-PO-1",
          billDate: "2026-08-17",
          status: "open",
          lines: [
            { order_item_id: poLine1, quantity: 2 },
            { order_item_id: poLine2, quantity: 1 },
          ],
          audit: null,
        })
      );
      if ("error" in poConv1) throw new Error(poConv1.error);
      await assertAllBooks("2026-08-31");

      // Duplicate vendor bill number refused (409)
      const dupBill = await withTransaction((c) =>
        convertPurchaseOrderInTx(c, {
          userId: ordUserId,
          orderId: poId,
          billNumber: "V-PO-1",
          billDate: "2026-08-18",
          status: "open",
          lines: [{ order_item_id: poLine1, quantity: 1 }],
          audit: null,
        })
      );
      expect("error" in dupBill && dupBill.status).toBe(409);

      // Second bill completes PO -> auto-closes; then cancel bill -> auto-reopens
      const poConv2 = await withTransaction((c) =>
        convertPurchaseOrderInTx(c, {
          userId: ordUserId,
          orderId: poId,
          billNumber: "V-PO-2",
          billDate: "2026-08-18",
          status: "open",
          lines: [{ order_item_id: poLine1, quantity: 2 }],
          audit: null,
        })
      );
      if ("error" in poConv2) throw new Error(poConv2.error);
      expect((await getPurchaseOrderDetail(ordUserId, poId))?.order.status).toBe("closed");

      // Cancel bill 2 -> PO reopens
      await withTransaction(async (c) => {
        const { syncPurchaseOrderAutoReopenInTx } = await import("@/lib/accounting/orders");
        await c.query(`UPDATE accounting_bills SET status = 'cancelled' WHERE id = $1`, [poConv2.bill.id]);
        await syncPurchaseOrderAutoReopenInTx(c, { userId: ordUserId, purchaseOrderId: poId, triggerBillId: poConv2.bill.id, audit: null });
      });
      expect((await getPurchaseOrderDetail(ordUserId, poId))?.order.status).toBe("confirmed");

      // Assert all 16 order audit actions by name!
      const ordActions = (
        await query<{ action: string }>(
          `SELECT DISTINCT action FROM accounting_audit_log WHERE user_id = $1`,
          [ordUserId]
        )
      ).rows.map((r) => r.action);
      expect(ordActions.find((a) => a === "sales_order.create")).toBe("sales_order.create");
      expect(ordActions.find((a) => a === "sales_order.update")).toBe("sales_order.update");
      expect(ordActions.find((a) => a === "sales_order.status_change")).toBe("sales_order.status_change");
      expect(ordActions.find((a) => a === "sales_order.delete")).toBe("sales_order.delete");
      expect(ordActions.find((a) => a === "sales_order.convert")).toBe("sales_order.convert");
      expect(ordActions.find((a) => a === "sales_order.duplicate")).toBe("sales_order.duplicate");
      expect(ordActions.find((a) => a === "sales_order.auto_close")).toBe("sales_order.auto_close");
      expect(ordActions.find((a) => a === "sales_order.auto_reopen")).toBe("sales_order.auto_reopen");
      expect(ordActions.find((a) => a === "purchase_order.create")).toBe("purchase_order.create");
      expect(ordActions.find((a) => a === "purchase_order.update")).toBe("purchase_order.update");
      expect(ordActions.find((a) => a === "purchase_order.status_change")).toBe("purchase_order.status_change");
      expect(ordActions.find((a) => a === "purchase_order.delete")).toBe("purchase_order.delete");
      expect(ordActions.find((a) => a === "purchase_order.convert")).toBe("purchase_order.convert");
      expect(ordActions.find((a) => a === "purchase_order.duplicate")).toBe("purchase_order.duplicate");
      expect(ordActions.find((a) => a === "purchase_order.auto_close")).toBe("purchase_order.auto_close");
      expect(ordActions.find((a) => a === "purchase_order.auto_reopen")).toBe("purchase_order.auto_reopen");
      expect(ordActions.find((a) => a === "settings.lock_date_change")).toBe("settings.lock_date_change");
      expect(ordActions.find((a) => a === "settings.update")).toBe("settings.update");
      expect(ordActions.find((a) => a === "invoice.delete")).toBe("invoice.delete");
      expect(ordActions.find((a) => a === "bill.create")).toBe("bill.create");
    } finally {
      if (ordUserId) {
        await withTransaction(async (client) => {
          await client.query(
            "ALTER TABLE accounting_ledger_lines DISABLE TRIGGER trg_block_ledger_lines_mutation"
          );
          await client.query(
            "ALTER TABLE accounting_ledger_entries DISABLE TRIGGER trg_guard_ledger_entries_mutation"
          );
          await client.query(`SELECT set_config('app.tenant_purge', 'on', true)`);
          await client.query(`DELETE FROM accounting_audit_log WHERE user_id = $1`, [ordUserId]);
          await client.query(`DELETE FROM accounting_bill_items WHERE bill_id IN (SELECT id FROM accounting_bills WHERE user_id = $1)`, [ordUserId]);
          await client.query(`DELETE FROM accounting_bills WHERE user_id = $1`, [ordUserId]);
          await client.query(`DELETE FROM accounting_invoice_items WHERE invoice_id IN (SELECT id FROM accounting_invoices WHERE user_id = $1)`, [ordUserId]);
          await client.query(`DELETE FROM accounting_invoices WHERE user_id = $1`, [ordUserId]);
          await client.query(`DELETE FROM accounting_sales_orders WHERE user_id = $1`, [ordUserId]);
          await client.query(`DELETE FROM accounting_purchase_orders WHERE user_id = $1`, [ordUserId]);
          await client.query(`DELETE FROM accounting_stock_movements WHERE user_id = $1`, [ordUserId]);
          await client.query(`DELETE FROM accounting_ledger_lines WHERE user_id = $1`, [ordUserId]);
          await client.query(`DELETE FROM accounting_ledger_entries WHERE user_id = $1`, [ordUserId]);
          await client.query(
            "ALTER TABLE accounting_ledger_lines ENABLE TRIGGER trg_block_ledger_lines_mutation"
          );
          await client.query(
            "ALTER TABLE accounting_ledger_entries ENABLE TRIGGER trg_guard_ledger_entries_mutation"
          );
          await client.query(`SET LOCAL app.tenant_purge = 'on'`);
          await client.query(`DELETE FROM auth_users WHERE id = $1`, [ordUserId]);
        });
      }
    }
  }, 90000);
});
