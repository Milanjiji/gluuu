import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({
  auth: async () => null,
  normalizeUserRole: () => "owner",
}));
import { query, withTransaction } from "@/lib/db";
import { ensureDefaultAccounts } from "@/lib/accounting/chart";
import {
  getSalesOrderDetail,
  getSalesOrderSummary,
  listSalesOrders,
} from "@/lib/accounting/orders";

const runPerf = process.env.RUN_PERF_TESTS === "1";

describe.skipIf(!runPerf)("Orders Performance (20,000 orders across 500 customers)", () => {
  let perfUserId = "";
  let bigOrderId = "";

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      throw new Error("TEST_DATABASE_URL is required for RUN_PERF_TESTS=1");
    }
    const uRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Orders Perf User') RETURNING id`,
      [`orders-perf-${crypto.randomUUID()}@example.com`]
    );
    perfUserId = uRes.rows[0].id;
    await ensureDefaultAccounts(perfUserId);

    const custRes = await query<{ id: string }>(
      `INSERT INTO accounting_contacts (user_id, type, name, is_active)
       SELECT $1::uuid, 'customer', 'Order Perf Cust ' || gs::text, TRUE
       FROM generate_series(1, 500) AS gs
       RETURNING id`,
      [perfUserId]
    );
    const custIds = custRes.rows.map((r) => r.id);

    const ordRes = await query<{ id: string }>(
      `INSERT INTO accounting_sales_orders (
         user_id, contact_id, order_number, status, order_date, total
       )
       SELECT $1::uuid,
              ($2::uuid[])[((gs - 1) % 500) + 1],
              'SO-PERF-' || gs::text,
              CASE WHEN gs % 2 = 0 THEN 'confirmed' ELSE 'draft' END,
              '2026-08-01'::date,
              1000.00
       FROM generate_series(1, 20000) AS gs
       RETURNING id`,
      [perfUserId, custIds]
    );
    bigOrderId = ordRes.rows[0].id;

    // Seed 200 lines on the first order
    await query(
      `INSERT INTO accounting_sales_order_items (
         sales_order_id, description, quantity, unit_price, gst_rate, line_total, sort_order
       )
       SELECT $1::uuid, 'Perf Line ' || gs::text, 2.000, 100.00, 18, 236.00, gs
       FROM generate_series(1, 200) AS gs`,
      [bigOrderId]
    );
  }, 60000);

  afterAll(async () => {
    if (perfUserId) {
      await withTransaction(async (client) => {
        await client.query(`DELETE FROM accounting_sales_orders WHERE user_id = $1`, [perfUserId]);
        await client.query(`DELETE FROM auth_users WHERE id = $1`, [perfUserId]);
      });
    }
  });

  it("lists first page, computes summary, and loads 200-line detail under 1,500 ms", async () => {
    const tList = Date.now();
    const listRes = await listSalesOrders(perfUserId, { page: 1, pageSize: 25 });
    const listMs = Date.now() - tList;
    expect(listRes.orders.length).toBe(25);
    expect(listRes.pagination.total).toBe(20000);

    const tSum = Date.now();
    const sumRes = await getSalesOrderSummary(perfUserId);
    const summaryMs = Date.now() - tSum;
    expect(sumRes.by_status.confirmed.count).toBe(10000);

    const tDet = Date.now();
    const detRes = await getSalesOrderDetail(perfUserId, bigOrderId);
    const detail200Ms = Date.now() - tDet;
    expect(detRes?.lines.length).toBe(200);

    const expList = await query<{ "QUERY PLAN": string }>(
      `EXPLAIN (ANALYZE false)
       SELECT o.id, o.order_number, o.status, o.total
       FROM accounting_sales_orders o
       WHERE o.user_id = $1 AND o.deleted_at IS NULL
       ORDER BY o.order_date DESC, o.created_at DESC
       LIMIT 25`,
      [perfUserId]
    );

    expect(listMs).toBeLessThan(1500);
    expect(summaryMs).toBeLessThan(1500);
    expect(detail200Ms).toBeLessThan(1500);

    console.log("ORDERS_PERF:", JSON.stringify({ listMs, summaryMs, detail200Ms }));
    console.log(
      "ORDERS_EXPLAIN:",
      expList.rows.map((r) => r["QUERY PLAN"]).join(" | ")
    );
  });
});
