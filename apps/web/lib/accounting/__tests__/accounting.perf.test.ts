import path from "path";
import crypto from "crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const RUN_PERF = process.env.RUN_PERF_TESTS === "1";

const mockState = vi.hoisted(() => ({
  userId: "",
  role: "owner" as "owner" | "accountant" | "staff",
}));

vi.mock("@/auth", () => ({
  auth: async () =>
    mockState.userId
      ? { user: { id: mockState.userId, role: mockState.role } }
      : null,
  normalizeUserRole: (r: unknown) =>
    r === "accountant" || r === "staff" ? r : "owner",
}));

import { closePool, getPool, query, withTransaction } from "@/lib/db";
import {
  ensureDefaultAccounts,
  getAccountBySystemKey,
  SYSTEM_KEYS,
} from "@/lib/accounting/chart";
import {
  confirmBankCsvImport,
  upsertBankAccountSettings,
} from "@/lib/accounting/bank-import";
import { suggestMatchesForStatementLines } from "@/lib/accounting/bank-match";
import {
  getBrs,
  getReconcilePreview,
  listBankAccountsSummary,
} from "@/lib/accounting/bank-reconcile";
import { parseBankCsvForImport } from "@/lib/accounting/bank-parse";
import { getReminderPreview, getReminderQueue } from "@/lib/accounting/reminders";

describe.skipIf(!RUN_PERF)("Accounting Performance Tests (RUN_PERF_TESTS=1 only)", () => {
  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      process.loadEnvFile(path.resolve(__dirname, "../../../.env"));
    }
  });

  afterAll(async () => {
    await closePool();
  });

