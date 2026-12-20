import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

let mockActorId: string | null = null;
let mockCookieBusinessId: string | null = null;

vi.mock("@/auth", () => ({
  auth: async () => (mockActorId ? { user: { id: mockActorId } } : null),
  normalizeUserRole: (r: unknown) =>
    r === "accountant" || r === "staff" || r === "cashier" ? r : "owner",
}));

import { query, withTransaction } from "@/lib/db";
import { ensureDefaultAccounts, getAccountBySystemKey } from "@/lib/accounting/chart";
import { createAccountingItem } from "@/lib/accounting/items";
import { createInvoiceInTx } from "@/lib/accounting/invoices";
import { getTrialBalanceFromLedger, postEntry } from "@/lib/accounting/ledger";
import { createPaymentInTx } from "@/lib/accounting/payments";
import { completePosSale, openPosSession } from "@/lib/accounting/pos";
import {
  clearOwnerDashboardCacheForTests,
  getOwnerDashboard,
} from "@/lib/accounting/owner-dashboard";
import { addMember } from "@/lib/accounting/team";
import { SYSTEM_AUDIT_CONTEXT } from "@/lib/accounting/audit";

import { GET as getDashboardRoute } from "@/app/api/accounting/dashboard/route";

const runDb = process.env.RUN_DB_TESTS === "1";

function reqFor(url: string): Request {
  const headers: Record<string, string> = {};
  if (mockCookieBusinessId) headers["cookie"] = `active_business=${mockCookieBusinessId}`;
  return new Request(`http://localhost${url}`, { method: "GET", headers });
}

async function createBizUser(name: string, prefix: string) {
  const email = `${prefix}-${crypto.randomUUID()}@example.com`;
  const res = await query<{ id: string }>(
    `INSERT INTO auth_users (email, name, email_verified_at)
     VALUES ($1, $2, now())
     RETURNING id`,
    [email, name]
  );
  const id = res.rows[0].id;
  await query(
    `INSERT INTO accounting_business_members (business_id, member_user_id, role, added_by)
     VALUES ($1, $1, 'owner', $1) ON CONFLICT DO NOTHING`,
    [id]
  );
  await ensureDefaultAccounts(id);
  return { id, email, name };
}

