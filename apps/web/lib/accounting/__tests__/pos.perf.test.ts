import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({
  auth: async () => null,
  normalizeUserRole: () => "owner",
}));
import { query, withTransaction } from "@/lib/db";
import { ensureDefaultAccounts } from "@/lib/accounting/chart";
import { completePosSale, lookupPosItems, openPosSession } from "@/lib/accounting/pos";
import { SYSTEM_AUDIT_CONTEXT } from "@/lib/accounting/audit";

const runPerf = process.env.RUN_PERF_TESTS === "1";

describe.skipIf(!runPerf)("POS performance (RUN_PERF_TESTS=1 only)", () => {
  let userId = "";
  let sessionId = "";
  let sampleItemId = "";

  beforeAll(async () => {
    const email = `pos-perf-${crypto.randomUUID()}@example.com`;
    const uRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name, email_verified_at)
       VALUES ($1, 'POS Perf', now()) RETURNING id`,
      [email]
    );
    userId = uRes.rows[0].id;
    await query(
      `INSERT INTO accounting_business_members (business_id, member_user_id, role, added_by)
       VALUES ($1, $1, 'owner', $1) ON CONFLICT DO NOTHING`,
      [userId]
    );
    await ensureDefaultAccounts(userId);

    const ins = await query<{ id: string }>(
      `INSERT INTO accounting_items (user_id, name, type, unit, sale_price, gst_rate, is_active, barcode)
       SELECT $1,
              'Perf POS Item ' || gs::text,
              'product',
              'pcs',
              100.00,
              18,
              true,
              '200' || LPAD(gs::text, 10, '0')
       FROM generate_series(1, 20000) AS gs
       RETURNING id`,
      [userId]
    );
    sampleItemId = ins.rows[0].id;

    const sess = await openPosSession({
      userId,
      actorId: userId,
      openingCashPaise: 0,
      audit: SYSTEM_AUDIT_CONTEXT,
    });
    sessionId = String(sess.id);
  });

  afterAll(async () => {
    if (!userId) return;
    await withTransaction(async (client) => {
      await client.query(`SET LOCAL app.tenant_purge = 'on'`);
      await client.query(`DELETE FROM accounting_audit_log WHERE user_id = $1`, [userId]);
      await client.query(`DELETE FROM accounting_payments WHERE user_id = $1`, [userId]);
      await client.query(`DELETE FROM accounting_invoices WHERE user_id = $1`, [userId]);
      await client.query(`DELETE FROM accounting_pos_sessions WHERE user_id = $1`, [userId]);
      await client.query(`DELETE FROM accounting_ledger_entries WHERE user_id = $1`, [userId]);
      await client.query(`DELETE FROM accounting_business_members WHERE business_id = $1`, [userId]);
      await client.query(`DELETE FROM auth_users WHERE id = $1`, [userId]);
    });
  });

  it("looks up items over 20,000 rows under 100ms and completes 100 sales under 400ms avg", async () => {
    const t0 = performance.now();
    const res = await lookupPosItems(userId, { barcode: "2000000012345" });
    const lookupMs = performance.now() - t0;
    expect(res).toHaveLength(1);
    expect(lookupMs).toBeLessThan(100);

    const s0 = performance.now();
    for (let i = 0; i < 100; i++) {
      await completePosSale({
        userId,
        actorId: userId,
        role: "owner",
        audit: SYSTEM_AUDIT_CONTEXT,
        input: {
          sessionId,
          lines: [{ itemId: sampleItemId, quantity: 1 }],
          payments: [{ method: "cash", amountPaise: 11800 }],
        },
      });
    }
    const avgSaleMs = (performance.now() - s0) / 100;
    console.log("POS_PERF_RESULTS", { lookupMs, avgSaleMs });
    expect(avgSaleMs).toBeLessThan(400);
  }, 60000);
});
