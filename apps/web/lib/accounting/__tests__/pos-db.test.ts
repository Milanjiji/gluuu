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
import { getTrialBalanceFromLedger, postEntry } from "@/lib/accounting/ledger";
import { completePosSale } from "@/lib/accounting/pos";
import { getInventoryValuation } from "@/lib/accounting/reports";
import { getReceivablesAging } from "@/lib/accounting/aging";
import { addMember } from "@/lib/accounting/team";
import { SYSTEM_AUDIT_CONTEXT } from "@/lib/accounting/audit";

import { GET as getPosItemsRoute } from "@/app/api/pos/items/route";
import { POST as postPosOpenSessionRoute } from "@/app/api/pos/sessions/open/route";
import { POST as postPosCloseSessionRoute } from "@/app/api/pos/sessions/close/route";
import { GET as getPosCurrentSessionRoute } from "@/app/api/pos/sessions/current/route";
import { GET as getPosSessionReportRoute } from "@/app/api/pos/sessions/[id]/report/route";
import { GET as getPosSalesRoute, POST as postPosSalesRoute } from "@/app/api/pos/sales/route";
import { GET as getPosSaleReceiptRoute } from "@/app/api/pos/sales/[id]/route";
import { POST as postPosVoidRoute } from "@/app/api/pos/sales/[id]/void/route";
import { GET as getPosHoldsRoute, POST as postPosHoldRoute } from "@/app/api/pos/holds/route";
import { DELETE as deletePosHoldRoute } from "@/app/api/pos/holds/[id]/route";
import { GET as getPosCustomersRoute, POST as postPosCustomerRoute } from "@/app/api/pos/customers/route";
import { POST as postItemRoute } from "@/app/api/accounting/items/route";
import { PATCH as patchContactRoute, DELETE as deleteContactRoute } from "@/app/api/accounting/contacts/[id]/route";
import { GET as getTrialBalanceRoute } from "@/app/api/accounting/reports/trial-balance/route";

const runDb = process.env.RUN_DB_TESTS === "1";