describe.skipIf(!runDb)("Owner Dashboard DB, HTTP, Integrity & Role Security", () => {
  let ownerA: { id: string; email: string; name: string };
  let ownerB: { id: string; email: string; name: string };
  let accountantA: { id: string; email: string; name: string };
  let staffA: { id: string; email: string; name: string };
  let cashierA: { id: string; email: string; name: string };

  let itemLowReorderId = "";
  let itemZeroSoldId = "";
  let customerId = "";
  let vendorId = "";
  const asOfDate = new Date().toISOString().slice(0, 10);

  beforeAll(async () => {
    clearOwnerDashboardCacheForTests();
    ownerA = await createBizUser("Dash Owner A", "dash-oa");
    ownerB = await createBizUser("Dash Owner B", "dash-ob");
    accountantA = await createBizUser("Dash Acc A", "dash-aa");
    staffA = await createBizUser("Dash Staff A", "dash-sa");
    cashierA = await createBizUser("Dash Cash A", "dash-ca");

    await addMember(ownerA.id, accountantA.id, "accountant", SYSTEM_AUDIT_CONTEXT);
    await addMember(ownerA.id, staffA.id, "staff", SYSTEM_AUDIT_CONTEXT);
    await addMember(ownerA.id, cashierA.id, "cashier", SYSTEM_AUDIT_CONTEXT);

    // Opening capital
    const cashAcc = await getAccountBySystemKey(ownerA.id, "cash");
    const capAcc = await getAccountBySystemKey(ownerA.id, "owner_capital");
    await withTransaction((client) =>
      postEntry(client, {
        userId: ownerA.id,
        entryDate: "2026-08-01",
        narration: "Dash Opening",
        sourceType: "opening_balance",
        createdBy: ownerA.id,
        lines: [
          { accountId: cashAcc!.id, debitPaise: 500000, creditPaise: 0 },
          { accountId: capAcc!.id, debitPaise: 0, creditPaise: 500000 },
        ],
      })
    );

    // Items: 1 with reorder_level = 5 (qty 4 -> low stock), 1 with qty 1 and sold -> 0 (low stock without reorder_level)
    const i1 = await createAccountingItem({
      userId: ownerA.id,
      actorId: ownerA.id,
      audit: SYSTEM_AUDIT_CONTEXT,
      data: {
        name: "Reorder Widget",
        type: "product",
        unit: "pcs",
        sale_price: 500,
        gst_rate: 0,
        track_stock: true,
        stock_qty: 5,
        opening_unit_cost: 200,
        reorder_level: 5,
      },
    });
    itemLowReorderId = String((i1.item as unknown as { id: string }).id);

    const i2 = await createAccountingItem({
      userId: ownerA.id,
      actorId: ownerA.id,
      audit: SYSTEM_AUDIT_CONTEXT,
      data: {
        name: "Zero Sold Item",
        type: "product",
        unit: "pcs",
        sale_price: 300,
        gst_rate: 0,
        track_stock: true,
        stock_qty: 1,
        opening_unit_cost: 100,
      },
    });
    itemZeroSoldId = String((i2.item as unknown as { id: string }).id);

    customerId = (
      await query<{ id: string }>(
        `INSERT INTO accounting_contacts (user_id, type, name, phone, is_active)
         VALUES ($1, 'customer', 'Dash Customer', '+919876500099', true) RETURNING id`,
        [ownerA.id]
      )
    ).rows[0].id;

    vendorId = (
      await query<{ id: string }>(
        `INSERT INTO accounting_contacts (user_id, type, name, is_active)
         VALUES ($1, 'vendor', 'Dash Vendor', true) RETURNING id`,
        [ownerA.id]
      )
    ).rows[0].id;

    // 1. Web invoice (₹500) + Overdue web invoice (₹500, due 10 days ago) + Draft + Cancelled (excluded)
    await withTransaction(async (client) => {
      const inv1 = await createInvoiceInTx(client, {
        userId: ownerA.id,
        source: "web",
        audit: SYSTEM_AUDIT_CONTEXT,
        data: {
          contact_id: customerId,
          status: "sent",
          issue_date: asOfDate,
          due_date: asOfDate,
          discount: 0,
          discount_type: "flat",
          is_inter_state: false,
          items: [
            { item_id: itemLowReorderId, description: "Reorder Widget", quantity: 1, unit_price: 500, gst_rate: 0 },
          ],
        },
      });
      if ("error" in inv1) throw new Error(inv1.error);

      // Partial payment of ₹200
      await createPaymentInTx(client, {
        userId: ownerA.id,
        audit: SYSTEM_AUDIT_CONTEXT,
        data: {
          direction: "received",
          contact_id: customerId,
          invoice_id: inv1.invoice.id,
          amount: 200,
          payment_date: asOfDate,
          method: "upi",
        },
      });

      // Store source invoice (₹300, sells out itemZeroSoldId -> qty 0)
      await createInvoiceInTx(client, {
        userId: ownerA.id,
        source: "store",
        audit: SYSTEM_AUDIT_CONTEXT,
        data: {
          contact_id: customerId,
          status: "sent",
          issue_date: asOfDate,
          due_date: asOfDate,
          discount: 0,
          discount_type: "flat",
          is_inter_state: false,
          items: [
            { item_id: itemZeroSoldId, description: "Zero Sold Item", quantity: 1, unit_price: 300, gst_rate: 0 },
          ],
        },
      });

      // Draft invoice (excluded from sales)
      await createInvoiceInTx(client, {
        userId: ownerA.id,
        source: "web",
        audit: SYSTEM_AUDIT_CONTEXT,
        data: {
          contact_id: customerId,
          status: "draft",
          issue_date: asOfDate,
          discount: 0,
          discount_type: "flat",
          is_inter_state: false,
          items: [{ description: "Draft Only", quantity: 1, unit_price: 999, gst_rate: 0 }],
        },
      });
    });

    // 2. POS sale as cashierA (₹500)
    const posSess = await openPosSession({
      userId: ownerA.id,
      actorId: cashierA.id,
      openingCashPaise: 10000,
      audit: SYSTEM_AUDIT_CONTEXT,
    });
    await completePosSale({
      userId: ownerA.id,
      actorId: cashierA.id,
      role: "cashier",
      audit: SYSTEM_AUDIT_CONTEXT,
      input: {
        sessionId: String(posSess.id),
        lines: [{ itemId: itemLowReorderId, quantity: 1 }],
        payments: [{ method: "cash", amountPaise: 50000 }],
      },
    });

    // 3. New store order & bill due soon
    await query(
      `INSERT INTO store_orders (
         user_id, order_number, status, payment_method, customer_name, customer_phone,
         shipping_address, subtotal_paise, total_paise, public_token
       ) VALUES ($1, 'WEB-D1', 'new', 'cod', 'Shopper', '+919876543210', 'Addr', 50000, 50000, $2)`,
      [ownerA.id, `tok-${crypto.randomUUID()}`]
    );

    const dueSoonDt = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    await query(
      `INSERT INTO accounting_bills (
         user_id, contact_id, bill_number, internal_number, status, bill_date, due_date,
         subtotal, discount, discount_type, taxable_total, cgst_total, sgst_total, igst_total, tax_total, total
       ) VALUES ($1, $2, 'VB-1', 'BILL-D1', 'open', $3::date, $4::date, 400, 0, 'flat', 400, 0, 0, 0, 0, 400)`,
      [ownerA.id, vendorId, asOfDate, dueSoonDt]
    );
  });

  afterAll(async () => {
    await withTransaction(async (client) => {
      await client.query(`SET LOCAL app.tenant_purge = 'on'`);
      for (const u of [ownerA, ownerB, accountantA, staffA, cashierA]) {
        if (!u?.id) continue;
        await client.query(`DELETE FROM accounting_audit_log WHERE user_id = $1`, [u.id]);
        await client.query(`DELETE FROM store_orders WHERE user_id = $1`, [u.id]);
        await client.query(`DELETE FROM accounting_payments WHERE user_id = $1`, [u.id]);
        await client.query(`DELETE FROM accounting_bills WHERE user_id = $1`, [u.id]);
        await client.query(`DELETE FROM accounting_invoices WHERE user_id = $1`, [u.id]);
        await client.query(`DELETE FROM accounting_pos_sessions WHERE user_id = $1`, [u.id]);
        await client.query(`DELETE FROM accounting_stock_movements WHERE user_id = $1`, [u.id]);
        await client.query(`DELETE FROM accounting_ledger_entries WHERE user_id = $1`, [u.id]);
        await client.query(
          `DELETE FROM accounting_business_members WHERE member_user_id = $1 OR business_id = $1`,
          [u.id]
        );
        await client.query(`DELETE FROM auth_users WHERE id = $1`, [u.id]);
      }
    });
  });

  it("computes exact dashboard numbers, matches integrity block, and leaves books untouched", async () => {
    const tbBefore = await getTrialBalanceFromLedger(ownerA.id, { asOf: asOfDate });
    const ledBefore = Number(
      (await query<{ c: string }>(`SELECT count(*)::text AS c FROM accounting_ledger_entries WHERE user_id = $1`, [ownerA.id])).rows[0].c
    );

    const dash = (await getOwnerDashboard(ownerA.id, "owner", ownerA.id, {
      period: "today",
      asOf: asOfDate,
      bypassCache: true,
    })) as Record<string, unknown>;

    console.log("OWNER_DASHBOARD_JSON", JSON.stringify(dash));

    // Hand-computed totals: 500 (web) + 300 (store) + 500 (pos) = 1300.00; draft 999 excluded
    const sales = dash.sales as {
      total: string;
      count: number;
      bySource: { counter: string; onlineStore: string; invoicesOther: string };
    };
    expect(sales.total).toBe("1300.00");
    expect(sales.count).toBe(3);
    expect(sales.bySource.counter).toBe("500.00");
    expect(sales.bySource.onlineStore).toBe("300.00");
    expect(sales.bySource.invoicesOther).toBe("500.00");

    // Integrity block matches 100%
    const integrity = dash.integrity as {
      salesMatches: boolean;
      receivablesMatches: boolean;
      cashAndBankMatches: boolean;
      allMatch: boolean;
    };
    expect(integrity.salesMatches).toBe(true);
    expect(integrity.receivablesMatches).toBe(true);
    expect(integrity.cashAndBankMatches).toBe(true);
    expect(integrity.allMatch).toBe(true);

    // Low stock includes both Reorder Widget (3 <= 5) and Zero Sold Item (0 <= 0 sold today)
    const lowStock = dash.lowStock as Array<{ name: string }>;
    expect(lowStock.map((x) => x.name)).toContain("Reorder Widget");
    expect(lowStock.map((x) => x.name)).toContain("Zero Sold Item");

    // Attention & Payables
    const attention = dash.attention as { newStoreOrders: number };
    expect(attention.newStoreOrders).toBe(1);
    const payables = dash.payables as { billsDue7Days: { count: number; amount: string } };
    expect(payables.billsDue7Days).toEqual({ count: 1, amount: "400.00" });

    // Read-only invariant
    const tbAfter = await getTrialBalanceFromLedger(ownerA.id, { asOf: asOfDate });
    const ledAfter = Number(
      (await query<{ c: string }>(`SELECT count(*)::text AS c FROM accounting_ledger_entries WHERE user_id = $1`, [ownerA.id])).rows[0].c
    );
    console.log("DASHBOARD_READONLY_INVARIANT", {
      tbBefore: tbBefore.totals,
      tbAfter: tbAfter.totals,
      ledBefore,
      ledAfter,
    });
    expect(tbAfter.totals).toEqual(tbBefore.totals);
    expect(ledAfter).toBe(ledBefore);
  });

  it("enforces role-aware payloads and HTTP 401/400/200", async () => {
    // Unauthenticated -> 401
    mockActorId = null;
    mockCookieBusinessId = null;
    expect((await getDashboardRoute(reqFor("/api/accounting/dashboard"))).status).toBe(401);

    // Bad period -> 400
    mockActorId = ownerA.id;
    mockCookieBusinessId = ownerA.id;
    expect((await getDashboardRoute(reqFor("/api/accounting/dashboard?period=bad"))).status).toBe(400);

    // Owner & Accountant get grossProfit and money
    const ownRes = await getDashboardRoute(reqFor("/api/accounting/dashboard?period=today"));
    expect(ownRes.status).toBe(200);
    const ownJson = await ownRes.json();
    expect(ownJson.grossProfit).toBeDefined();
    expect(ownJson.money).toBeDefined();

    mockActorId = accountantA.id;
    const accRes = await getDashboardRoute(reqFor("/api/accounting/dashboard?period=today"));
    expect(accRes.status).toBe(200);
    const accJson = await accRes.json();
    expect(accJson.grossProfit).toBeDefined();

    // Staff gets NO grossProfit and NO money
    mockActorId = staffA.id;
    const staffRes = await getDashboardRoute(reqFor("/api/accounting/dashboard?period=today"));
    expect(staffRes.status).toBe(200);
    const staffJson = await staffRes.json();
    expect(staffJson.grossProfit).toBeUndefined();
    expect(staffJson.money).toBeUndefined();
    expect(staffJson.sales).toBeDefined();

    // Cashier gets ONLY session
    mockActorId = cashierA.id;
    const cashRes = await getDashboardRoute(reqFor("/api/accounting/dashboard?period=today"));
    expect(cashRes.status).toBe(200);
    const cashJson = await cashRes.json();
    expect(cashJson.role).toBe("cashier");
    expect(cashJson.session.salesCount).toBe(1);
    expect(cashJson.grossProfit).toBeUndefined();
    expect(cashJson.sales).toBeUndefined();

    // Other business never leaks ownerA's data
    mockActorId = ownerB.id;
    mockCookieBusinessId = ownerB.id;
    const bRes = await getDashboardRoute(reqFor("/api/accounting/dashboard?period=today"));
    expect(bRes.status).toBe(200);
    expect((await bRes.json()).sales.count).toBe(0);
  });
});