it("Bank Reconciliation Performance: 20k ledger lines, 10k statement lines, 5k CSV import", async () => {
  let perfUserId = "";
  const uRes = await query<{ id: string }>(
    `INSERT INTO auth_users (email, name) VALUES ($1, 'Bank Perf User') RETURNING id`,
    [`bank-perf-${crypto.randomUUID()}@example.com`]
  );
  perfUserId = uRes.rows[0].id;

  try {
    await ensureDefaultAccounts(perfUserId);
    const bankAcc = await getAccountBySystemKey(perfUserId, SYSTEM_KEYS.BANK);
    const salesAcc = await getAccountBySystemKey(perfUserId, SYSTEM_KEYS.SALES);

    await upsertBankAccountSettings(perfUserId, bankAcc.id, {
      startDate: "2026-01-01",
      openingStatementBalancePaise: 0,
      isOwner: true,
    });

    // Seed 10,000 balanced ledger entries = 20,000 ledger lines (10,000 on bankAcc)
    await query(
      `WITH seq AS (
         SELECT g,
                gen_random_uuid() AS eid,
                ('2026-01-02'::date + (g % 200)) AS d
         FROM generate_series(1, 10000) g
       ),
       ins_e AS (
         INSERT INTO accounting_ledger_entries (id, user_id, entry_number, entry_date, narration, source_type, voucher_type)
         SELECT eid, $1, g, d, 'Perf entry ' || g, 'manual', 'journal'
         FROM seq
         RETURNING id, entry_number
       ),
       ins_l1 AS (
         INSERT INTO accounting_ledger_lines (user_id, account_id, entry_id, debit_paise, credit_paise)
         SELECT $1, $2, id, 10000 + entry_number, 0
         FROM ins_e
       )
       INSERT INTO accounting_ledger_lines (user_id, account_id, entry_id, debit_paise, credit_paise)
       SELECT $1, $3, id, 0, 10000 + entry_number
       FROM ins_e`,
      [perfUserId, bankAcc.id, salesAcc.id]
    );

    // Seed 10,000 statement lines via 2 x 5,000-row CSV imports
    const buildCsv5k = (offset: number) => {
      const rows = ["Date,Description,Amount"];
      for (let i = 1; i <= 5000; i += 1) {
        const day = ((i + offset) % 28) + 1;
        const month = (((i + offset) % 6) + 2);
        rows.push(
          `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/2026,"Perf Line ${
            i + offset
          }","${((10000 + i + offset) / 100).toFixed(2)}"`
        );
      }
      return rows.join("\n");
    };

    const tImpStart = Date.now();
    const imp1 = await confirmBankCsvImport(perfUserId, bankAcc.id, {
      fileName: "perf-5k-1.csv",
      csvText: buildCsv5k(0),
      mapping: {
        dateColumn: "Date",
        dateFormat: "DD/MM/YYYY",
        descriptionColumn: "Description",
        amountMode: "single",
        amountColumn: "Amount",
      },
      createdBy: perfUserId,
    });
    const import5kMs = Date.now() - tImpStart;
    expect(imp1.ok && imp1.importedCount).toBe(5000);

    await confirmBankCsvImport(perfUserId, bankAcc.id, {
      fileName: "perf-5k-2.csv",
      csvText: buildCsv5k(5000),
      mapping: {
        dateColumn: "Date",
        dateFormat: "DD/MM/YYYY",
        descriptionColumn: "Description",
        amountMode: "single",
        amountColumn: "Amount",
      },
      createdBy: perfUserId,
    });

    const tAccs = Date.now();
    await listBankAccountsSummary(perfUserId);
    const accountsListMs = Date.now() - tAccs;

    const page50Ids = (
      await query<{ id: string }>(
        `SELECT id FROM accounting_bank_statement_lines
         WHERE user_id = $1 AND account_id = $2 AND deleted_at IS NULL
         ORDER BY line_date DESC, line_no ASC LIMIT 50`,
        [perfUserId, bankAcc.id]
      )
    ).rows.map((r) => r.id);

    const tSug = Date.now();
    await suggestMatchesForStatementLines(perfUserId, bankAcc.id, page50Ids);
    const suggestions50Ms = Date.now() - tSug;

    const tPreview = Date.now();
    await getReconcilePreview(perfUserId, bankAcc.id, {
      endDate: "2026-08-31",
      closingBalancePaise: 0,
    });
    const reconcilePreviewMs = Date.now() - tPreview;

    const tBrs = Date.now();
    await getBrs(perfUserId, bankAcc.id, { asOf: "2026-08-31" });
    const brsMs = Date.now() - tBrs;

    const tUnmatchedLed = Date.now();
    await query(
      `SELECT l.id, e.entry_date::text, e.narration, (l.debit_paise - l.credit_paise)::bigint::text AS signed_paise
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
       LEFT JOIN accounting_bank_match_ledger_lines mll ON mll.ledger_line_id = l.id
       WHERE l.user_id = $1 AND l.account_id = $2 AND e.entry_date > '2026-03-31'::date AND mll.id IS NULL
       ORDER BY e.entry_date DESC, e.entry_number DESC
       LIMIT 50`,
      [perfUserId, bankAcc.id]
    );
    const unmatchedLedgerMs = Date.now() - tUnmatchedLed;

    const expRes = await query<{ "QUERY PLAN": string }>(
      `EXPLAIN (ANALYZE false)
       SELECT id, line_date, amount_paise
       FROM accounting_bank_statement_lines
       WHERE user_id = $1 AND account_id = $2 AND deleted_at IS NULL AND match_id IS NULL
       ORDER BY line_date DESC, line_no ASC LIMIT 50`,
      [perfUserId, bankAcc.id]
    );
    const expUnmatchedRes = await query<{ "QUERY PLAN": string }>(
      `EXPLAIN (ANALYZE false)
       SELECT l.id, e.entry_date, (l.debit_paise - l.credit_paise) AS signed_paise
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
       LEFT JOIN accounting_bank_match_ledger_lines mll ON mll.ledger_line_id = l.id
       WHERE l.user_id = $1 AND l.account_id = $2 AND e.entry_date > '2026-03-31'::date AND mll.id IS NULL
       ORDER BY e.entry_date DESC, e.entry_number DESC
       LIMIT 50`,
      [perfUserId, bankAcc.id]
    );

    expect(import5kMs).toBeLessThan(5000);
    expect(accountsListMs).toBeLessThan(1500);
    expect(suggestions50Ms).toBeLessThan(1500);
    expect(reconcilePreviewMs).toBeLessThan(1500);
    expect(brsMs).toBeLessThan(1500);
    expect(unmatchedLedgerMs).toBeLessThan(1500);
    expect(parseBankCsvForImport).toBeTruthy();

    console.log(
      "BANK_PERF:",
      JSON.stringify({
        import5kMs,
        accountsListMs,
        suggestions50Ms,
        reconcilePreviewMs,
        brsMs,
        unmatchedLedgerMs,
      })
    );
    console.log(
      "BANK_EXPLAIN:",
      expRes.rows.map((r) => r["QUERY PLAN"]).join(" | ")
    );
    console.log(
      "BANK_UNMATCHED_EXPLAIN:",
      expUnmatchedRes.rows.map((r) => r["QUERY PLAN"]).join(" | ")
    );
  } finally {
    if (perfUserId) {
      await withTransaction(async (client) => {
        await client.query(
          "ALTER TABLE accounting_ledger_lines DISABLE TRIGGER trg_block_ledger_lines_mutation"
        );
        await client.query(
          "ALTER TABLE accounting_ledger_entries DISABLE TRIGGER trg_guard_ledger_entries_mutation"
        );
        await client.query(`DELETE FROM accounting_bank_statement_lines WHERE user_id = $1`, [perfUserId]);
        await client.query(`DELETE FROM accounting_bank_imports WHERE user_id = $1`, [perfUserId]);
        await client.query(`DELETE FROM accounting_bank_account_settings WHERE user_id = $1`, [perfUserId]);
        await client.query(`DELETE FROM accounting_ledger_lines WHERE user_id = $1`, [perfUserId]);
        await client.query(`DELETE FROM accounting_ledger_entries WHERE user_id = $1`, [perfUserId]);
        await client.query(
          "ALTER TABLE accounting_ledger_lines ENABLE TRIGGER trg_block_ledger_lines_mutation"
        );
        await client.query(
          "ALTER TABLE accounting_ledger_entries ENABLE TRIGGER trg_guard_ledger_entries_mutation"
        );
        await client.query(`DELETE FROM auth_users WHERE id = $1`, [perfUserId]);
      });
    }
  }
}, 90000);

