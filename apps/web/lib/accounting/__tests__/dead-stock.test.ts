import crypto from "crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({
  auth: async () => null,
  normalizeUserRole: (r: unknown) =>
    r === "accountant" || r === "staff" || r === "cashier" ? r : "owner",
}));

import { query } from "@/lib/db";
import { ensureDefaultAccounts } from "@/lib/accounting/chart";
import { getDeadStockReport } from "@/lib/accounting/reports";

const RUN_DB = process.env.RUN_DB_TESTS === "1";

describe.skipIf(!RUN_DB)("Dead Stock / Slow-Moving Inventory Report (DB)", () => {
  let userId = "";

  beforeAll(async () => {
    userId = crypto.randomUUID();
    await query(
      `INSERT INTO auth_users (id, email, name, password_hash, role)
       VALUES ($1, $2, 'DeadStock Owner', 'hash', 'owner')`,
      [userId, `deadstock-${userId.slice(0, 8)}@example.com`]
    );
    await ensureDefaultAccounts(userId);
  });

  it("identifies items unsold for 30+ days with exact locked cash in paise and excludes fast-moving & parent items", async () => {
    // 1. Old item received 75 days ago, never sold (10 pcs @ ₹250.00 = ₹2,500.00 locked)
    const oldRes = await query<{ id: string }>(
      `INSERT INTO accounting_items (
         user_id, name, type, unit, sale_price, average_cost, gst_rate,
         track_stock, stock_qty, sku, bin_location
       ) VALUES ($1, 'Winter Jacket', 'product', 'pcs', 999, 250, 12, true, 10, 'JKT-OLD', 'A1-B')
       RETURNING id`,
      [userId]
    );
    await query(
      `INSERT INTO accounting_stock_movements (
         user_id, item_id, qty_change, value_paise, unit_cost_paise, source_type, movement_date
       ) VALUES ($1, $2, 10, 250000, 25000, 'opening', (CURRENT_DATE - INTERVAL '75 days')::date)`,
      [userId, oldRes.rows[0].id]
    );

    // 2. Fast item sold 5 days ago (must NOT appear in 30+ days dead stock)
    const fastRes = await query<{ id: string }>(
      `INSERT INTO accounting_items (
         user_id, name, type, unit, sale_price, average_cost, gst_rate,
         track_stock, stock_qty, sku
       ) VALUES ($1, 'Fast Tee', 'product', 'pcs', 499, 200, 5, true, 5, 'TEE-FAST')
       RETURNING id`,
      [userId]
    );
    await query(
      `INSERT INTO accounting_stock_movements (
         user_id, item_id, qty_change, value_paise, unit_cost_paise, source_type, movement_date
       ) VALUES
       ($1, $2, 10, 200000, 20000, 'opening', (CURRENT_DATE - INTERVAL '60 days')::date),
       ($1, $2, -5, 100000, 20000, 'invoice', (CURRENT_DATE - INTERVAL '5 days')::date)`,
      [userId, fastRes.rows[0].id]
    );

    // 3. Variant parent (must never appear)
    await query(
      `INSERT INTO accounting_items (
         user_id, name, type, unit, sale_price, gst_rate, track_stock, stock_qty, is_variant_parent
       ) VALUES ($1, 'Parent Container', 'product', 'pcs', 500, 5, false, 0, true)`,
      [userId]
    );

    const report = await getDeadStockReport(userId, { minDays: 30 });
    expect(report.totalItems).toBe(1);
    expect(report.rows[0].name).toBe("Winter Jacket");
    expect(report.rows[0].sku).toBe("JKT-OLD");
    expect(report.rows[0].daysUnsold).toBeGreaterThanOrEqual(75);
    expect(report.rows[0].lockedValuePaise).toBe(250000);
    expect(report.totalLockedValue).toBe("2500.00");
  });
});
