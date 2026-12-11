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
import {
  confirmBankCsvImport, undoBankImport, upsertBankAccountSettings, BankError,
} from "@/lib/accounting/bank-import";
import { createEntryFromStatementLineInTx } from "@/lib/accounting/bank-match";
import { SYSTEM_AUDIT_CONTEXT } from "@/lib/accounting/audit";
import type { BankCsvMapping } from "@/lib/accounting/bank-parse";

const MAPPING: BankCsvMapping = {
  dateColumn: "Date",
  dateFormat: "DD/MM/YYYY",
  descriptionColumn: "Narration",
  referenceColumn: "Ref No",
  amountMode: "single",
  amountColumn: "Amount",
  balanceColumn: "Balance",
};

const CSV_V1 = [
  "Date,Narration,Ref No,Amount,Balance",
  "05/04/2026,NEFT Received,REF001,1000.00,51000.00",
  "06/04/2026,Office rent,-500.00,50500.00",
].join("\n").replace("Office rent,-500.00", "Office rent,REF002,-500.00");

const CSV_OVERLAP = [
  "Date,Narration,Ref No,Amount,Balance",
  "05/04/2026,NEFT Received,REF001,1000.00,51000.00",
  "07/04/2026,NEFT Received 2,REF003,2000.00,52500.00",
].join("\n");

