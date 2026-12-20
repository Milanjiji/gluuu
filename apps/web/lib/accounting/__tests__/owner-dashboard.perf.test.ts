import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({
  auth: async () => null,
  normalizeUserRole: () => "owner",
}));

import { query, withTransaction } from "@/lib/db";
import { ensureDefaultAccounts } from "@/lib/accounting/chart";
import {
  clearOwnerDashboardCacheForTests,
  getOwnerDashboard,
} from "@/lib/accounting/owner-dashboard";

const runPerf = process.env.RUN_PERF_TESTS === "1";

describe.skipIf(!runPerf)("Owner Dashboard performance (RUN_PERF_TESTS=1 only)", () => {
  let userId = "";

  beforeAll(async () => {
    clearOwnerDashboardCacheForTests();
    const email = `dash-perf-${crypto.randomUUID()}@example.com`;
    const uRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name, email_verified_at)
       VALUES ($1, 'Dash Perf', now()) RETURNING id`,
      [email]
    );
    userId = uRes.rows[0].id;
    await query(
      `INSERT INTO accounting_business_members (business_id, member_user_id, role, added_by)
       VALUES ($1, $1, 'owner', $1) ON CONFLICT DO NOTHING`,
      [userId]
    );
    await ensureDefaultAccounts(userId);

    // Seed 500 customers, 2,000 items, 20,000 invoices
    const cRes = await query<{ id: string }>(
      `INSERT INTO accounting_contacts (user_id, type, name, is_active)
       SELECT $1, 'customer', 'Perf Cust ' || gs::text, true
       FROM generate_series(1, 500) AS gs
       RETURNING id`,
      [userId]
    );
    const contactIds = cRes.rows.map((r) => r.id);

    await query(
      `INSERT INTO accounting_items (user_id, name, type, unit, sale_price, gst_rate, is_active)
       SELECT $1, 'Perf Item ' || gs::text, 'product', 'pcs', 100.00, 18, true
       FROM generate_series(1, 2000) AS gs`,
      [userId]
    );

    await query(
      `INSERT INTO accounting_invoices (
         user_id, contact_id, invoice_number, status, source, issue_date, due_date,
         subtotal, discount, discount_type, tax_total, total
       )
       SELECT $1::uuid,
              ($2::uuid[])[((gs - 1) % 500) + 1],
              'DP-' || gs::text,
              'sent',
              CASE WHEN gs % 3 = 0 THEN 'pos' WHEN gs % 3 = 1 THEN 'store' ELSE 'web' END,
              CURRENT_DATE - ((gs % 90)::int),
              CURRENT_DATE - ((gs % 90)::int),
              100.00, 0, 'flat', 0, 100.00
       FROM generate_series(1, 20000) AS gs`,
      [userId, contactIds]
    );
  }, 60000);

  afterAll(async () => {
    if (!userId) return;
    await withTransaction(async (client) => {
      await client.query(`SET LOCAL app.tenant_purge = 'on'`);
      await client.query(`DELETE FROM accounting_invoices WHERE user_id = $1`, [userId]);
      await client.query(`DELETE FROM accounting_business_members WHERE business_id = $1`, [userId]);
      await client.query(`DELETE FROM auth_users WHERE id = $1`, [userId]);
    });
  });

  it("loads all 4 periods under 1.5s cold and under 300ms cached, with EXPLAIN check", async () => {
    const timings: Record<string, { coldMs: number; cachedMs: number }> = {};

    for (const p of ["today", "7d", "month", "fy"] as const) {
      clearOwnerDashboardCacheForTests();
      const t0 = performance.now();
      await getOwnerDashboard(userId, "owner", userId, { period: p });
      const coldMs = performance.now() - t0;

      const t1 = performance.now();
      await getOwnerDashboard(userId, "owner", userId, { period: p });
      const cachedMs = performance.now() - t1;

      timings[p] = { coldMs: Math.round(coldMs), cachedMs: Math.round(cachedMs) };
      expect(coldMs).toBeLessThan(1500);
      expect(cachedMs).toBeLessThan(300);
    }

    const exp = await query<{ "QUERY PLAN": string }>(
      `EXPLAIN (ANALYZE, BUFFERS)
       SELECT source, COUNT(*)::int, COALESCE(SUM(ROUND((total - tax_total) * 100)::bigint), 0)
       FROM accounting_invoices
       WHERE user_id = $1 AND deleted_at IS NULL AND status IN ('sent', 'partially_paid', 'paid')
         AND issue_date >= CURRENT_DATE - 90 AND issue_date <= CURRENT_DATE
       GROUP BY source`,
      [userId]
    );
    console.log("DASHBOARD_PERF_TIMINGS", timings);
    console.log("DASHBOARD_EXPLAIN", exp.rows.map((r) => r["QUERY PLAN"]).join("\n"));
  }, 60000);
});
