import path from "path";
import crypto from "crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const RUN_PERF =
  process.env.RUN_PERF_TESTS === "1" || process.env.RUN_DB_TESTS === "1";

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
import { buildAuditContext, listAudit, listEntityHistory, SYSTEM_AUDIT_CONTEXT } from "@/lib/accounting/audit";

describe.skipIf(!RUN_PERF)("Audit perf (RUN_PERF_TESTS=1 only)", () => {
  let userId = "";
  let customerId = "";
  let cashId = "";

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      process.loadEnvFile(path.resolve(__dirname, "../../../.env"));
    }
    const u = await query<{ id: string }>(
      `INSERT INTO auth_users (email, password_hash, name) VALUES ($1, 'hash', 'Perf Tester') RETURNING id`,
      [`audit-perf-${Date.now()}-${crypto.randomUUID().slice(0, 6)}@example.com`]
    );
    userId = u.rows[0].id;
    mockState.userId = userId;
    mockState.role = "owner";
    await ensureDefaultAccounts(userId);
    cashId = (await getAccountBySystemKey(userId, SYSTEM_KEYS.CASH))!.id;
    const c = await query<{ id: string }>(
      `INSERT INTO accounting_contacts (user_id, type, name) VALUES ($1, 'customer', 'Perf Customer') RETURNING id`,
      [userId]
    );
    customerId = c.rows[0].id;
  });

  afterAll(async () => { await closePool(); });

  it("seeds 200k audit rows, EXPLAINs list query, measures invoice-create overhead", async () => {
    const t0 = Date.now();
    // Bulk-seed 200k rows for this user (bypasses app writer for speed).
    await query(
      `INSERT INTO accounting_audit_log (user_id, actor_user_id, actor_label, source, action, entity_type, entity_id, summary)
       SELECT $1, $1, 'Perf Tester', 'web', 'perf.seed', 'perf', gen_random_uuid(), 'seed ' || g
       FROM generate_series(1, 200000) AS g`,
      [userId]
    );
    console.log("PERF_SEED_MS:", Date.now() - t0);

    const explain = await query<{ "QUERY PLAN": string }>(
      `EXPLAIN (FORMAT TEXT) SELECT * FROM accounting_audit_log
       WHERE user_id = $1 ORDER BY seq DESC LIMIT 51`,
      [userId]
    );
    const plan = explain.rows.map((r) => r["QUERY PLAN"]).join("\n");
    console.log("PERF_EXPLAIN:\n", plan.slice(0, 1200));
    expect(plan.toLowerCase()).toContain("index");

    const t1 = Date.now();
    const page = await listAudit(userId, { limit: 50 });
    console.log("PERF_LIST50_MS:", Date.now() - t1, "rows:", page.rows.length);
    expect(page.rows.length).toBe(50);

    expect(cashId).toBeTruthy();
    const ctx = await buildAuditContext(new Request("http://localhost/api/accounting/invoices", { method: "POST" }));
    const mk = (audit: typeof ctx | null) => withTransaction(async (client) => {
      const r = await createInvoiceInTx(client, {
        userId,
        data: {
          contact_id: customerId, status: "draft", issue_date: "2026-04-05",
          discount: 0, discount_type: "flat", is_inter_state: false,
          items: [{ description: "Perf Widget", quantity: 1, unit_price: 10, gst_rate: 18 }],
        },
        audit,
      });
      if ("error" in r) throw new Error(r.error);
      return r.invoice.id;
    });
    const tBase = Date.now();
    await mk(null);
    const baseMs = Date.now() - tBase;
    const tAud = Date.now();
    await mk(ctx);
    const audMs = Date.now() - tAud;
    // Audit write happens in the same tx; record both numbers (no hard fail
    // on noisy CI, but log the overhead for review).
    console.log(`PERF_INVOICE_CREATE baseMs=${baseMs} auditMs=${audMs} overheadMs=${audMs - baseMs}`);
    void SYSTEM_AUDIT_CONTEXT;

    // §3a: average create time over 200 invoices, audit ON vs OFF.
    const N = 200;
    const timeCreates = async (audit: typeof ctx | null) => {
      const t = Date.now();
      for (let i = 0; i < N; i++) await mk(audit);
      return Date.now() - t;
    };
    const offMs = await timeCreates(null);
    const onMs = await timeCreates(ctx);
    const avgOff = (offMs / N).toFixed(2);
    const avgOn = (onMs / N).toFixed(2);
    const avgOverhead = ((onMs - offMs) / N).toFixed(2);
    console.log(
      `PERF_200_INVOICES n=${N} auditOffMs=${offMs} auditOnMs=${onMs} avgOffMs=${avgOff} avgOnMs=${avgOn} avgOverheadMs=${avgOverhead}`
    );
    expect(onMs).toBeGreaterThan(0);

    // §3b: deep cursor page at ~200k rows (cold + warm EXPLAIN ANALYZE).
    const runExplain = async (label: string, sql: string, params: unknown[]) => {
      for (const pass of ["cold", "warm"] as const) {
        const r = await query<{ "QUERY PLAN": string }>(`EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) ${sql}`, params);
        const text = r.rows.map((x) => x["QUERY PLAN"]).join("\n");
        const execLine = text.split("\n").find((l) => l.includes("Execution Time")) ?? "";
        console.log(`PERF_EXPLAIN_ANALYZE ${label} ${pass}: ${execLine.trim()}`);
        if (pass === "warm") console.log(`PERF_PLAN ${label}:\n` + text.slice(0, 900));
        expect(text.toLowerCase()).toContain("index");
      }
    };

    // Cursor: seq just above the 150000th-from-top row => deep into the log.
    const deepSeqRes = await query<{ seq: string }>(
      `SELECT seq FROM accounting_audit_log WHERE user_id = $1 ORDER BY seq DESC OFFSET 150000 LIMIT 1`,
      [userId]
    );
    const deepSeq = deepSeqRes.rows[0]?.seq;
    console.log("PERF_DEEP_CURSOR_SEQ:", deepSeq);
    expect(deepSeq).toBeTruthy();

    await runExplain(
      "deep_cursor_page",
      `SELECT * FROM accounting_audit_log WHERE user_id = $1 AND seq < $2 ORDER BY seq DESC LIMIT 51`,
      [userId, deepSeq]
    );

    // Functional deep-cursor timing via listAudit cursor walk (3 pages past deep seq).
    {
      const t = Date.now();
      const deepPage = await listAudit(userId, { limit: 50, cursor: (await import("@/lib/accounting/audit")).encodeAuditCursor(deepSeq!) });
      console.log(`PERF_DEEP_CURSOR_MS: ${Date.now() - t} rows=${deepPage.rows.length} hasMore=${deepPage.hasMore}`);
      expect(deepPage.rows.length).toBe(50);
    }

    // §3c: entity-history lookup (entity has exactly 1 seeded row -> index path).
    const histRow = await query<{ entity_id: string }>(
      `SELECT entity_id FROM accounting_audit_log WHERE user_id = $1 AND action = 'perf.seed' ORDER BY seq DESC LIMIT 1`,
      [userId]
    );
    const entityId = histRow.rows[0].entity_id;
    await runExplain(
      "entity_history",
      `SELECT * FROM accounting_audit_log WHERE user_id = $1 AND entity_type = 'perf' AND entity_id = $2 ORDER BY seq DESC LIMIT 51`,
      [userId, entityId]
    );
    {
      const t = Date.now();
      const hist = await listEntityHistory(userId, "perf", entityId, { limit: 50 });
      console.log(`PERF_ENTITY_HISTORY_MS: ${Date.now() - t} rows=${hist.rows.length}`);
      expect(hist.rows.length).toBe(1);
    }

    // §3d: filtered search at 200k rows (action filter + ILIKE text search).
    await runExplain(
      "filtered_action",
      `SELECT * FROM accounting_audit_log WHERE user_id = $1 AND action = 'perf.seed' ORDER BY seq DESC LIMIT 51`,
      [userId]
    );
    await runExplain(
      "filtered_q_ilike",
      `SELECT * FROM accounting_audit_log WHERE user_id = $1 AND (entity_label ILIKE $2 OR summary ILIKE $2 OR action ILIKE $2) ORDER BY seq DESC LIMIT 51`,
      [userId, "%seed 199999%"]
    );
    {
      const t = Date.now();
      const filtered = await listAudit(userId, { action: "perf.seed", limit: 50 });
      console.log(`PERF_FILTERED_ACTION_MS: ${Date.now() - t} rows=${filtered.rows.length}`);
      expect(filtered.rows.length).toBe(50);
      const t2 = Date.now();
      const q = await listAudit(userId, { q: "seed 199999", limit: 50 });
      console.log(`PERF_FILTERED_Q_MS: ${Date.now() - t2} rows=${q.rows.length}`);
      // summary 'seed 199999' exists (g=199999 in 1..200000) -> exactly that row matches
      expect(q.rows.length).toBeGreaterThanOrEqual(1);
    }
  }, 300000);
});
