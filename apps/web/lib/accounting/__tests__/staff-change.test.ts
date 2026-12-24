import crypto from "crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({
  auth: async () => null,
  normalizeUserRole: (r: unknown) =>
    r === "accountant" || r === "staff" || r === "cashier" ? r : "owner",
}));

import { query } from "@/lib/db";
import { ensureDefaultAccounts, getAccountBySystemKey, SYSTEM_KEYS } from "@/lib/accounting/chart";
import {
  completePosSale,
  getPosSessionReport,
  listStaffChanges,
  openPosSession,
  settleStaffChange,
} from "@/lib/accounting/pos";
import { getTrialBalance } from "@/lib/accounting/reports";

const RUN_DB = process.env.RUN_DB_TESTS === "1";

describe.skipIf(!RUN_DB)("POS Staff Pocket Change & Reimbursement (DB)", () => {
  let userId = "";
  let itemId = "";
  let sessionId = "";

  beforeAll(async () => {
    userId = crypto.randomUUID();
    await query(
      `INSERT INTO auth_users (id, email, name, password_hash, role)
       VALUES ($1, $2, 'StaffChange Owner', 'hash', 'owner')`,
      [userId, `staffchange-${userId.slice(0, 8)}@example.com`]
    );
    await ensureDefaultAccounts(userId);
    await query(
      `INSERT INTO accounting_settings (user_id, business_name, business_state)
       VALUES ($1, 'Change Test Store', 'Karnataka')
       ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );

    const iRes = await query<{ id: string }>(
      `INSERT INTO accounting_items (
         user_id, name, type, unit, sale_price, gst_rate, track_stock, stock_qty
       ) VALUES ($1, 'Water Bottle', 'product', 'pcs', 100, 0, false, 0)
       RETURNING id`,
      [userId]
    );
    itemId = iRes.rows[0].id;

    const sess = await openPosSession({
      userId,
      actorId: userId,
      audit: null,
      openingCashPaise: 50000, // ₹500 single note
    });
    sessionId = String(sess.id);
  });

  it("tracks staff pocket change in expected cash & payable, then settles back from drawer", async () => {
    // Customer buys ₹100 item with ₹500 note; staff pays ₹400 change from pocket
    await completePosSale({
      userId,
      actorId: userId,
      role: "cashier",
      audit: null,
      input: {
        sessionId,
        lines: [{ itemId, quantity: 1 }],
        payments: [{ method: "cash", amountPaise: 10000 }],
        staffChangePocket: { amountPaise: 40000, staffName: "Rahul" },
      },
    });

    // Expected cash = ₹500 opening + ₹100 sale + ₹400 customer cash kept in drawer = ₹1,000
    const report1 = await getPosSessionReport({
      userId,
      sessionId,
      actorId: userId,
      role: "owner",
    });
    expect(report1?.session.expected_cash_paise).toBe(100000);
    expect(report1?.pendingStaffChangeTotalPaise).toBe(40000);

    const pending = await listStaffChanges(userId, { status: "pending" });
    expect(pending).toHaveLength(1);
    expect(pending[0].staff_name).toBe("Rahul");
    expect(pending[0].amount_paise).toBe(40000);

    // Later in the shift, Rahul takes his ₹400 back from the cash drawer
    await settleStaffChange({
      userId,
      actorId: userId,
      staffChangeId: pending[0].id,
      method: "cash",
      sessionId,
      audit: null,
    });

    // Expected cash drops by ₹400 -> ₹600 (₹500 opening + ₹100 sale)
    const report2 = await getPosSessionReport({
      userId,
      sessionId,
      actorId: userId,
      role: "owner",
    });
    expect(report2?.session.expected_cash_paise).toBe(60000);
    expect(report2?.pendingStaffChangeTotalPaise).toBe(0);

    // Trial balance stays balanced & Staff Change Payable clears to 0
    const tb = await getTrialBalance(userId, {});
    expect(tb.balanced).toBe(true);
    const payableAcct = await getAccountBySystemKey(userId, SYSTEM_KEYS.STAFF_CHANGE_PAYABLE);
    const payableRow = tb.rows.find((r) => r.accountId === payableAcct!.id);
    expect(payableRow?.closingBalancePaise ?? 0).toBe(0);
  });
});
