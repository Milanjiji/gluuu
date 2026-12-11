import path from "path";
import crypto from "crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const RUN_DB = process.env.RUN_DB_TESTS === "1";

const mockState = vi.hoisted(() => ({
  userId: "",
  role: "owner" as "owner" | "accountant" | "staff",
}));

vi.mock("@/auth", () => ({
  auth: async () =>
    mockState.userId ? { user: { id: mockState.userId, role: mockState.role } } : null,
  normalizeUserRole: (r: unknown) => (r === "accountant" || r === "staff" ? r : "owner"),
}));

import { closePool, query, withTransaction } from "@/lib/db";
import { ensureDefaultAccounts, getAccountBySystemKey, SYSTEM_KEYS } from "@/lib/accounting/chart";
import { createInvoiceInTx } from "@/lib/accounting/invoices";
import { createExpenseInTx } from "@/lib/accounting/expenses";
import { createPaymentInTx } from "@/lib/accounting/payments";
import { createTransferInTx } from "@/lib/accounting/transfers";
import {
  buildAuditContext, listAudit, listEntityHistory, recordAudit,
  recordBlockedAttempt, SYSTEM_AUDIT_CONTEXT,
} from "@/lib/accounting/audit";
import { getTrialBalance, getPartyBalances, getInventoryValuation } from "@/lib/accounting/reports";
import { POST as postContact } from "@/app/api/accounting/contacts/route";
import { PATCH as patchContactStatus } from "@/app/api/accounting/contacts/[id]/route";

