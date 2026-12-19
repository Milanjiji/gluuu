import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

let mockActorId: string | null = null;
let mockCookieBusinessId: string | null = null;

vi.mock("@/auth", () => ({
  auth: async () => (mockActorId ? { user: { id: mockActorId } } : null),
  normalizeUserRole: () => "owner",
}));

import { query, withTransaction } from "@/lib/db";
import { ensureDefaultAccounts, getAccountBySystemKey } from "@/lib/accounting/chart";
import { getTrialBalanceFromLedger, postEntry } from "@/lib/accounting/ledger";
import { getPartyBalances } from "@/lib/accounting/reports";
import { addMember } from "@/lib/accounting/team";
import { SYSTEM_AUDIT_CONTEXT } from "@/lib/accounting/audit";
import { createAccountingItem } from "@/lib/accounting/items";
import {
  confirmStoreOrder,
  createInvoiceFromStoreOrder,
  placePublicStoreOrder,
} from "@/lib/store/store-orders";

import { PUT as putStoreSettingsRoute } from "@/app/api/store/settings/route";
import { POST as postPublicOrderRoute } from "@/app/api/public/store/[slug]/orders/route";
import { GET as getPublicOrderStatusRoute } from "@/app/api/public/store/[slug]/orders/[token]/route";
import { GET as getStoreOrdersRoute } from "@/app/api/store/orders/route";
import { GET as getStoreOrderDetailRoute } from "@/app/api/store/orders/[orderId]/route";
import { POST as postConfirmOrderRoute } from "@/app/api/store/orders/[orderId]/confirm/route";
import { POST as postRejectOrderRoute } from "@/app/api/store/orders/[orderId]/reject/route";
import { POST as postCancelOrderRoute } from "@/app/api/store/orders/[orderId]/cancel/route";
import { POST as postInvoiceOrderRoute } from "@/app/api/store/orders/[orderId]/invoice/route";

const runDb = process.env.RUN_DB_TESTS === "1";

