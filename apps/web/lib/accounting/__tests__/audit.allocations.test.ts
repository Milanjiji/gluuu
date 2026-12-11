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
import { ensureDefaultAccounts } from "@/lib/accounting/chart";
import { createInvoiceInTx } from "@/lib/accounting/invoices";
import { SYSTEM_AUDIT_CONTEXT } from "@/lib/accounting/audit";
import { POST as createCreditNote } from "@/app/api/accounting/credit-notes/route";
import { POST as allocateCreditNote } from "@/app/api/accounting/credit-notes/[id]/allocations/route";
import { POST as createBill } from "@/app/api/accounting/bills/route";
import { POST as createVendorCredit } from "@/app/api/accounting/vendor-credits/route";
import { POST as allocateVendorCredit } from "@/app/api/accounting/vendor-credits/[id]/allocations/route";

function jsonReq(url: string, body: unknown) {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe.skipIf(!RUN_DB)("Audit allocations proofs (RUN_DB_TESTS=1 only)", () => {
  let userId = "";
  let customerId = "";
  let vendorId = "";
  let invoiceId = "";

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      process.loadEnvFile(path.resolve(__dirname, "../../../.env"));
    }
    const u = await query<{ id: string }>(
      `INSERT INTO auth_users (email, password_hash, name) VALUES ($1, 'hash', 'Allocations Tester') RETURNING id`,
      [`audit-alloc-${Date.now()}-${crypto.randomUUID().slice(0, 6)}@example.com`]
    );
    userId = u.rows[0].id;
    mockState.userId = userId;
    mockState.role = "owner";
    await ensureDefaultAccounts(userId);
    const mkContact = async (type: string, name: string) =>
      (await query<{ id: string }>(
        `INSERT INTO accounting_contacts (user_id, type, name) VALUES ($1, $2, $3) RETURNING id`,
        [userId, type, name]
      )).rows[0].id;
    customerId = await mkContact("customer", "Alloc Customer");
    vendorId = await mkContact("vendor", "Alloc Vendor");
    invoiceId = await withTransaction(async (client) => {
      const r = await createInvoiceInTx(client, {
        userId,
        data: {
          contact_id: customerId, status: "sent", issue_date: "2026-04-01",
          discount: 0, discount_type: "flat", is_inter_state: false,
          items: [{ description: "Alloc Widget", quantity: 10, unit_price: 100, gst_rate: 0 }],
        },
        audit: SYSTEM_AUDIT_CONTEXT,
      });
      if ("error" in r) throw new Error(r.error);
      return r.invoice.id;
    });
    console.log("ALLOC_SETUP:", JSON.stringify({ customerId, vendorId, invoiceId }));
  });

  afterAll(async () => { await closePool(); });

  it("credit-note allocation writes credit_note.allocate audit row", async () => {
    const cnRes = await createCreditNote(jsonReq("http://localhost/api/accounting/credit-notes", {
      contact_id: customerId, status: "open",
      items: [{ description: "Alloc CN Line", quantity: 2, unit_price: 100, gst_rate: 0 }],
    }));
    expect(cnRes.status).toBe(201);
    const cnBody = await cnRes.json();
    const creditNoteId = cnBody.credit_note?.id ?? cnBody.creditNote?.id;
    console.log("ALLOC_CN_CREATE:", cnRes.status, JSON.stringify(cnBody).slice(0, 200));
    expect(creditNoteId).toBeTruthy();

    const allocRes = await allocateCreditNote(
      jsonReq(`http://localhost/api/accounting/credit-notes/${creditNoteId}/allocations`, { invoice_id: invoiceId, amount: 150 }),
      { params: Promise.resolve({ id: creditNoteId }) }
    );
    const allocBody = await allocRes.json();
    console.log("ALLOC_CN_ALLOCATE:", allocRes.status, JSON.stringify(allocBody).slice(0, 250));
    expect(allocRes.status).toBe(201);

    const { rows } = await query<{ action: string; summary: string }>(
      `SELECT action, summary FROM accounting_audit_log WHERE user_id = $1 AND action = 'credit_note.allocate' ORDER BY seq DESC LIMIT 1`,
      [userId]
    );
    console.log("ALLOC_CN_AUDIT:", JSON.stringify(rows[0]));
    expect(rows[0]?.action).toBe("credit_note.allocate");
  }, 60000);

  it("vendor-credit allocation writes vendor_credit.allocate audit row", async () => {
    const billRes = await createBill(jsonReq("http://localhost/api/accounting/bills", {
      contact_id: vendorId, bill_number: "ALLOC-BILL-1", status: "open",
      items: [{ description: "Alloc Bill Line", quantity: 10, unit_price: 100, gst_rate: 0 }],
    }));
    expect(billRes.status).toBe(201);
    const billBody = await billRes.json();
    const billId = billBody.bill?.id;
    console.log("ALLOC_BILL_CREATE:", billRes.status, "billId:", billId);
    expect(billId).toBeTruthy();

    const vcRes = await createVendorCredit(jsonReq("http://localhost/api/accounting/vendor-credits", {
      contact_id: vendorId, status: "open",
      items: [{ description: "Alloc VC Line", quantity: 2, unit_price: 100, gst_rate: 0 }],
    }));
    expect(vcRes.status).toBe(201);
    const vcBody = await vcRes.json();
    const vendorCreditId = vcBody.vendor_credit?.id ?? vcBody.vendorCredit?.id;
    console.log("ALLOC_VC_CREATE:", vcRes.status, JSON.stringify(vcBody).slice(0, 200));
    expect(vendorCreditId).toBeTruthy();

    const allocRes = await allocateVendorCredit(
      jsonReq(`http://localhost/api/accounting/vendor-credits/${vendorCreditId}/allocations`, { bill_id: billId, amount: 120 }),
      { params: Promise.resolve({ id: vendorCreditId }) }
    );
    const allocBody = await allocRes.json();
    console.log("ALLOC_VC_ALLOCATE:", allocRes.status, JSON.stringify(allocBody).slice(0, 250));
    expect(allocRes.status).toBe(201);

    const { rows } = await query<{ action: string; summary: string }>(
      `SELECT action, summary FROM accounting_audit_log WHERE user_id = $1 AND action = 'vendor_credit.allocate' ORDER BY seq DESC LIMIT 1`,
      [userId]
    );
    console.log("ALLOC_VC_AUDIT:", JSON.stringify(rows[0]));
    expect(rows[0]?.action).toBe("vendor_credit.allocate");
  }, 60000);
});