function reqFor(url: string, opts: { method?: string; body?: unknown } = {}): Request {
  const headers: Record<string, string> = {};
  if (mockCookieBusinessId) headers["cookie"] = `active_business=${mockCookieBusinessId}`;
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

async function assertAccountingInvariants(userId: string) {
  const today = new Date().toISOString().slice(0, 10);
  const tb = await getTrialBalanceFromLedger(userId, { asOf: today });
  expect(tb.balanced).toBe(true);
  const val = await getInventoryValuation(userId, { asOf: today });
  expect(val.matches).toBe(true);
  const aging = await getReceivablesAging(userId, { asOf: today, basis: "due", page: 1, pageSize: 100 });
  expect(aging.totals.total).toBe(aging.ledgerTotal);
  return { tb, val, aging };
}

describe.skipIf(!runDb)("POS (Fast Billing) DB, HTTP, Accounting Invariants & Security", () => {
  let ownerA: { id: string; email: string; name: string };
  let ownerB: { id: string; email: string; name: string };
  let cashierA: { id: string; email: string; name: string };
  let staffA: { id: string; email: string; name: string };

  let item1Id = "";
  let sessionId = "";
  let sale1Id = "";
  let walkInAId = "";
  let customerAId = "";

  beforeAll(async () => {
    ownerA = await createBizUser("POS Owner A", "pos-owner-a");
    ownerB = await createBizUser("POS Owner B", "pos-owner-b");
    cashierA = await createBizUser("POS Cashier A", "pos-cashier-a");
    staffA = await createBizUser("POS Staff A", "pos-staff-a");

    await addMember(ownerA.id, cashierA.id, "cashier", SYSTEM_AUDIT_CONTEXT);
    await addMember(ownerA.id, staffA.id, "staff", SYSTEM_AUDIT_CONTEXT);

    // Seed opening capital
    const cashAcc = await getAccountBySystemKey(ownerA.id, "cash");
    const capAcc = await getAccountBySystemKey(ownerA.id, "owner_capital");
    await withTransaction((client) =>
      postEntry(client, {
        userId: ownerA.id,
        entryDate: "2026-08-01",
        narration: "POS Opening Capital",
        sourceType: "opening_balance",
        createdBy: ownerA.id,
        lines: [
          { accountId: cashAcc!.id, debitPaise: 500000, creditPaise: 0 },
          { accountId: capAcc!.id, debitPaise: 0, creditPaise: 500000 },
        ],
      })
    );

    const createdItem = await createAccountingItem({
      userId: ownerA.id,
      actorId: ownerA.id,
      audit: SYSTEM_AUDIT_CONTEXT,
      data: {
        name: "POS Widget",
        type: "product",
        unit: "pcs",
        sale_price: 100, // ₹100.00
        purchase_price: 60, // cost ₹60.00 (must NEVER leak to cashier)
        gst_rate: 18, // ₹118.00 total
        barcode: "8901234567890",
        track_stock: true,
        stock_qty: 20,
        opening_unit_cost: 60,
        is_active: true,
      },
    });
    item1Id = String((createdItem.item as unknown as { id: string }).id);
  });

  afterAll(async () => {
    await withTransaction(async (client) => {
      await client.query(`SET LOCAL app.tenant_purge = 'on'`);
      for (const u of [ownerA, ownerB, cashierA, staffA]) {
        if (!u?.id) continue;
        await client.query(`DELETE FROM accounting_audit_log WHERE user_id = $1`, [u.id]);
        await client.query(`DELETE FROM accounting_payments WHERE user_id = $1`, [u.id]);
        await client.query(`DELETE FROM accounting_invoices WHERE user_id = $1`, [u.id]);
        await client.query(`DELETE FROM accounting_pos_held_bills WHERE user_id = $1`, [u.id]);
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

  it("opens only one session per cashier and enforces cashier item lookup without cost fields", async () => {
    mockActorId = cashierA.id;
    mockCookieBusinessId = ownerA.id;

    // Open session with ₹1000.00
    const open1 = await postPosOpenSessionRoute(
      reqFor("/api/pos/sessions/open", {
        method: "POST",
        body: { openingCashPaise: 100000 },
      })
    );
    expect(open1.status).toBe(201);
    sessionId = (await open1.json()).session.id;

    // Second open session for same cashier -> 409
    const open2 = await postPosOpenSessionRoute(
      reqFor("/api/pos/sessions/open", {
        method: "POST",
        body: { openingCashPaise: 50000 },
      })
    );
    expect(open2.status).toBe(409);

    // Current session returns it
    const cur = await getPosCurrentSessionRoute(reqFor("/api/pos/sessions/current"));
    expect(cur.status).toBe(200);
    expect((await cur.json()).session.id).toBe(sessionId);

    // Item lookup returns NO cost/purchase price fields and matches barcode first
    const lookupRes = await getPosItemsRoute(reqFor("/api/pos/items?q=8901234567890"));
    expect(lookupRes.status).toBe(200);
    const lookupJson = await lookupRes.json();
    expect(lookupJson.items).toHaveLength(1);
    const itemPayload = lookupJson.items[0];
    expect(Object.keys(itemPayload)).not.toContain("purchase_price");
    expect(Object.keys(itemPayload)).not.toContain("opening_unit_cost");
    expect(Object.keys(itemPayload)).not.toContain("average_cost");
    expect(Object.keys(itemPayload)).not.toContain("last_purchase_price");

    // Cashier gets 403 on accounting report routes
    const tbRoute = await getTrialBalanceRoute(reqFor("/api/accounting/reports/trial-balance"));
    expect(tbRoute.status).toBe(403);
  });

  it("completes one-line cash sale (with over-tender change), posts invoice+payment ledger, reduces stock, and reuses walk-in", async () => {
    mockActorId = cashierA.id;
    mockCookieBusinessId = ownerA.id;

    // Cash over-tender: total = ₹118.00 (100 + 18 GST), tendered ₹200.00 -> net ₹118.00, change ₹82.00
    const saleRes = await postPosSalesRoute(
      reqFor("/api/pos/sales", {
        method: "POST",
        body: {
          sessionId,
          lines: [{ itemId: item1Id, quantity: 1, unitPricePaise: 100 }], // tampered price ignored for cashier!
          payments: [{ method: "cash", amountPaise: 20000 }],
          idempotencyKey: "sale-1-idem-key",
        },
      })
    );
    expect(saleRes.status).toBe(201);
    const saleData = await saleRes.json();
    expect(saleData.invoice.total_paise).toBe(11800); // server price 100 + 18% GST = ₹118.00
    expect(saleData.changeDuePaise).toBe(8200);
    expect(saleData.payments).toHaveLength(1);
    expect(saleData.payments[0].amount_paise).toBe(11800); // net cash only!
    sale1Id = saleData.invoice.id;

    // Print ledger lines & payment lines & stock after
    const invLedger = (
      await query<{ account_name: string; debit_paise: string; credit_paise: string }>(
        `SELECT a.name AS account_name, ll.debit_paise::text, ll.credit_paise::text
         FROM accounting_ledger_lines ll
         JOIN accounting_ledger_entries le ON le.id = ll.entry_id
         JOIN accounting_accounts a ON a.id = ll.account_id
         WHERE le.user_id = $1 AND le.source_id = $2`,
        [ownerA.id, sale1Id]
      )
    ).rows;
    const payLedger = (
      await query<{ account_name: string; debit_paise: string; credit_paise: string }>(
        `SELECT a.name AS account_name, ll.debit_paise::text, ll.credit_paise::text
         FROM accounting_ledger_lines ll
         JOIN accounting_ledger_entries le ON le.id = ll.entry_id
         JOIN accounting_accounts a ON a.id = ll.account_id
         WHERE le.user_id = $1 AND le.source_id = $2`,
        [ownerA.id, saleData.payments[0].id]
      )
    ).rows;
    const stockAfter = (
      await query<{ stock_qty: string }>(`SELECT stock_qty::text FROM accounting_items WHERE id = $1`, [item1Id])
    ).rows[0].stock_qty;

    console.log("POS_CASH_SALE_PROOF", { invLedger, payLedger, stockAfter });
    expect(Number(stockAfter)).toBe(19);
    await assertAccountingInvariants(ownerA.id);

    // Idempotent replay -> returns 200, creates no new invoice
    const replay = await postPosSalesRoute(
      reqFor("/api/pos/sales", {
        method: "POST",
        body: {
          sessionId,
          lines: [{ itemId: item1Id, quantity: 1 }],
          payments: [{ method: "cash", amountPaise: 20000 }],
          idempotencyKey: "sale-1-idem-key",
        },
      })
    );
    expect(replay.status).toBe(200);
    expect((await replay.json()).invoice.id).toBe(sale1Id);

    // Walk-in created once and cannot be deleted or edited (except name)
    const walkIns = await query<{ id: string }>(
      `SELECT id FROM accounting_contacts WHERE user_id = $1 AND is_walk_in = true AND deleted_at IS NULL`,
      [ownerA.id]
    );
    expect(walkIns.rows).toHaveLength(1);
    walkInAId = walkIns.rows[0].id;

    mockActorId = ownerA.id;
    expect(
      (
        await deleteContactRoute(reqFor(`/api/accounting/contacts/${walkInAId}`, { method: "DELETE" }), {
          params: Promise.resolve({ id: walkInAId }),
        })
      ).status
    ).toBe(409);
    expect(
      (
        await patchContactRoute(
          reqFor(`/api/accounting/contacts/${walkInAId}`, {
            method: "PATCH",
            body: { phone: "9876543210" },
          }),
          { params: Promise.resolve({ id: walkInAId }) }
        )
      ).status
    ).toBe(400);
  });

  it("handles split cash+UPI, concurrent idempotent Promise.all, card over-tender 400, pay-later rules, and owner price override", async () => {
    mockActorId = cashierA.id;
    mockCookieBusinessId = ownerA.id;

    // Card over-tender refused
    const cardOver = await postPosSalesRoute(
      reqFor("/api/pos/sales", {
        method: "POST",
        body: {
          sessionId,
          lines: [{ itemId: item1Id, quantity: 1 }],
          payments: [{ method: "card", amountPaise: 15000 }],
        },
      })
    );
    expect(cardOver.status).toBe(400);

    // Walk-in pay later refused
    const walkInUnpaid = await postPosSalesRoute(
      reqFor("/api/pos/sales", {
        method: "POST",
        body: {
          sessionId,
          lines: [{ itemId: item1Id, quantity: 1 }],
          payments: [],
        },
      })
    );
    expect(walkInUnpaid.status).toBe(400);

    // Quick-add real customer -> pay later allowed (unpaid)
    const custRes = await postPosCustomerRoute(
      reqFor("/api/pos/customers", {
        method: "POST",
        body: { name: "Credit Buyer", phone: "9876500001" },
      })
    );
    expect(custRes.status).toBe(201);
    customerAId = (await custRes.json()).customer.id;

    const payLater = await postPosSalesRoute(
      reqFor("/api/pos/sales", {
        method: "POST",
        body: {
          sessionId,
          customerContactId: customerAId,
          lines: [{ itemId: item1Id, quantity: 1 }],
          payments: [],
          idempotencyKey: "pay-later-1",
        },
      })
    );
    expect(payLater.status).toBe(201);
    expect((await payLater.json()).invoice.status).toBe("sent");

    // Concurrent Promise.all with same idempotencyKey creates ONLY 1 invoice
    const concKey = `conc-${crypto.randomUUID()}`;
    const [c1, c2] = await Promise.all([
      postPosSalesRoute(
        reqFor("/api/pos/sales", {
          method: "POST",
          body: {
            sessionId,
            lines: [{ itemId: item1Id, quantity: 1 }],
            payments: [
              { method: "upi", amountPaise: 5000, reference: "UPI-1" },
              { method: "cash", amountPaise: 6800 },
            ],
            idempotencyKey: concKey,
          },
        })
      ),
      postPosSalesRoute(
        reqFor("/api/pos/sales", {
          method: "POST",
          body: {
            sessionId,
            lines: [{ itemId: item1Id, quantity: 1 }],
            payments: [
              { method: "upi", amountPaise: 5000, reference: "UPI-1" },
              { method: "cash", amountPaise: 6800 },
            ],
            idempotencyKey: concKey,
          },
        })
      ),
    ]);
    const j1 = await c1.json();
    const j2 = await c2.json();
    expect(j1.invoice.id).toBe(j2.invoice.id);

    // Owner price override honored
    const ownerOpen = await query<{ id: string }>(
      `INSERT INTO accounting_pos_sessions (user_id, opened_by, opening_cash_paise, status)
       VALUES ($1, $2, 0, 'open') RETURNING id`,
      [ownerA.id, ownerA.id]
    );
    mockActorId = ownerA.id;
    const ownerSale = await postPosSalesRoute(
      reqFor("/api/pos/sales", {
        method: "POST",
        body: {
          sessionId: ownerOpen.rows[0].id,
          lines: [{ itemId: item1Id, quantity: 1, unitPricePaise: 20000 }], // ₹200 + 18% = ₹236
          payments: [{ method: "upi", amountPaise: 23600 }],
        },
      })
    );
    expect(ownerSale.status).toBe(201);
    expect((await ownerSale.json()).invoice.total_paise).toBe(23600);
    await postPosCloseSessionRoute(
      reqFor("/api/pos/sessions/close", {
        method: "POST",
        body: { sessionId: ownerOpen.rows[0].id, countedCashPaise: 0 },
      })
    );

    await assertAccountingInvariants(ownerA.id);
  });

  it("blocks on lock date (409), rolls back forced late failure completely without skipping invoice number", async () => {
    const today = new Date().toISOString().slice(0, 10);
    await query(`UPDATE accounting_settings SET lock_date = $2 WHERE user_id = $1`, [ownerA.id, today]);
    mockActorId = cashierA.id;
    mockCookieBusinessId = ownerA.id;

    const lockedRes = await postPosSalesRoute(
      reqFor("/api/pos/sales", {
        method: "POST",
        body: {
          sessionId,
          lines: [{ itemId: item1Id, quantity: 1 }],
          payments: [{ method: "cash", amountPaise: 11800 }],
        },
      })
    );
    expect(lockedRes.status).toBe(409);
    await query(`UPDATE accounting_settings SET lock_date = NULL WHERE user_id = $1`, [ownerA.id]);

    const snap = async () =>
      (
        await query<{
          invoices: number;
          payments: number;
          ledger: number;
          movements: number;
          audits: number;
          next_num: number;
        }>(
          `SELECT
             (SELECT count(*)::int FROM accounting_invoices WHERE user_id = $1) AS invoices,
             (SELECT count(*)::int FROM accounting_payments WHERE user_id = $1) AS payments,
             (SELECT count(*)::int FROM accounting_ledger_entries WHERE user_id = $1) AS ledger,
             (SELECT count(*)::int FROM accounting_stock_movements WHERE user_id = $1) AS movements,
             (SELECT count(*)::int FROM accounting_audit_log WHERE user_id = $1) AS audits,
             (SELECT invoice_next_number FROM accounting_settings WHERE user_id = $1) AS next_num`,
          [ownerA.id]
        )
      ).rows[0];

    const before = await snap();
    await expect(
      completePosSale({
        userId: ownerA.id,
        actorId: cashierA.id,
        role: "cashier",
        audit: SYSTEM_AUDIT_CONTEXT,
        input: {
          sessionId,
          lines: [{ itemId: item1Id, quantity: 1 }],
          payments: [{ method: "cash", amountPaise: 11800 }],
        },
        afterWriteHook: async () => {
          throw new Error("FORCED_POS_FAILURE");
        },
      })
    ).rejects.toThrow("FORCED_POS_FAILURE");
    const after = await snap();
    console.log("POS_ROLLBACK_COUNTS", { before, after });
    expect(after).toEqual(before);
  });

  it("voids a POS sale (reversing invoice, payments, and stock) and closes session with expected/difference report", async () => {
    const booksBefore = await assertAccountingInvariants(ownerA.id);

    // Void sale1Id as owner
    mockActorId = ownerA.id;
    mockCookieBusinessId = ownerA.id;
    const voidRes = await postPosVoidRoute(
      reqFor(`/api/pos/sales/${sale1Id}/void`, {
        method: "POST",
        body: { reason: "Customer returned at counter" },
      }),
      { params: Promise.resolve({ id: sale1Id }) }
    );
    expect(voidRes.status).toBe(200);
    expect((await voidRes.json()).invoice.status).toBe("cancelled");

    const booksAfter = await assertAccountingInvariants(ownerA.id);
    console.log("POS_VOID_BOOKS", {
      tbBefore: booksBefore.tb.totals,
      tbAfter: booksAfter.tb.totals,
    });

    // Holds create & delete + close cashier session
    mockActorId = cashierA.id;
    const holdRes = await postPosHoldRoute(
      reqFor("/api/pos/holds", {
        method: "POST",
        body: {
          sessionId,
          label: "Hold #1",
          cart: [{ itemId: item1Id, quantity: 1 }],
        },
      })
    );
    expect(holdRes.status).toBe(201);
    const holdId = (await holdRes.json()).hold.id;
    expect((await getPosHoldsRoute(reqFor("/api/pos/holds"))).status).toBe(200);
    expect(
      (
        await deletePosHoldRoute(reqFor(`/api/pos/holds/${holdId}`, { method: "DELETE" }), {
          params: Promise.resolve({ id: holdId }),
        })
      ).status
    ).toBe(200);

    // Close cashier session with counted cash ₹1050.00 (opening 1000 + net cash 68 = 1068 expected -> diff -18)
    const closeRes = await postPosCloseSessionRoute(
      reqFor("/api/pos/sessions/close", {
        method: "POST",
        body: { sessionId, countedCashPaise: 105000, notes: "Short ₹18" },
      })
    );
    expect(closeRes.status).toBe(200);
    const closeData = await closeRes.json();
    console.log("POS_SESSION_REPORT", closeData.report);
    expect(closeData.report.expectedCashPaise).toBe(106800);
    expect(closeData.report.session.difference_paise).toBe(-1800);
    expect(closeData.report.voidCount).toBe(1);

    expect(
      (
        await getPosSessionReportRoute(reqFor(`/api/pos/sessions/${sessionId}/report`), {
          params: Promise.resolve({ id: sessionId }),
        })
      ).status
    ).toBe(200);
  });

  it("enforces barcode uniqueness, RBAC (401/403), cross-business 404, and audit logs", async () => {
    mockActorId = ownerA.id;
    mockCookieBusinessId = ownerA.id;

    // Duplicate barcode -> 409
    const dupBc = await postItemRoute(
      reqFor("/api/accounting/items", {
        method: "POST",
        body: {
          name: "Dup Barcode Item",
          type: "product",
          sale_price: 50,
          barcode: "8901234567890",
        },
      })
    );
    expect(dupBc.status).toBe(409);

    // Unauthenticated -> 401
    mockActorId = null;
    mockCookieBusinessId = null;
    expect((await getPosItemsRoute(reqFor("/api/pos/items"))).status).toBe(401);

    // Staff -> 403 on POS
    mockActorId = staffA.id;
    mockCookieBusinessId = ownerA.id;
    expect((await getPosItemsRoute(reqFor("/api/pos/items"))).status).toBe(403);
    expect((await getPosCustomersRoute(reqFor("/api/pos/customers"))).status).toBe(403);
    expect((await getPosSalesRoute(reqFor("/api/pos/sales"))).status).toBe(403);

    // Other business -> 404
    mockActorId = ownerB.id;
    mockCookieBusinessId = ownerB.id;
    expect(
      (
        await getPosSaleReceiptRoute(reqFor(`/api/pos/sales/${sale1Id}`), {
          params: Promise.resolve({ id: sale1Id }),
        })
      ).status
    ).toBe(404);
    expect(
      (
        await getPosSessionReportRoute(reqFor(`/api/pos/sessions/${sessionId}/report`), {
          params: Promise.resolve({ id: sessionId }),
        })
      ).status
    ).toBe(404);

    // Assert all 6 POS audit actions by name
    const aud = await query<{ action: string }>(
      `SELECT DISTINCT action
       FROM accounting_audit_log
       WHERE user_id = $1
         AND action IN (
           'pos_sale.complete',
           'pos_sale.void',
           'pos_session.open',
           'pos_session.close',
           'pos_hold.create',
           'pos_hold.delete',
           'invoice.status_change'
         )`,
      [ownerA.id]
    );
    expect(aud.rows.find((r) => r.action === "pos_sale.complete")?.action).toBe("pos_sale.complete");
    expect(aud.rows.find((r) => r.action === "pos_sale.void")?.action).toBe("pos_sale.void");
    expect(aud.rows.find((r) => r.action === "pos_session.open")?.action).toBe("pos_session.open");
    expect(aud.rows.find((r) => r.action === "pos_session.close")?.action).toBe("pos_session.close");
    expect(aud.rows.find((r) => r.action === "pos_hold.create")?.action).toBe("pos_hold.create");
    expect(aud.rows.find((r) => r.action === "pos_hold.delete")?.action).toBe("pos_hold.delete");
    expect(aud.rows.find((r) => r.action === "invoice.status_change")?.action).toBe("invoice.status_change");
  });
});