function reqFor(
  url: string,
  opts: { method?: string; body?: unknown; ip?: string } = {}
): Request {
  const headers: Record<string, string> = {};
  if (mockCookieBusinessId) headers["cookie"] = `active_business=${mockCookieBusinessId}`;
  if (opts.ip) headers["x-forwarded-for"] = opts.ip;
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  return new Request(`http://localhost${url}`, {
    method: opts.method || "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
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

async function snapshotBooks(userId: string) {
  const today = new Date().toISOString().slice(0, 10);
  const tb = await getTrialBalanceFromLedger(userId, { asOf: today });
  const ledCount = Number(
    (
      await query<{ c: string }>(
        `SELECT count(*)::text AS c FROM accounting_ledger_entries WHERE user_id = $1`,
        [userId]
      )
    ).rows[0].c
  );
  const stock = (
    await query<{ id: string; stock_qty: string }>(
      `SELECT id, stock_qty::text FROM accounting_items WHERE user_id = $1 ORDER BY id`,
      [userId]
    )
  ).rows;
  const ar = await getPartyBalances(userId, { side: "receivable", asOf: today });
  return {
    tbTotals: tb.totals,
    balanced: tb.balanced,
    ledCount,
    stock,
    arTotal: ar.total,
  };
}

describe.skipIf(!runDb)("Store 3 Online Orders DB, HTTP, Accounting & Security", () => {
  let ownerA: { id: string; email: string; name: string };
  let ownerB: { id: string; email: string; name: string };
  let staffA: { id: string; email: string; name: string };

  let slugA = "";
  let visibleItemId = "";
  let hiddenItemId = "";
  let inactiveItemId = "";
  let otherBizItemId = "";

  let order1Id = "";
  let order1Token = "";
  let order2Id = "";
  let order3Id = "";

  const testIp1 = `198.51.100.${Math.floor(Math.random() * 200) + 10}`;
  const testIp2 = `198.51.101.${Math.floor(Math.random() * 200) + 10}`;

  beforeAll(async () => {
    await query(`DELETE FROM auth_rate_limits WHERE key LIKE 'store_order:%'`);
    ownerA = await createBizUser("Store3 Owner A", "s3-owner-a");
    ownerB = await createBizUser("Store3 Owner B", "s3-owner-b");
    staffA = await createBizUser("Store3 Staff A", "s3-staff-a");

    await addMember(ownerA.id, staffA.id, "staff", SYSTEM_AUDIT_CONTEXT);

    // Seed initial capital entry so TB is non-empty
    const cashAcc = await getAccountBySystemKey(ownerA.id, "cash");
    const capAcc = await getAccountBySystemKey(ownerA.id, "owner_capital");
    await withTransaction((client) =>
      postEntry(client, {
        userId: ownerA.id,
        entryDate: "2026-08-01",
        narration: "Opening Capital",
        sourceType: "opening_balance",
        createdBy: ownerA.id,
        lines: [
          { accountId: cashAcc!.id, debitPaise: 500000, creditPaise: 0 },
          { accountId: capAcc!.id, debitPaise: 0, creditPaise: 500000 },
        ],
      })
    );

    slugA = `store3-${crypto.randomUUID().slice(0, 8)}`;
    mockActorId = ownerA.id;
    mockCookieBusinessId = ownerA.id;

    const sRes = await putStoreSettingsRoute(
      reqFor("/api/store/settings", {
        method: "PUT",
        body: {
          store_name: "Store 3 Mart",
          slug: slugA,
          is_published: true,
          hero_title: "Order Online",
          primary_button_label: "Shop",
          secondary_button_label: "WhatsApp",
          products_heading: "Products",
          orders_enabled: true,
          cod_enabled: true,
          upi_enabled: true,
          upi_id: "mart@okicici",
          payment_instructions: "Pay via UPI and share UTR",
          min_order_paise: 10000, // ₹100 min order
          order_note: "Delivered within 24 hours.",
        },
      })
    );
    expect(sRes.status).toBe(200);

    // Items for Owner A (use shared createAccountingItem so opening stock movement & valuation exist)
    const visCreated = await createAccountingItem({
      userId: ownerA.id,
      actorId: ownerA.id,
      audit: SYSTEM_AUDIT_CONTEXT,
      data: {
        name: "Brass Lamp",
        type: "product",
        unit: "pcs",
        sale_price: 250,
        purchase_price: 120,
        gst_rate: 0,
        track_stock: true,
        stock_qty: 5,
        opening_unit_cost: 120,
        is_active: true,
        show_in_store: true,
      },
    });
    visibleItemId = String((visCreated.item as unknown as { id: string }).id);

    hiddenItemId = (
      await query<{ id: string }>(
        `INSERT INTO accounting_items
           (user_id, name, type, unit, sale_price, gst_rate, track_stock, stock_qty, is_active, show_in_store)
         VALUES ($1, 'Hidden Item', 'product', 'pcs', 200.00, 0, false, 0, true, false)
         RETURNING id`,
        [ownerA.id]
      )
    ).rows[0].id;

    inactiveItemId = (
      await query<{ id: string }>(
        `INSERT INTO accounting_items
           (user_id, name, type, unit, sale_price, gst_rate, track_stock, stock_qty, is_active, show_in_store)
         VALUES ($1, 'Inactive Item', 'product', 'pcs', 200.00, 0, false, 0, false, true)
         RETURNING id`,
        [ownerA.id]
      )
    ).rows[0].id;

    otherBizItemId = (
      await query<{ id: string }>(
        `INSERT INTO accounting_items
           (user_id, name, type, unit, sale_price, gst_rate, track_stock, stock_qty, is_active, show_in_store)
         VALUES ($1, 'Other Biz Item', 'product', 'pcs', 200.00, 0, false, 0, true, true)
         RETURNING id`,
        [ownerB.id]
      )
    ).rows[0].id;
  });

  afterAll(async () => {
    await query(`DELETE FROM auth_rate_limits WHERE key LIKE 'store_order:%'`);
    await withTransaction(async (client) => {
      await client.query(`SET LOCAL app.tenant_purge = 'on'`);
      for (const u of [ownerA, ownerB, staffA]) {
        if (!u?.id) continue;
        await client.query(`DELETE FROM accounting_audit_log WHERE user_id = $1`, [u.id]);
        await client.query(`DELETE FROM store_orders WHERE user_id = $1`, [u.id]);
        await client.query(`DELETE FROM accounting_invoices WHERE user_id = $1`, [u.id]);
        await client.query(`DELETE FROM accounting_sales_orders WHERE user_id = $1`, [u.id]);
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

  it("ignores tampered price/name, rejects hidden/inactive/other-biz/low-stock/min-order, and preserves books", async () => {
    const booksBefore = await snapshotBooks(ownerA.id);

    // Hidden item rejected
    const rHidden = await postPublicOrderRoute(
      reqFor(`/api/public/store/${slugA}/orders`, {
        method: "POST",
        ip: testIp1,
        body: {
          customer_name: "Shopper",
          customer_phone: "9876543201",
          shipping_address: "12 MG Road",
          payment_method: "cod",
          items: [{ item_id: hiddenItemId, quantity: 1 }],
        },
      }),
      { params: Promise.resolve({ slug: slugA }) }
    );
    expect(rHidden.status).toBe(400);

    // Inactive item rejected
    const rInactive = await postPublicOrderRoute(
      reqFor(`/api/public/store/${slugA}/orders`, {
        method: "POST",
        ip: testIp1,
        body: {
          customer_name: "Shopper",
          customer_phone: "9876543202",
          shipping_address: "12 MG Road",
          payment_method: "cod",
          items: [{ item_id: inactiveItemId, quantity: 1 }],
        },
      }),
      { params: Promise.resolve({ slug: slugA }) }
    );
    expect(rInactive.status).toBe(400);

    // Other business item rejected
    const rOther = await postPublicOrderRoute(
      reqFor(`/api/public/store/${slugA}/orders`, {
        method: "POST",
        ip: testIp1,
        body: {
          customer_name: "Shopper",
          customer_phone: "9876543203",
          shipping_address: "12 MG Road",
          payment_method: "cod",
          items: [{ item_id: otherBizItemId, quantity: 1 }],
        },
      }),
      { params: Promise.resolve({ slug: slugA }) }
    );
    expect(rOther.status).toBe(400);

    // Low stock rejected (only 5 left, asking 8)
    const rLowStock = await postPublicOrderRoute(
      reqFor(`/api/public/store/${slugA}/orders`, {
        method: "POST",
        ip: testIp1,
        body: {
          customer_name: "Shopper",
          customer_phone: "9876543204",
          shipping_address: "12 MG Road",
          payment_method: "cod",
          items: [{ item_id: visibleItemId, quantity: 8 }],
        },
      }),
      { params: Promise.resolve({ slug: slugA }) }
    );
    expect(rLowStock.status).toBe(400);
    const lowJson = await rLowStock.json();
    expect(lowJson.error).toContain("Only 5 left of Brass Lamp");

    // Below min order (raise min_order_paise temporarily or test 0 qty -> wait: item is 250, so set min_order_paise to 30000 temporarily)
    await query(`UPDATE store_settings SET min_order_paise = 30000 WHERE user_id = $1`, [ownerA.id]);
    const rMin = await postPublicOrderRoute(
      reqFor(`/api/public/store/${slugA}/orders`, {
        method: "POST",
        ip: testIp2,
        body: {
          customer_name: "Shopper",
          customer_phone: "9876543212",
          shipping_address: "12 MG Road",
          payment_method: "cod",
          items: [{ item_id: visibleItemId, quantity: 1 }],
        },
      }),
      { params: Promise.resolve({ slug: slugA }) }
    );
    expect(rMin.status).toBe(400);
    await query(`UPDATE store_settings SET min_order_paise = 10000 WHERE user_id = $1`, [ownerA.id]);

    // Valid order with client-tampered price & name ignored
    const rOk = await postPublicOrderRoute(
      reqFor(`/api/public/store/${slugA}/orders`, {
        method: "POST",
        ip: testIp2,
        body: {
          customer_name: "Asha Rao",
          customer_phone: "9876543210",
          shipping_address: "45 Indiranagar",
          city: "Bengaluru",
          pincode: "560038",
          payment_method: "upi",
          items: [{ item_id: visibleItemId, quantity: 2, unit_price: 1, name: "Hacked" }],
        },
      }),
      { params: Promise.resolve({ slug: slugA }) }
    );
    expect(rOk.status).toBe(201);
    const okData = await rOk.json();
    expect(okData.orderNumber).toBe("WEB-1");
    expect(okData.totalPaise).toBe(50000); // 2 * 250.00 = ₹500.00
    expect(okData.upiId).toBe("mart@okicici");
    order1Token = okData.publicToken;

    const listRes = await query<{ id: string }>(
      `SELECT id FROM store_orders WHERE user_id = $1 AND order_number = 'WEB-1'`,
      [ownerA.id]
    );
    order1Id = listRes.rows[0].id;

    const booksAfterPlace = await snapshotBooks(ownerA.id);
    console.log("STORE3_BOOKS_BEFORE_AFTER_PLACE", { before: booksBefore, after: booksAfterPlace });
    expect(booksAfterPlace).toEqual(booksBefore);
  });

  it("drops honeypot silently and enforces public order status isolation (404 on wrong token)", async () => {
    const countBefore = Number(
      (await query<{ c: string }>(`SELECT count(*)::text AS c FROM store_orders WHERE user_id = $1`, [ownerA.id]))
        .rows[0].c
    );

    const hpRes = await postPublicOrderRoute(
      reqFor(`/api/public/store/${slugA}/orders`, {
        method: "POST",
        ip: testIp2,
        body: {
          customer_name: "Bot",
          customer_phone: "9876543299",
          shipping_address: "Spam St",
          payment_method: "cod",
          items: [{ item_id: visibleItemId, quantity: 1 }],
          website: "http://spam.example",
        },
      }),
      { params: Promise.resolve({ slug: slugA }) }
    );
    expect(hpRes.status).toBe(201);

    const countAfter = Number(
      (await query<{ c: string }>(`SELECT count(*)::text AS c FROM store_orders WHERE user_id = $1`, [ownerA.id]))
        .rows[0].c
    );
    expect(countAfter).toBe(countBefore);

    // Public status returns only that order
    const statusOk = await getPublicOrderStatusRoute(
      reqFor(`/api/public/store/${slugA}/orders/${order1Token}`),
      { params: Promise.resolve({ slug: slugA, token: order1Token }) }
    );
    expect(statusOk.status).toBe(200);
    const statusData = await statusOk.json();
    expect(statusData.order.orderNumber).toBe("WEB-1");
    expect(JSON.stringify(statusData.order)).not.toContain("sales_order_id");

    // Wrong token -> 404
    const statusWrong = await getPublicOrderStatusRoute(
      reqFor(`/api/public/store/${slugA}/orders/wrong-token-123456789012345678`),
      { params: Promise.resolve({ slug: slugA, token: "wrong-token-123456789012345678" }) }
    );
    expect(statusWrong.status).toBe(404);
  });

  it("confirms order (creating customer & sales order, reusing customer on same phone) without touching books", async () => {
    const booksBefore = await snapshotBooks(ownerA.id);
    mockActorId = ownerA.id;
    mockCookieBusinessId = ownerA.id;

    const conf1 = await postConfirmOrderRoute(
      reqFor(`/api/store/orders/${order1Id}/confirm`, { method: "POST" }),
      { params: Promise.resolve({ orderId: order1Id }) }
    );
    expect(conf1.status).toBe(200);
    const confData = await conf1.json();
    expect(confData.order.status).toBe("confirmed");
    expect(confData.order.sales_order_id).toBeTruthy();
    expect(confData.order.contact_id).toBeTruthy();

    const booksAfterConfirm = await snapshotBooks(ownerA.id);
    console.log("STORE3_BOOKS_AFTER_CONFIRM", { before: booksBefore, after: booksAfterConfirm });
    expect(booksAfterConfirm).toEqual(booksBefore);

    // Second order with same phone in different formatting reuses existing contact
    const r2 = await placePublicStoreOrder({
      slug: slugA,
      customer_name: "Asha Rao",
      customer_phone: "+91 98765 43210",
      shipping_address: "45 Indiranagar",
      payment_method: "cod",
      items: [{ item_id: visibleItemId, quantity: 1 }],
    });
    order2Id = r2.orderId;
    const conf2 = await confirmStoreOrder(ownerA.id, SYSTEM_AUDIT_CONTEXT, order2Id);
    expect(conf2.contact_id).toBe(confData.order.contact_id);
  });

  it("blocks invoice on lock date (409), then creates invoice posting ledger & reducing stock", async () => {
    mockActorId = ownerA.id;
    mockCookieBusinessId = ownerA.id;

    const today = new Date().toISOString().slice(0, 10);
    // Set lock_date = today -> blocked with 409
    await query(`UPDATE accounting_settings SET lock_date = $2 WHERE user_id = $1`, [ownerA.id, today]);
    const lockedRes = await postInvoiceOrderRoute(
      reqFor(`/api/store/orders/${order1Id}/invoice`, {
        method: "POST",
        body: { issue_date: today },
      }),
      { params: Promise.resolve({ orderId: order1Id }) }
    );
    expect(lockedRes.status).toBe(409);

    // Clear lock_date -> invoice succeeds, ledger lines & stock updated
    await query(`UPDATE accounting_settings SET lock_date = NULL WHERE user_id = $1`, [ownerA.id]);
    const invRes = await postInvoiceOrderRoute(
      reqFor(`/api/store/orders/${order1Id}/invoice`, {
        method: "POST",
        body: { issue_date: today },
      }),
      { params: Promise.resolve({ orderId: order1Id }) }
    );
    expect(invRes.status).toBe(200);
    const invData = await invRes.json();
    expect(invData.order.status).toBe("invoiced");
    expect(invData.order.invoice_id).toBeTruthy();

    const invRow = await query<{ total: string }>(
      `SELECT total::text FROM accounting_invoices WHERE id = $1`,
      [invData.order.invoice_id]
    );
    expect(Number(invRow.rows[0].total)).toBe(500);

    const ledgerLines = (
      await query<{ account_name: string; debit_paise: string; credit_paise: string }>(
        `SELECT a.name AS account_name, ll.debit_paise::text, ll.credit_paise::text
         FROM accounting_ledger_lines ll
         JOIN accounting_ledger_entries le ON le.id = ll.entry_id
         JOIN accounting_accounts a ON a.id = ll.account_id
         WHERE le.user_id = $1 AND le.source_id = $2`,
        [ownerA.id, invData.order.invoice_id]
      )
    ).rows;
    const itemStockAfter = (
      await query<{ stock_qty: string }>(`SELECT stock_qty::text FROM accounting_items WHERE id = $1`, [
        visibleItemId,
      ])
    ).rows[0].stock_qty;

    console.log("STORE3_INVOICE_POSTING", { ledgerLines, itemStockAfter });
    expect(ledgerLines.length).toBeGreaterThanOrEqual(2);
    expect(Number(itemStockAfter)).toBe(3); // 5 - 2 = 3
  });

  it("rejects and cancels orders without touching the books", async () => {
    mockActorId = ownerA.id;
    mockCookieBusinessId = ownerA.id;
    const booksBefore = await snapshotBooks(ownerA.id);

    // Cancel confirmed order2 (sales order has no invoice yet)
    const cancelRes = await postCancelOrderRoute(
      reqFor(`/api/store/orders/${order2Id}/cancel`, { method: "POST" }),
      { params: Promise.resolve({ orderId: order2Id }) }
    );
    expect(cancelRes.status).toBe(200);
    expect((await cancelRes.json()).order.status).toBe("cancelled");

    // Place order3 and reject it
    const r3 = await placePublicStoreOrder({
      slug: slugA,
      customer_name: "Reject Test",
      customer_phone: "9876543215",
      shipping_address: "10 Park St",
      payment_method: "cod",
      items: [{ item_id: visibleItemId, quantity: 1 }],
    });
    order3Id = r3.orderId;

    const rejRes = await postRejectOrderRoute(
      reqFor(`/api/store/orders/${order3Id}/reject`, {
        method: "POST",
        body: { reason: "Out of delivery zone" },
      }),
      { params: Promise.resolve({ orderId: order3Id }) }
    );
    expect(rejRes.status).toBe(200);
    expect((await rejRes.json()).order.status).toBe("rejected");

    const booksAfter = await snapshotBooks(ownerA.id);
    console.log("STORE3_BOOKS_AFTER_REJECT_CANCEL", { before: booksBefore, after: booksAfter });
    expect(booksAfter).toEqual(booksBefore);
  });

  it("rolls back completely on forced late failure during place, confirm, and create-invoice", async () => {
    const countsSnap = async () =>
      (
        await query<{
          orders: number;
          sales_orders: number;
          invoices: number;
          ledger: number;
          audits: number;
        }>(
          `SELECT
             (SELECT count(*)::int FROM store_orders WHERE user_id = $1) AS orders,
             (SELECT count(*)::int FROM accounting_sales_orders WHERE user_id = $1) AS sales_orders,
             (SELECT count(*)::int FROM accounting_invoices WHERE user_id = $1) AS invoices,
             (SELECT count(*)::int FROM accounting_ledger_entries WHERE user_id = $1) AS ledger,
             (SELECT count(*)::int FROM accounting_audit_log WHERE user_id = $1) AS audits`,
          [ownerA.id]
        )
      ).rows[0];

    const c0 = await countsSnap();
    await expect(
      placePublicStoreOrder({
        slug: slugA,
        customer_name: "Rollback Place",
        customer_phone: "9876543222",
        shipping_address: "Rollback Rd",
        payment_method: "cod",
        items: [{ item_id: visibleItemId, quantity: 1 }],
        afterWriteHook: async () => {
          throw new Error("FORCED_PLACE_FAIL");
        },
      })
    ).rejects.toThrow("FORCED_PLACE_FAIL");
    const c1 = await countsSnap();
    expect(c1).toEqual(c0);

    // Place a real order4, then fail during confirm and during create-invoice
    const r4 = await placePublicStoreOrder({
      slug: slugA,
      customer_name: "Rollback Confirm",
      customer_phone: "9876543223",
      shipping_address: "Rollback Rd",
      payment_method: "cod",
      items: [{ item_id: visibleItemId, quantity: 1 }],
    });
    const cBeforeConf = await countsSnap();
    await expect(
      confirmStoreOrder(ownerA.id, SYSTEM_AUDIT_CONTEXT, r4.orderId, {
        afterWriteHook: async () => {
          throw new Error("FORCED_CONFIRM_FAIL");
        },
      })
    ).rejects.toThrow("FORCED_CONFIRM_FAIL");
    const cAfterConf = await countsSnap();
    expect(cAfterConf).toEqual(cBeforeConf);

    await confirmStoreOrder(ownerA.id, SYSTEM_AUDIT_CONTEXT, r4.orderId);
    const cBeforeInv = await countsSnap();
    await expect(
      createInvoiceFromStoreOrder(ownerA.id, SYSTEM_AUDIT_CONTEXT, r4.orderId, {
        afterWriteHook: async () => {
          throw new Error("FORCED_INVOICE_FAIL");
        },
      })
    ).rejects.toThrow("FORCED_INVOICE_FAIL");
    const cAfterInv = await countsSnap();
    expect(cAfterInv).toEqual(cBeforeInv);

    console.log("STORE3_ROLLBACK_COUNTS", {
      placeBefore: c0,
      placeAfter: c1,
      confirmBefore: cBeforeConf,
      confirmAfter: cAfterConf,
      invoiceBefore: cBeforeInv,
      invoiceAfter: cAfterInv,
    });
  });

  it("enforces IP rate limit (429 on 6th order), RBAC (401/403), cross-business 404, and audit logs", async () => {
    // Rate limit test on a fresh IP
    const rlIp = `203.0.113.${Math.floor(Math.random() * 200) + 10}`;
    for (let i = 0; i < 5; i++) {
      // Send invalid item_id? No, valid or invalid after incrementRateLimit triggers counter!
      const res = await postPublicOrderRoute(
        reqFor(`/api/public/store/${slugA}/orders`, {
          method: "POST",
          ip: rlIp,
          body: {
            customer_name: "Rate Limiter",
            customer_phone: `980000001${i}`,
            shipping_address: "Test St",
            payment_method: "cod",
            items: [{ item_id: hiddenItemId, quantity: 1 }],
          },
        }),
        { params: Promise.resolve({ slug: slugA }) }
      );
      expect(res.status).toBe(400);
    }
    const r6 = await postPublicOrderRoute(
      reqFor(`/api/public/store/${slugA}/orders`, {
        method: "POST",
        ip: rlIp,
        body: {
          customer_name: "Rate Limiter",
          customer_phone: "9800000099",
          shipping_address: "Test St",
          payment_method: "cod",
          items: [{ item_id: visibleItemId, quantity: 1 }],
        },
      }),
      { params: Promise.resolve({ slug: slugA }) }
    );
    expect(r6.status).toBe(429);

    // Unauthenticated -> 401
    mockActorId = null;
    mockCookieBusinessId = null;
    expect((await getStoreOrdersRoute(reqFor("/api/store/orders"))).status).toBe(401);

    // Staff -> 200 on read, 403 on write
    mockActorId = staffA.id;
    mockCookieBusinessId = ownerA.id;
    expect((await getStoreOrdersRoute(reqFor("/api/store/orders"))).status).toBe(200);
    expect(
      (
        await getStoreOrderDetailRoute(reqFor(`/api/store/orders/${order1Id}`), {
          params: Promise.resolve({ orderId: order1Id }),
        })
      ).status
    ).toBe(200);
    expect(
      (
        await postConfirmOrderRoute(
          reqFor(`/api/store/orders/${order1Id}/confirm`, { method: "POST" }),
          { params: Promise.resolve({ orderId: order1Id }) }
        )
      ).status
    ).toBe(403);
    expect(
      (
        await postRejectOrderRoute(
          reqFor(`/api/store/orders/${order1Id}/reject`, { method: "POST", body: { reason: "x" } }),
          { params: Promise.resolve({ orderId: order1Id }) }
        )
      ).status
    ).toBe(403);
    expect(
      (
        await postCancelOrderRoute(
          reqFor(`/api/store/orders/${order1Id}/cancel`, { method: "POST" }),
          { params: Promise.resolve({ orderId: order1Id }) }
        )
      ).status
    ).toBe(403);
    expect(
      (
        await postInvoiceOrderRoute(
          reqFor(`/api/store/orders/${order1Id}/invoice`, { method: "POST" }),
          { params: Promise.resolve({ orderId: order1Id }) }
        )
      ).status
    ).toBe(403);

    // Other business -> 404
    mockActorId = ownerB.id;
    mockCookieBusinessId = ownerB.id;
    expect(
      (
        await getStoreOrderDetailRoute(reqFor(`/api/store/orders/${order1Id}`), {
          params: Promise.resolve({ orderId: order1Id }),
        })
      ).status
    ).toBe(404);
    expect(
      (
        await postConfirmOrderRoute(
          reqFor(`/api/store/orders/${order1Id}/confirm`, { method: "POST" }),
          { params: Promise.resolve({ orderId: order1Id }) }
        )
      ).status
    ).toBe(404);

    // Audit rows exist and asserted by name
    const aud = await query<{ action: string }>(
      `SELECT DISTINCT action
       FROM accounting_audit_log
       WHERE user_id = $1
         AND action IN (
           'store_order.place',
           'store_order.confirm',
           'store_order.invoice',
           'store_order.reject',
           'store_order.cancel'
         )`,
      [ownerA.id]
    );
    const actions = new Set(aud.rows.map((r) => r.action));
    expect(actions.has("store_order.place")).toBe(true);
    expect(actions.has("store_order.confirm")).toBe(true);
    expect(actions.has("store_order.invoice")).toBe(true);
    expect(actions.has("store_order.reject")).toBe(true);
    expect(actions.has("store_order.cancel")).toBe(true);
    expect(aud.rows.find((r) => r.action === "store_order.place")?.action).toBe("store_order.place");
    expect(aud.rows.find((r) => r.action === "store_order.confirm")?.action).toBe("store_order.confirm");
    expect(aud.rows.find((r) => r.action === "store_order.invoice")?.action).toBe("store_order.invoice");
    expect(aud.rows.find((r) => r.action === "store_order.reject")?.action).toBe("store_order.reject");
    expect(aud.rows.find((r) => r.action === "store_order.cancel")?.action).toBe("store_order.cancel");
  });
});