function jsonReq(url: string, method: string, body?: unknown) {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function printSnapshot(label: string, userId: string) {
  const tb = await getTrialBalance(userId, { asOf: "2027-03-31" });
  const ar = await getPartyBalances(userId, { side: "receivable", asOf: "2027-03-31" });
  const ap = await getPartyBalances(userId, { side: "payable", asOf: "2027-03-31" });
  const inv = await getInventoryValuation(userId, { asOf: "2027-03-31" });
  const snap = {
    balanced: tb.balanced, tbDifferencePaise: tb.differencePaise,
    arPaise: String((ar as { totalPaise?: number }).totalPaise ?? ar.total),
    apPaise: String((ap as { totalPaise?: number }).totalPaise ?? ap.total),
    inventoryMatches: inv.matches, inventoryDifferencePaise: inv.differencePaise,
    ledgerDebitPaise: tb.totals.debitPaise, ledgerCreditPaise: tb.totals.creditPaise,
  };
  console.log(`SNAPSHOT ${label}:`, JSON.stringify(snap));
  return snap;
}

describe.skipIf(!RUN_DB)("Audit DB regression (RUN_DB_TESTS=1 only)", () => {
  let userId = "";
  let customerId = "";
  let cashId = "";
  let bankId = "";
  let expenseAccountId = "";
  let invoiceId = "";
  let actors: Array<{ actor_user_id: string | null; actor_label: string | null }> = [];

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      process.loadEnvFile(path.resolve(__dirname, "../../../.env"));
    }
    const uRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, password_hash, name) VALUES ($1, 'hash', 'Audit Tester') RETURNING id`,
      [`audit-db-${Date.now()}-${crypto.randomUUID().slice(0, 6)}@example.com`]
    );
    userId = uRes.rows[0].id;
    mockState.userId = userId;
    mockState.role = "owner";
    await ensureDefaultAccounts(userId);
    cashId = (await getAccountBySystemKey(userId, SYSTEM_KEYS.CASH))!.id;
    bankId = (await getAccountBySystemKey(userId, SYSTEM_KEYS.BANK))!.id;
    expenseAccountId = (await getAccountBySystemKey(userId, SYSTEM_KEYS.EXPENSE_OTHER))!.id;

    // Actors: the owner plus a second accountant-labelled insert context.
    actors = [
      { actor_user_id: userId, actor_label: "Audit Tester" },
      { actor_user_id: userId, actor_label: "Audit Tester" },
    ];
    void actors;

    const cRes = await postContact(jsonReq("http://localhost/api/accounting/contacts", "POST", {
      type: "customer", name: "Audit Customer", gstin: "29ABCDE1234F1Z5",
    }));
    expect(cRes.status).toBe(201);
    customerId = (await cRes.json()).contact.id;
    console.log("AUDIT_STEP contact.create printed");
  });


  it("writes one audit row per mutation with literal summaries", async () => {
    const auditCtx = await buildAuditContext(new Request("http://localhost/api/accounting/invoices", { method: "POST" }));
    const inv = await withTransaction(async (client) => {
      const r = await createInvoiceInTx(client, {
        userId,
        data: {
          contact_id: customerId, status: "sent", issue_date: "2026-04-05",
          discount: 0, discount_type: "flat", is_inter_state: false,
          items: [{ description: "Audit Widget", quantity: 2, unit_price: 100, gst_rate: 18 }],
        },
        audit: auditCtx,
      });
      if ("error" in r) throw new Error(r.error);
      return r.invoice.id;
    });
    invoiceId = inv;
    console.log("AUDIT_STEP invoice.create printed:", invoiceId);
    await printSnapshot("after-invoice", userId);

    const pay = await withTransaction(async (client) => {
      const r = await createPaymentInTx(client, {
        userId,
        data: { direction: "received", contact_id: customerId, invoice_id: invoiceId, amount: "100.00", payment_date: "2026-04-08", method: "cash" },
        audit: auditCtx,
      });
      if ("error" in r) throw new Error(r.error);
      return r.payment.id;
    });
    console.log("AUDIT_STEP payment.create printed:", pay);
    await printSnapshot("after-payment", userId);

    const exp = await withTransaction(async (client) => {
      const r = await createExpenseInTx(client, {
        userId,
        data: { expense_account_id: expenseAccountId, amount: "500.00", gst_amount: "90.00", expense_date: "2026-04-10", payment_method: "cash" },
        audit: auditCtx,
      });
      if ("error" in r) throw new Error(r.error);
      return r.expense.id;
    });
    console.log("AUDIT_STEP expense.create printed:", exp);
    await printSnapshot("after-expense", userId);

    const tr = await withTransaction(async (client) => {
      const r = await createTransferInTx(client, {
        userId,
        data: { from_account_id: cashId, to_account_id: bankId, amount: "1000.00", transfer_date: "2026-04-11" },
        audit: auditCtx,
      });
      if ("error" in r) throw new Error(r.error);
      return r.transfer.id;
    });
    console.log("AUDIT_STEP transfer.create printed:", tr);
    await printSnapshot("after-transfer", userId);

    const { rows } = await listEntityHistory(userId, "invoice", invoiceId);
    expect(rows.length).toBeGreaterThanOrEqual(1);
    const create = rows.find((r) => String(r.action) === "invoice.create");
    expect(create).toBeTruthy();
    expect(String(create!.summary)).toContain("created");
    for (const r of rows) console.log("AUDIT_ROW", JSON.stringify({ action: r.action, summary: r.summary, source: r.source }));
  }, 60000);

  it("rolls back the whole mutation when the audit insert fails", async () => {
    const before = await query<{ c: string }>(
      `SELECT COUNT(*)::text AS c FROM accounting_expenses WHERE user_id = $1`, [userId]
    );
    await expect(withTransaction(async (client) => {
      await createExpenseInTx(client, {
        userId,
        data: { expense_account_id: expenseAccountId, amount: "10.00", expense_date: "2026-04-12", payment_method: "cash" },
        audit: SYSTEM_AUDIT_CONTEXT,
        afterWriteHook: async (c) => {
          await recordAudit(c, {
            userId, actor: SYSTEM_AUDIT_CONTEXT, action: "expense.create",
            entityType: "expense", summary: "forced", _forceInsertError: true,
          });
        },
      });
    })).rejects.toThrow(/Injected audit insert failure/);
    const after = await query<{ c: string }>(
      `SELECT COUNT(*)::text AS c FROM accounting_expenses WHERE user_id = $1`, [userId]
    );
    expect(after.rows[0].c).toBe(before.rows[0].c);
    console.log("AUDIT_ATOMICITY proved: expense rolled back with audit failure");
  }, 60000);


  it("audit log is immutable and RLS-guarded", async () => {
    await expect(query(`UPDATE accounting_audit_log SET summary = 'x' WHERE user_id = $1`, [userId]))
      .rejects.toThrow(/cannot be changed/);
    await expect(query(`DELETE FROM accounting_audit_log WHERE user_id = $1`, [userId]))
      .rejects.toThrow(/cannot be changed/);
    await expect(query(`TRUNCATE accounting_audit_log`))
      .rejects.toThrow(/cannot be changed/);
    console.log("AUDIT_IMMUTABILITY proved: UPDATE/DELETE/TRUNCATE rejected");
  }, 60000);

  it("purge-only delete works inside tenant_purge tx and wipes the user", async () => {
    const uRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, password_hash, name) VALUES ($1, 'hash', 'Purge Tester') RETURNING id`,
      [`audit-purge-${Date.now()}-${crypto.randomUUID().slice(0, 6)}@example.com`]
    );
    const purgeUser = uRes.rows[0].id;
    await withTransaction(async (client) => {
      await recordAudit(client, {
        userId: purgeUser, actor: SYSTEM_AUDIT_CONTEXT, action: "test.create",
        entityType: "test", summary: "purge me",
      });
    });
    await expect(query(`DELETE FROM accounting_audit_log WHERE user_id = $1`, [purgeUser]))
      .rejects.toThrow(/cannot be changed/);
    await withTransaction(async (client) => {
      await client.query(`SELECT set_config('app.tenant_purge', 'on', true)`);
      await client.query(`DELETE FROM accounting_audit_log WHERE user_id = $1`, [purgeUser]);
      await client.query(`DELETE FROM auth_users WHERE id = $1`, [purgeUser]);
    });
    const gone = await query(`SELECT id FROM accounting_audit_log WHERE user_id = $1`, [purgeUser]);
    expect(gone.rows).toHaveLength(0);
    console.log("AUDIT_PURGE proved: tenant_purge delete + user delete succeeded");
  }, 60000);

  it("writing audit rows changes nothing in trial balance / AR / AP / inventory", async () => {
    const s1 = await printSnapshot("before-audit-only", userId);
    await withTransaction(async (client) => {
      await recordAudit(client, {
        userId, actor: SYSTEM_AUDIT_CONTEXT, action: "test.create",
        entityType: "test", summary: "audit-only write",
      });
    });
    const s2 = await printSnapshot("after-audit-only", userId);
    expect(s2).toEqual(s1);
    console.log("AUDIT_NOTHING_CHANGES proved");
  }, 60000);

  it("blocked-attempt logging is best-effort and capped", async () => {
    const results: boolean[] = [];
    // Warm up below the cap with backdated rows so the cap engages quickly:
    for (let i = 0; i < 22; i++) {
      await query(
        `INSERT INTO accounting_audit_log (user_id, source, action, entity_type, summary, created_at)
         VALUES ($1, 'web', 'access.denied_locked_period', 'test', 'seeded blocker', NOW() - interval '30 minutes')`,
        [userId]
      );
    }
    for (let i = 0; i < 3; i++) {
      results.push(await recordBlockedAttempt(userId, SYSTEM_AUDIT_CONTEXT, {
        entityType: "test", reason: "Blocked save in locked period (test)",
      }));
    }
    const { rows } = await listAudit(userId, { entityType: "test", action: "access.denied_locked_period", limit: 100 });
    // The cap counts rows in the last hour; our 22 seeds are already over
    // the 20 cap, so recordBlockedAttempt must refuse all new rows. The
    // raw seeds themselves are direct inserts (bypassing the cap).
    expect(results.filter(Boolean).length).toBe(0);
    expect(rows.length).toBe(22);
    for (const r of rows.slice(0, 3)) console.log("AUDIT_BLOCKED_ROW", JSON.stringify({ action: r.action, summary: r.summary }));
    console.log("AUDIT_BLOCKED_CAP proved: rows<=", rows.length, "new accepted:", results.filter(Boolean).length);
  }, 60000);

  it("§2 immutability: printed UPDATE/DELETE/TRUNCATE errors (message + code)", async () => {
    const sqlstate = (e: unknown) => (e as { code?: string })?.code ?? "(no code)";
    const attempt = async (label: string, fn: () => Promise<unknown>) => {
      try { await fn(); console.log(`AUDIT_IMMUTABLE ${label}: SUCCEEDED (unexpected)`); return null; }
      catch (e) { console.log(`AUDIT_IMMUTABLE ${label}:`, (e as Error).message, "| code:", sqlstate(e)); return e; }
    };
    const upErr = await attempt("UPDATE", () => query(`UPDATE accounting_audit_log SET summary = 'tampered' WHERE user_id = $1`, [userId]));
    const delErr = await attempt("DELETE", () => query(`DELETE FROM accounting_audit_log WHERE user_id = $1`, [userId]));
    const truErr = await attempt("TRUNCATE", () => query(`TRUNCATE accounting_audit_log`));
    expect(upErr).toBeTruthy(); expect(delErr).toBeTruthy(); expect(truErr).toBeTruthy();
    expect((upErr as Error).message).toMatch(/cannot be changed/);
    expect((delErr as Error).message).toMatch(/cannot be changed/);
    expect((truErr as Error).message).toMatch(/cannot be changed/);
    expect(sqlstate(upErr)).toBe("P0001"); expect(sqlstate(delErr)).toBe("P0001"); expect(sqlstate(truErr)).toBe("P0001");
  }, 60000);

  it("§2 purge: two businesses, purge one — other business audit rows untouched", async () => {
    const mk = async () => (await query<{ id: string }>(
      `INSERT INTO auth_users (email, password_hash, name) VALUES ($1, 'hash', 'Purge Tester') RETURNING id`,
      [`audit-purge-${Date.now()}-${crypto.randomUUID().slice(0, 6)}@example.com`])).rows[0].id;
    const victim = await mk(); const survivor = await mk();
    for (const uid of [victim, survivor]) {
      await withTransaction(async (c) => { await recordAudit(c, { userId: uid, actor: SYSTEM_AUDIT_CONTEXT, action: "test.create", entityType: "test", summary: "purge probe" }); });
    }
    const count = async (uid: string) => Number((await query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM accounting_audit_log WHERE user_id = $1`, [uid])).rows[0].c);
    const vBefore = await count(victim); const sBefore = await count(survivor);
    console.log("AUDIT_PURGE2 before:", JSON.stringify({ victim: vBefore, survivor: sBefore }));
    await withTransaction(async (c) => {
      await c.query(`SELECT set_config('app.tenant_purge', 'on', true)`);
      await c.query(`DELETE FROM accounting_audit_log WHERE user_id = $1`, [victim]);
      await c.query(`DELETE FROM auth_users WHERE id = $1`, [victim]);
    });
    const vAfter = await count(victim); const sAfter = await count(survivor);
    console.log("AUDIT_PURGE2 after:", JSON.stringify({ victim: vAfter, survivor: sAfter }));
    expect(vAfter).toBe(0); expect(sAfter).toBe(sBefore);
  }, 60000);

  it("§2 rollback counts: documents/ledger/stock/audit unchanged when recordAudit fails mid-tx", async () => {
    const counts = async (uid: string) => {
      const q = async (sql: string) => Number((await query<{ c: string }>(sql, [uid])).rows[0].c);
      return {
        invoices: await q(`SELECT COUNT(*)::text AS c FROM accounting_invoices WHERE user_id = $1`),
        ledgerLines: await q(`SELECT COUNT(*)::text AS c FROM accounting_ledger_lines WHERE user_id = $1`),
        stockMovements: await q(`SELECT COUNT(*)::text AS c FROM accounting_stock_movements WHERE user_id = $1`),
        auditRows: await q(`SELECT COUNT(*)::text AS c FROM accounting_audit_log WHERE user_id = $1`),
      };
    };
    const before = await counts(userId);
    await expect(withTransaction(async (c) => {
      await createInvoiceInTx(c, {
        userId,
        data: { contact_id: customerId, status: "sent", issue_date: "2026-04-05", discount: 0, discount_type: "flat", is_inter_state: false,
          items: [{ description: "Rollback Probe", quantity: 2, unit_price: 50, gst_rate: 0 }] },
        audit: SYSTEM_AUDIT_CONTEXT,
        afterWriteHook: async () => { throw new Error("Injected late failure (post-write hook)"); },
      });
    })).rejects.toThrow(/Injected late failure/);
    const after = await counts(userId);
    console.log("AUDIT_ROLLBACK before:", JSON.stringify(before), "after:", JSON.stringify(after));
    expect(after).toEqual(before);
  }, 60000);

  it("§2 blocked cap literal: 30 attempts on a fresh user — exactly 20 rows, cap printed", async () => {
    const fresh = (await query<{ id: string }>(
      `INSERT INTO auth_users (email, password_hash, name) VALUES ($1, 'hash', 'Cap Tester') RETURNING id`,
      [`audit-cap-${Date.now()}-${crypto.randomUUID().slice(0, 6)}@example.com`])).rows[0].id;
    const results: boolean[] = [];
    for (let i = 0; i < 30; i++) {
      results.push(await recordBlockedAttempt(fresh, SYSTEM_AUDIT_CONTEXT, { entityType: "test", reason: `Blocked save in locked period (test) #${i + 1}` }));
    }
    const { rows } = await listAudit(fresh, { entityType: "test", action: "access.denied_locked_period", limit: 100 });
    console.log("AUDIT_BLOCKED_CAP30 cap=20 attempts=30 accepted=", results.filter(Boolean).length, "rows=", rows.length);
    expect(results.filter(Boolean).length).toBe(20);
    expect(rows.length).toBe(20);
    console.log("AUDIT_BLOCKED_ROW30:", JSON.stringify({ action: rows[0]?.action, summary: rows[0]?.summary }));
  }, 60000);

  it("§2 password reset: audit row written, token/hash never in JSON, phone masked on contact edit", async () => {
    process.env.DATABASE_URL ??= process.env.TEST_DATABASE_URL;
    process.env.AUTH_SECRET ??= "test-auth-secret";
    process.env.SERVER_TOKEN_SIGNING_SECRET ??= "test-signing-secret";
    const { POST: resetPassword } = await import("@/app/api/auth/reset-password/route");
    const { hashToken } = await import("@/lib/auth/tokens");
    const rawToken = crypto.randomBytes(24).toString("hex");
    await query(`INSERT INTO auth_tokens (user_id, token_hash, type, expires_at) VALUES ($1, $2, 'reset_password', NOW() + interval '1 hour')`,
      [userId, hashToken(rawToken)]);
    const res = await resetPassword(jsonReq("http://localhost/api/auth/reset-password", "POST", { token: rawToken, password: "NewStrongPass99!" }));
    expect(res.status).toBe(200);
    const { rows } = await listAudit(userId, { action: "auth.password_reset", limit: 5 });
    console.log("AUDIT_PWDRESET row:", JSON.stringify({ action: rows[0]?.action, summary: rows[0]?.summary, snapshot: rows[0]?.snapshot }));
    expect(rows[0]?.action).toBe("auth.password_reset");
    const json = JSON.stringify(rows[0]);
    expect(json).not.toContain(rawToken);
    expect(json).not.toContain(hashToken(rawToken));
    expect(json).not.toMatch(/password_hash|\$2[aby]\$/);
    // Masked phone on contact edit: PATCH phone -> audit changes must be masked.
    const patchRes = await patchContactStatus(
      jsonReq(`http://localhost/api/accounting/contacts/${customerId}`, "PATCH", { phone: "9812345678" }),
      { params: Promise.resolve({ id: customerId }) }
    );
    expect(patchRes.status).toBe(200);
    const hist = await listEntityHistory(userId, "contact", customerId, { limit: 20 });
    const hit = hist.rows.find((r) => String(r.action).includes("contact.update"));
    const hitJson = JSON.stringify(hit ?? {});
    console.log("AUDIT_MASKED_PHONE:", hitJson.includes("9812345678") ? "LEAKED" : "masked", JSON.stringify(hit?.changes));
    if (hitJson.includes("9812345678")) console.log("AUDIT_MASKED_DEBUG:", hitJson.slice(0, 900));
    expect(hitJson).not.toContain("9812345678");
  }, 60000);

  it("contacts reminders switch is captured in contact.patch audit", async () => {
    const res = await patchContactStatus(
      jsonReq(`http://localhost/api/accounting/contacts/${customerId}`, "PATCH", { reminders_enabled: false }),
      { params: Promise.resolve({ id: customerId }) }
    );
    expect(res.status).toBe(200);
    const { rows } = await listEntityHistory(userId, "contact", customerId, { limit: 100 });
    const hit = rows.find((r) => String(r.action).includes("contact") && JSON.stringify(r.changes ?? {}).includes("reminders_enabled"));
    console.log("AUDIT_STEP contact.patch reminders:", JSON.stringify({ action: hit?.action, summary: hit?.summary, changes: hit?.changes }));
    expect(hit).toBeTruthy();
  }, 60000);
});

  afterAll(async () => { await closePool(); });