describe.skipIf(!RUN_DB)("Bank §9 proofs (RUN_DB_TESTS=1 only)", () => {
  let userId = "";
  let bankId = "";
  let customerId = "";
  let invoiceId = "";
  let firstImportId = "";

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      process.loadEnvFile(path.resolve(__dirname, "../../../.env"));
    }
    const u = await query<{ id: string }>(
      `INSERT INTO auth_users (email, password_hash, name) VALUES ($1, 'hash', 'Bank Tester') RETURNING id`,
      [`audit-bank-${Date.now()}-${crypto.randomUUID().slice(0, 6)}@example.com`]
    );
    userId = u.rows[0].id;
    mockState.userId = userId;
    mockState.role = "owner";
    await ensureDefaultAccounts(userId);
    bankId = (await getAccountBySystemKey(userId, SYSTEM_KEYS.BANK))!.id;

    await upsertBankAccountSettings(userId, bankId, {
      startDate: "2026-04-01",
      openingStatementBalancePaise: 5000000,
      isOwner: true,
      audit: SYSTEM_AUDIT_CONTEXT,
    });

    const c = await query<{ id: string }>(
      `INSERT INTO accounting_contacts (user_id, type, name) VALUES ($1, 'customer', 'Bank Customer') RETURNING id`,
      [userId]
    );
    customerId = c.rows[0].id;
    invoiceId = await withTransaction(async (client) => {
      const r = await createInvoiceInTx(client, {
        userId,
        data: {
          contact_id: customerId, status: "sent", issue_date: "2026-04-04",
          discount: 0, discount_type: "flat", is_inter_state: false,
          items: [{ description: "Bank Widget", quantity: 10, unit_price: 100, gst_rate: 0 }],
        },
        audit: SYSTEM_AUDIT_CONTEXT,
      });
      if ("error" in r) throw new Error(r.error);
      return r.invoice.id;
    });
    console.log("BANK_SETUP", JSON.stringify({ bankId, customerId, invoiceId }));
  });

  afterAll(async () => { await closePool(); });

  it("first import inserts rows; identical re-import reports duplicates", async () => {
    const r1 = await confirmBankCsvImport(userId, bankId, {
      fileName: "statement-apr.csv", csvText: CSV_V1, mapping: MAPPING,
      createdBy: userId, audit: SYSTEM_AUDIT_CONTEXT,
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) throw new Error("first import failed");
    firstImportId = r1.importId;
    console.log("PROOF bank.first_import:", JSON.stringify({ imported: r1.importedCount, dup: r1.duplicateCount, skipped: r1.skippedCount }));
    expect(r1.importedCount).toBeGreaterThan(0);

    const r2 = await confirmBankCsvImport(userId, bankId, {
      fileName: "statement-apr.csv", csvText: CSV_V1, mapping: MAPPING,
      createdBy: userId, audit: SYSTEM_AUDIT_CONTEXT,
    });
    expect(r2.ok).toBe(true);
    if (!r2.ok) throw new Error("re-import failed");
    console.log("PROOF bank.reimport_same:", JSON.stringify({ imported: r2.importedCount, dup: r2.duplicateCount }));
    expect(r2.importedCount).toBe(0);
    expect(r2.duplicateCount).toBe(r1.importedCount);
  }, 60000);

  it("overlapping import adds only the new line", async () => {
    const r = await confirmBankCsvImport(userId, bankId, {
      fileName: "statement-apr2.csv", csvText: CSV_OVERLAP, mapping: MAPPING,
      createdBy: userId, audit: SYSTEM_AUDIT_CONTEXT,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error("overlap import failed");
    console.log("PROOF bank.overlap:", JSON.stringify({ imported: r.importedCount, dup: r.duplicateCount }));
    expect(r.importedCount).toBe(1);
    expect(r.duplicateCount).toBe(1);
  }, 60000);

  it("creates a received payment from a statement line; second create hits overlap guard", async () => {
    const line = await query<{ id: string }>(
      `SELECT id FROM accounting_bank_statement_lines
       WHERE user_id = $1 AND account_id = $2 AND deleted_at IS NULL AND amount_paise = 100000
       ORDER BY line_date LIMIT 1`,
      [userId, bankId]
    );
    expect(line.rows.length).toBe(1);
    const stmtLineId = line.rows[0].id;

    const invBefore = (await query<{ status: string }>(`SELECT status FROM accounting_invoices WHERE id = $1`, [invoiceId])).rows[0];
    console.log("PROOF bank.invoice_status_before_payment:", invBefore?.status);
    const created = await withTransaction(async (client) =>
      createEntryFromStatementLineInTx(client, {
        userId, accountId: bankId, statementLineId: stmtLineId,
        input: { kind: "payment_received", contact_id: customerId, invoice_id: invoiceId },
        createdBy: userId, audit: SYSTEM_AUDIT_CONTEXT,
      })
    );
    console.log("PROOF bank.from_line_payment:", JSON.stringify(created));
    expect(created.documentType).toBe("payment");

    let err: unknown;
    try {
      await withTransaction(async (client) =>
        createEntryFromStatementLineInTx(client, {
          userId, accountId: bankId, statementLineId: stmtLineId,
          input: { kind: "payment_received", contact_id: customerId, invoice_id: invoiceId },
          createdBy: userId, audit: SYSTEM_AUDIT_CONTEXT,
        })
      );
    } catch (e) { err = e; }
    expect(err).toBeInstanceOf(BankError);
    expect((err as BankError).statusCode).toBe(409);
    console.log("PROOF bank.overlap_guard_409:", (err as Error).message);
    const invAfter = (await query<{ status: string }>(`SELECT status FROM accounting_invoices WHERE id = $1`, [invoiceId])).rows[0];
    console.log("PROOF bank.invoice_status_after_payment:", invAfter?.status);
    expect(invAfter?.status).toBe("paid");
  }, 60000);

  it("undo of a matched import is refused with 409", async () => {
    let err: unknown;
    try {
      await undoBankImport(userId, bankId, firstImportId, SYSTEM_AUDIT_CONTEXT);
    } catch (e) { err = e; }
    expect(err).toBeInstanceOf(BankError);
    expect((err as BankError).statusCode).toBe(409);
    console.log("PROOF bank.undo_blocked_409:", (err as Error).message);

    const auditRows = await query<{ action: string; summary: string }>(
      `SELECT action, summary FROM accounting_audit_log
       WHERE user_id = $1 AND action LIKE 'bank.%' ORDER BY seq`,
      [userId]
    );
    console.log("PROOF bank.audit_rows:", JSON.stringify(auditRows.rows.slice(0, 6)));
    expect(auditRows.rows.some((r) => r.action === "bank.import_confirmed")).toBe(true);
    expect(auditRows.rows.some((r) => r.action === "bank.entry_created")).toBe(true);
  }, 60000);
});

