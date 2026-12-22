import crypto from "crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({
  auth: async () => null,
  normalizeUserRole: (r: unknown) =>
    r === "accountant" || r === "staff" || r === "cashier" ? r : "owner",
}));

import { query, withTransaction } from "@/lib/db";
import {
  ensureDefaultAccounts,
  getAccountBySystemKey,
  SYSTEM_KEYS,
} from "@/lib/accounting/chart";
import { convertGrnToBillInTx, createGrnInTx } from "@/lib/accounting/grn";
import { getTrialBalance } from "@/lib/accounting/reports";
import { toPaise } from "@/lib/accounting/money";

const RUN_DB = process.env.RUN_DB_TESTS === "1";

describe.skipIf(!RUN_DB)("GRN & GRNI clearing workflow (DB)", () => {
  let userId = "";
  let vendorId = "";
  let itemId = "";
  let poId = "";
  let poItemId = "";

  beforeAll(async () => {
    userId = crypto.randomUUID();
    const email = `grn-test-${userId.slice(0, 8)}@example.com`;
    await query(
      `INSERT INTO auth_users (id, email, name, password_hash, role)
       VALUES ($1, $2, 'GRN Test Owner', 'hash', 'owner')`,
      [userId, email]
    );
    await ensureDefaultAccounts(userId);
    await query(
      `INSERT INTO accounting_settings (user_id, business_name, business_state)
       VALUES ($1, 'GRN Test Store', 'Karnataka')
       ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );

    const vRes = await query<{ id: string }>(
      `INSERT INTO accounting_contacts (user_id, name, type)
       VALUES ($1, 'Test Supplier', 'vendor')
       RETURNING id`,
      [userId]
    );
    vendorId = vRes.rows[0].id;

    const iRes = await query<{ id: string }>(
      `INSERT INTO accounting_items (
         user_id, name, type, unit, sale_price, purchase_price, gst_rate, hsn_code, track_stock
       ) VALUES ($1, 'Cotton Shirt', 'product', 'pcs', 800, 500, 5, '6205', true)
       RETURNING id`,
      [userId]
    );
    itemId = iRes.rows[0].id;

    const poRes = await query<{ id: string }>(
      `INSERT INTO accounting_purchase_orders (
         user_id, contact_id, order_number, status, order_date,
         subtotal, taxable_total, cgst_total, sgst_total, tax_total, total
       ) VALUES ($1, $2, 'PO-TEST-001', 'confirmed', CURRENT_DATE, 5000, 5000, 125, 125, 250, 5250)
       RETURNING id`,
      [userId, vendorId]
    );
    poId = poRes.rows[0].id;

    const poiRes = await query<{ id: string }>(
      `INSERT INTO accounting_purchase_order_items (
         purchase_order_id, item_id, description, hsn_code,
         quantity, unit_price, gst_rate, taxable_value, cgst_amount, sgst_amount, line_total
       ) VALUES ($1, $2, 'Cotton Shirt', '6205', 10, 500, 5, 5000, 125, 125, 5250)
       RETURNING id`,
      [poId, itemId]
    );
    poItemId = poiRes.rows[0].id;
  });

  afterAll(async () => {
    // Ledger entries are immutable via DB trigger; leave isolated test user rows in gluuu_test.
  });

  it("receives goods via GRN (increases stock + credits GRNI) and converts to Bill (clears GRNI without double stock)", async () => {
    // 1. Receive goods via GRN (10 pcs @ 500 = 5,000)
    const grnCreated = await withTransaction((client) =>
      createGrnInTx(client, {
        userId,
        data: {
          contact_id: vendorId,
          purchase_order_id: poId,
          challan_number: "DC-99",
          notes: "Delivered before supplier invoice",
          lines: [
            {
              purchase_order_item_id: poItemId,
              item_id: itemId,
              description: "Cotton Shirt",
              hsn_code: "6205",
              quantity_received: 10,
              unit_price: 500,
            },
          ],
        },
        audit: {
          actorUserId: userId,
          actorLabel: "Owner",
          actorRole: "owner",
          requestId: null,
          ip: null,
          userAgent: null,
          source: "web",
        },
      })
    );

    expect("error" in grnCreated).toBe(false);
    if ("error" in grnCreated) return;
    const grnId = String(grnCreated.grn.id);

    // Stock should be 10 now
    const itemAfterGrn = await query<{ stock_qty: string; average_cost: string | null }>(
      `SELECT stock_qty::text, average_cost::text FROM accounting_items WHERE id = $1`,
      [itemId]
    );
    expect(Number(itemAfterGrn.rows[0].stock_qty)).toBe(10);
    expect(toPaise(itemAfterGrn.rows[0].average_cost ?? 0)).toBe(50000);

    // GRNI should have Credit balance of 5000.00 (500000 paise) and Inventory Debit 5000.00
    const grniAcct = await getAccountBySystemKey(userId, SYSTEM_KEYS.GRNI);
    const invAcct = await getAccountBySystemKey(userId, SYSTEM_KEYS.INVENTORY);
    expect(grniAcct).not.toBeNull();
    expect(invAcct).not.toBeNull();

    const tbAfterGrn = await getTrialBalance(userId, {});
    expect(tbAfterGrn.balanced).toBe(true);
    const grniRow1 = tbAfterGrn.rows.find((r) => r.accountId === grniAcct!.id);
    const invRow1 = tbAfterGrn.rows.find((r) => r.accountId === invAcct!.id);
    expect(grniRow1?.closingSide).toBe("Cr");
    expect(grniRow1?.closingBalancePaise).toBe(500000);
    expect(invRow1?.closingSide).toBe("Dr");
    expect(invRow1?.closingBalancePaise).toBe(500000);

    // Audit row for grn.create
    const auditGrnRes = await query<{ action: string }>(
      `SELECT action FROM accounting_audit_log
       WHERE user_id = $1 AND entity_type = 'grn' AND entity_id = $2`,
      [userId, grnId]
    );
    expect(auditGrnRes.rows.some((r) => r.action === "grn.create")).toBe(true);

    // 2. Convert GRN to Bill
    const converted = await withTransaction((client) =>
      convertGrnToBillInTx(client, {
        userId,
        grnId,
        billNumber: "SUP-INV-2026-1",
        status: "open",
        audit: {
          actorUserId: userId,
          actorLabel: "Owner",
          actorRole: "owner",
          requestId: null,
          ip: null,
          userAgent: null,
          source: "web",
        },
      })
    );
    expect("error" in converted).toBe(false);
    if ("error" in converted) return;

    // Stock MUST STILL be 10 (no double-counting!)
    const itemAfterBill = await query<{ stock_qty: string }>(
      `SELECT stock_qty::text FROM accounting_items WHERE id = $1`,
      [itemId]
    );
    expect(Number(itemAfterBill.rows[0].stock_qty)).toBe(10);

    // GRNI must now be cleared to 0, Inventory still 5000.00 Dr, AP = 5250.00 Cr
    const tbAfterBill = await getTrialBalance(userId, {});
    expect(tbAfterBill.balanced).toBe(true);
    const grniRow2 = tbAfterBill.rows.find((r) => r.accountId === grniAcct!.id);
    expect(grniRow2?.closingBalancePaise ?? 0).toBe(0);

    // Audit row for grn.convert_to_bill
    const auditConvertRes = await query<{ action: string }>(
      `SELECT action FROM accounting_audit_log
       WHERE user_id = $1 AND entity_type = 'grn' AND entity_id = $2`,
      [userId, grnId]
    );
    expect(auditConvertRes.rows.some((r) => r.action === "grn.convert_to_bill")).toBe(true);

    // 3. Re-converting the same GRN must fail with 400
    const secondConvert = await withTransaction((client) =>
      convertGrnToBillInTx(client, {
        userId,
        grnId,
        billNumber: "SUP-INV-2026-2",
        status: "open",
        audit: null,
      })
    );
    expect("error" in secondConvert).toBe(true);
    if ("error" in secondConvert) {
      expect(secondConvert.status).toBe(400);
    }
  });
});
