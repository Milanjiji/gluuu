import crypto from "crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({
  auth: async () => null,
  normalizeUserRole: (r: unknown) =>
    r === "accountant" || r === "staff" || r === "cashier" ? r : "owner",
}));

import { query } from "@/lib/db";
import { ensureDefaultAccounts } from "@/lib/accounting/chart";
import { hashMpin, verifyMpinHash } from "@/lib/accounting/mpin";
import { completePosSale, openPosSession } from "@/lib/accounting/pos";

const RUN_DB = process.env.RUN_DB_TESTS === "1";

describe("Manager MPIN & POS Price Override", () => {
  it("verifies default 0000 when unset and verifies hashed custom MPIN", () => {
    expect(verifyMpinHash("0000", null)).toBe(true);
    expect(verifyMpinHash("1234", null)).toBe(false);

    const h = hashMpin("4589");
    expect(verifyMpinHash("4589", h)).toBe(true);
    expect(verifyMpinHash("0000", h)).toBe(false);
  });

  describe.skipIf(!RUN_DB)("DB POS override enforcement & audit", () => {
    let userId = "";
    let itemId = "";
    let sessionId = "";

    beforeAll(async () => {
      userId = crypto.randomUUID();
      await query(
        `INSERT INTO auth_users (id, email, name, password_hash, role)
         VALUES ($1, $2, 'MPIN Owner', 'hash', 'owner')`,
        [userId, `mpin-${userId.slice(0, 8)}@example.com`]
      );
      await ensureDefaultAccounts(userId);
      await query(
        `INSERT INTO accounting_settings (user_id, business_name, business_state)
         VALUES ($1, 'MPIN Test Store', 'Karnataka')
         ON CONFLICT (user_id) DO NOTHING`,
        [userId]
      );

      const iRes = await query<{ id: string }>(
        `INSERT INTO accounting_items (
           user_id, name, type, unit, sale_price, gst_rate, track_stock, stock_qty
         ) VALUES ($1, 'Summer Dress', 'product', 'pcs', 999, 0, false, 0)
         RETURNING id`,
        [userId]
      );
      itemId = iRes.rows[0].id;

      const sess = await openPosSession({
        userId,
        actorId: userId,
        audit: null,
        openingCashPaise: 0,
      });
      sessionId = String(sess.id);
    });

    it("rejects price override without valid MPIN and logs audit on valid MPIN", async () => {
      await expect(
        completePosSale({
          userId,
          actorId: userId,
          role: "cashier",
          audit: null,
          input: {
            sessionId,
            lines: [{ itemId, quantity: 1, unitPricePaise: 50000 }],
            payments: [{ method: "cash", amountPaise: 50000 }],
            overrideMpin: "9999",
          },
        })
      ).rejects.toThrow(/Manager MPIN/i);

      const sale = await completePosSale({
        userId,
        actorId: userId,
        role: "cashier",
        audit: null,
        input: {
          sessionId,
          lines: [{ itemId, quantity: 1, unitPricePaise: 50000 }],
          payments: [{ method: "cash", amountPaise: 50000 }],
          overrideMpin: "0000",
        },
      });

      expect(sale.invoice.total_paise).toBe(50000);

      const auditRes = await query<{ action: string }>(
        `SELECT action FROM accounting_audit_log
         WHERE user_id = $1 AND entity_id = $2`,
        [userId, sale.invoice.id]
      );
      expect(auditRes.rows.some((r) => r.action === "pos_sale.price_override")).toBe(true);
    });
  });
});