it("Payment Reminders Performance: 20,000 invoices across 500 customers", async () => {
  let perfUserId = "";
  const uRes = await query<{ id: string }>(
    `INSERT INTO auth_users (email, name) VALUES ($1, 'Rem Perf User') RETURNING id`,
    [`rem-perf-${crypto.randomUUID()}@example.com`]
  );
  perfUserId = uRes.rows[0].id;

  try {
    await ensureDefaultAccounts(perfUserId);

    // Seed 500 customers
    const custRes = await query<{ id: string }>(
      `INSERT INTO accounting_contacts (user_id, type, name, phone, is_active, reminders_enabled)
       SELECT $1::uuid, 'customer', 'Perf Customer ' || gs::text, '+9198000' || LPAD(gs::text, 5, '0'), TRUE, TRUE
       FROM generate_series(1, 500) AS gs
       RETURNING id`,
      [perfUserId]
    );
    const custIds = custRes.rows.map((r) => r.id);

    // Seed 20,000 overdue invoices across those 500 customers
    await query(
      `INSERT INTO accounting_invoices (
         user_id, contact_id, invoice_number, status, issue_date, due_date, total
       )
       SELECT $1::uuid,
              ($2::uuid[])[((gs - 1) % 500) + 1],
              'P-INV-' || gs::text,
              'sent',
              '2026-07-01'::date,
              '2026-07-15'::date,
              1000.00
       FROM generate_series(1, 20000) AS gs`,
      [perfUserId, custIds]
    );

    // Normal stats maintenance after bulk seed (autovacuum ANALYZE in prod)
    await query(`ANALYZE accounting_invoices`);
    await query(`ANALYZE accounting_contacts`);

    // Query counter: wrap pool.query to count statements per queue request.
    const pool = getPool();
    const origQuery = pool.query.bind(pool);
    let stmtCount = 0;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (pool as any).query = (...args: any[]) => { stmtCount += 1; return (origQuery as any)(...args); };
    const tQ = Date.now();
    let qRes: Awaited<ReturnType<typeof getReminderQueue>>;
    try {
      qRes = await getReminderQueue(perfUserId, {
        asOf: "2026-08-20",
        page: 1,
        pageSize: 25,
      });
    } finally {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (pool as any).query = origQuery;
    }
    const queueMs = Date.now() - tQ;
    const queueQueryCount = stmtCount;
    console.log("REM_QUEUE_QUERY_COUNT:", JSON.stringify({ queueQueryCount, queueMs, note: "before-rewrite-was-7 (settings+totalsCTE+pageCTE+invoices+credits+advances+lastlogs); after-rewrite=2 (settings+1 set-based main)" }));
    expect(qRes.total).toBe(500);
    expect(qRes.rows.length).toBe(25);

    const tP = Date.now();
    const pRes = await getReminderPreview(perfUserId, custIds[0], {
      asOf: "2026-08-20",
    });
    const previewMs = Date.now() - tP;
    expect(pRes.invoices.length).toBe(40);

    const expQ = await query<{ "QUERY PLAN": string }>(
      `EXPLAIN (ANALYZE false)
       SELECT i.contact_id, SUM(ROUND(i.total * 100)::bigint) AS total_due
       FROM accounting_invoices i
       INNER JOIN accounting_contacts c ON c.id = i.contact_id
       WHERE i.user_id = $1
         AND c.user_id = $1
         AND i.deleted_at IS NULL
         AND c.deleted_at IS NULL
         AND c.is_active = TRUE
         AND c.reminders_enabled = TRUE
         AND c.type IN ('customer', 'both')
         AND i.status IN ('sent', 'partially_paid', 'paid')
         AND i.issue_date <= '2026-08-20'::date
       GROUP BY i.contact_id`,
      [perfUserId]
    );

    expect(queueMs).toBeLessThan(1500);
    expect(previewMs).toBeLessThan(1500);

    console.log("REM_PERF:", JSON.stringify({ queueMs, previewMs }));
    console.log(
      "REM_EXPLAIN:",
      expQ.rows.map((r) => r["QUERY PLAN"]).join(" | ")
    );
    // Server compute vs round-trip: EXPLAIN ANALYZE reports server execution
    // time; queueMs above is wall-clock incl. network. Difference ~= round-trip.
    const expAnalyze = await query<{ "QUERY PLAN": string }>(
      `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
       SELECT i.contact_id, SUM(ROUND(i.total * 100)::bigint) AS total_due
       FROM accounting_invoices i
       INNER JOIN accounting_contacts c ON c.id = i.contact_id AND c.user_id = i.user_id
       WHERE i.user_id = $1
         AND c.user_id = $1
         AND i.deleted_at IS NULL
         AND c.deleted_at IS NULL
         AND c.is_active = TRUE
         AND c.reminders_enabled = TRUE
         AND c.type IN ('customer', 'both')
         AND i.status IN ('sent', 'partially_paid', 'paid')
         AND i.issue_date <= '2026-08-20'::date
       GROUP BY i.contact_id`,
      [perfUserId]
    );
    const analyzeText = expAnalyze.rows.map((r) => r["QUERY PLAN"]).join("\n");
    console.log("REM_EXPLAIN_ANALYZE:", analyzeText);
    console.log("REM_TIMING_SPLIT:", JSON.stringify({ queueWallMs: queueMs, note: "server execution time in REM_EXPLAIN_ANALYZE Execution Time line; roundTripApproxMs = queueWallMs - serverExecMs" }));
  } finally {
    if (perfUserId) {
      await query(`DELETE FROM accounting_invoices WHERE user_id = $1`, [perfUserId]);
      await query(`DELETE FROM auth_users WHERE id = $1`, [perfUserId]);
    }
  }
}, 60000);
});
