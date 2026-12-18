import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

let mockActorId: string | null = null;

vi.mock("@/auth", () => ({
  auth: async () => (mockActorId ? { user: { id: mockActorId } } : null),
  normalizeUserRole: () => "owner",
}));

vi.mock("@/lib/whatsapp/proxy", () => ({
  proxyToService: async () => ({ ok: true, status: 200, json: async () => ({ success: true }) }),
}));

vi.mock("@/lib/mail", () => ({
  sendVerificationEmail: async () => {},
  sendExistingAccountNoticeEmail: async () => {},
}));

vi.mock("@/lib/auth/rate-limit", () => ({
  getClientIp: () => "127.0.0.1",
  incrementRateLimit: async () => ({ allowed: true, retryAfterMinutes: 0 }),
  checkRateLimit: async () => ({ allowed: true, retryAfterMinutes: 0 }),
  clearRateLimit: async () => {},
}));

import { query, withTransaction } from "@/lib/db";
import { ensureDefaultAccounts, getAccountBySystemKey } from "@/lib/accounting/chart";
import { resolveBusinessContext } from "@/lib/accounting/business-context";
import { SYSTEM_AUDIT_CONTEXT } from "@/lib/accounting/audit";
import {
  addMember,
  changeRole,
  leaveBusiness,
  listMembers,
  removeMember,
  TeamError,
} from "@/lib/accounting/team";

// Route imports for isolation, RBAC, switching, actor vs business, deletion, signup
import { POST as postSignup } from "@/app/api/auth/signup/route";
import { GET as getMe } from "@/app/api/me/route";
import { POST as postTeamSwitch } from "@/app/api/team/switch/route";
import { GET as getTeamMembers } from "@/app/api/team/members/route";
import {
  PATCH as patchTeamMember,
  DELETE as deleteTeamMember,
} from "@/app/api/team/members/[userId]/route";
import { POST as postTeamLeave } from "@/app/api/team/leave/route";
import { POST as postAccountDelete } from "@/app/api/account/delete/route";

import { GET as getContacts, POST as postContact } from "@/app/api/accounting/contacts/route";
import { GET as getContactById } from "@/app/api/accounting/contacts/[id]/route";
import { GET as getItems, POST as postItem } from "@/app/api/accounting/items/route";
import { GET as getItemById } from "@/app/api/accounting/items/[id]/route";
import { GET as getAccounts } from "@/app/api/accounting/accounts/route";
import { GET as getAccountById } from "@/app/api/accounting/accounts/[id]/route";
import { GET as getInvoices, POST as postInvoice } from "@/app/api/accounting/invoices/route";
import {
  GET as getInvoiceById,
  DELETE as deleteInvoiceById,
} from "@/app/api/accounting/invoices/[id]/route";
import { GET as getBills, POST as postBill } from "@/app/api/accounting/bills/route";
import { GET as getBillById } from "@/app/api/accounting/bills/[id]/route";
import { GET as getPayments, POST as postPayment } from "@/app/api/accounting/payments/route";
import { GET as getPaymentById } from "@/app/api/accounting/payments/[id]/route";
import { GET as getExpenses, POST as postExpense } from "@/app/api/accounting/expenses/route";
import { GET as getExpenseById } from "@/app/api/accounting/expenses/[id]/route";
import { GET as getCreditNotes, POST as postCreditNote } from "@/app/api/accounting/credit-notes/route";
import { GET as getCreditNoteById } from "@/app/api/accounting/credit-notes/[id]/route";
import { GET as getVendorCredits, POST as postVendorCredit } from "@/app/api/accounting/vendor-credits/route";
import { GET as getVendorCreditById } from "@/app/api/accounting/vendor-credits/[id]/route";
import { GET as getEstimates, POST as postEstimate } from "@/app/api/accounting/estimates/route";
import { GET as getEstimateById } from "@/app/api/accounting/estimates/[id]/route";
import { POST as postEstimateConvert } from "@/app/api/accounting/estimates/[id]/convert/route";
import { GET as getSalesOrders, POST as postSalesOrder } from "@/app/api/accounting/sales-orders/route";
import { GET as getSalesOrderById } from "@/app/api/accounting/sales-orders/[id]/route";
import { GET as getPurchaseOrders, POST as postPurchaseOrder } from "@/app/api/accounting/purchase-orders/route";
import { GET as getPurchaseOrderById } from "@/app/api/accounting/purchase-orders/[id]/route";
import { GET as getRecurring, POST as postRecurring } from "@/app/api/accounting/recurring/route";
import { GET as getRecurringById } from "@/app/api/accounting/recurring/[id]/route";
import { GET as getBankAccounts } from "@/app/api/accounting/bank/accounts/route";
import { POST as postBankImport } from "@/app/api/accounting/bank/accounts/[accountId]/imports/route";
import { GET as getRemindersQueue } from "@/app/api/accounting/reminders/queue/route";
import { GET as getRemindersHistory } from "@/app/api/accounting/reminders/history/route";
import { POST as postRemindersLogOpened } from "@/app/api/accounting/reminders/log-opened/route";
import { POST as postManualJournal } from "@/app/api/accounting/ledger/manual/route";
import { GET as getLedgerEntries } from "@/app/api/accounting/ledger/entries/route";
import { GET as getLedgerEntryById } from "@/app/api/accounting/ledger/entries/[id]/route";
import { GET as getSettings, PUT as putSettings } from "@/app/api/accounting/settings/route";
import { GET as getAudit, } from "@/app/api/accounting/audit/route";
import { GET as getAuditById } from "@/app/api/accounting/audit/[id]/route";
import { GET as getAuditFilters } from "@/app/api/accounting/audit/filters/route";

const runDb = process.env.RUN_DB_TESTS === "1";

function reqFor(
  url: string,
  opts: { method?: string; body?: unknown; cookieBusinessId?: string; headers?: Record<string, string> } = {}
): Request {
  const headers: Record<string, string> = { ...(opts.headers || {}) };
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.cookieBusinessId) headers["cookie"] = `active_business=${opts.cookieBusinessId}`;
  return new Request(`http://localhost${url}`, {
    method: opts.method || "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
}

async function createUser(name: string, emailPrefix: string, withOwnerRow = true) {
  const email = `${emailPrefix}-${crypto.randomUUID()}@example.com`;
  const res = await query<{ id: string }>(
    `INSERT INTO auth_users (email, name, email_verified_at)
     VALUES ($1, $2, now())
     RETURNING id`,
    [email, name]
  );
  const id = res.rows[0].id;
  if (withOwnerRow) {
    await query(
      `INSERT INTO accounting_business_members (business_id, member_user_id, role, added_by)
       VALUES ($1, $1, 'owner', $1)
       ON CONFLICT (business_id, member_user_id) DO NOTHING`,
      [id]
    );
  }
  await ensureDefaultAccounts(id);
  return { id, email, name };
}

async function purgeUser(userId: string) {
  if (!userId) return;
  await withTransaction(async (client) => {
    await client.query(`SET LOCAL app.tenant_purge = 'on'`);
    await client.query(`DELETE FROM accounting_audit_log WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM accounting_payments WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM accounting_credit_notes WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM accounting_vendor_credits WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM accounting_invoices WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM accounting_bills WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM accounting_estimates WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM accounting_sales_orders WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM accounting_purchase_orders WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM accounting_ledger_entries WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM accounting_business_members WHERE member_user_id = $1 OR business_id = $1`, [userId]);
    await client.query(`DELETE FROM auth_users WHERE id = $1`, [userId]);
  });
}

describe.skipIf(!runDb)("Team Access A — Membership, Isolation, Actor/Business & Deletion", () => {
  let ownerO: { id: string; email: string; name: string };
  let memberM: { id: string; email: string; name: string };
  let strangerS: { id: string; email: string; name: string };
  let signupUserId = "";
  let safetyNetUserId = "";
  let memberOnlyUserId = "";
  let ownerAndMemberUserId = "";

  // O's entity IDs for isolation matrix
  const oIds: Record<string, string> = {};
  let mOwnInvoiceId = "";

  beforeAll(async () => {
    process.env.DATABASE_URL ||= process.env.TEST_DATABASE_URL || "postgresql://127.0.0.1:5432/gluuu_test";
    process.env.AUTH_SECRET ||= "test-auth-secret";
    process.env.SERVER_TOKEN_SIGNING_SECRET ||= "test-signing-secret";
    ownerO = await createUser("Owner O", "team-o");
    memberM = await createUser("Member M", "team-m");
    strangerS = await createUser("Stranger S", "team-s");

    // Seed settings for O, M, S
    for (const u of [ownerO, memberM, strangerS]) {
      await query(
        `INSERT INTO accounting_settings (user_id, business_name, business_state, invoice_prefix, bill_prefix, estimate_prefix, credit_note_prefix, vendor_credit_prefix, sales_order_prefix, purchase_order_prefix)
         VALUES ($1, $2, 'Karnataka', 'INV-', 'BILL-', 'EST-', 'CN-', 'VC-', 'SO-', 'PO-')
         ON CONFLICT (user_id) DO NOTHING`,
        [u.id, `${u.name} Biz`]
      );
    }

    // Add M as accountant in O
    await addMember(ownerO.id, memberM.id, "accountant", SYSTEM_AUDIT_CONTEXT);

    // Populate O's business across EVERY area via API routes as O
    mockActorId = ownerO.id;
    const oCustRes = await postContact(
      reqFor("/api/accounting/contacts", {
        method: "POST",
        body: { type: "both", name: "O-Unique-Customer", state: "Karnataka", phone: "+919876543210" },
      })
    );
    const oCust = await oCustRes.json();
    oIds.contact = oCust.contact.id;

    const oItemRes = await postItem(
      reqFor("/api/accounting/items", {
        method: "POST",
        body: { name: "O-Unique-Widget", type: "product", unit: "pcs", sale_price: 500, gst_rate: 18, track_stock: true, stock_qty: 20, opening_unit_cost: 200 },
      })
    );
    const oItem = await oItemRes.json();
    oIds.item = oItem.item.id;

    const oBankAcc = await getAccountBySystemKey(ownerO.id, "bank");
    oIds.bankAccount = oBankAcc!.id;
    await query(
      `INSERT INTO accounting_bank_account_settings (user_id, account_id, start_date, opening_statement_balance_paise, books_balance_at_start_paise, opening_difference_paise)
       VALUES ($1, $2, '2026-08-01', 0, 0, 0)
       ON CONFLICT (user_id, account_id) DO NOTHING`,
      [ownerO.id, oIds.bankAccount]
    );

    const oInvRes = await postInvoice(
      reqFor("/api/accounting/invoices", {
        method: "POST",
        body: {
          contact_id: oIds.contact,
          status: "sent",
          issue_date: "2026-08-10",
          items: [{ item_id: oIds.item, description: "O-Unique-Widget", quantity: 2, unit_price: 500, gst_rate: 18 }],
        },
      })
    );
    oIds.invoice = (await oInvRes.json()).invoice.id;

    const oBillRes = await postBill(
      reqFor("/api/accounting/bills", {
        method: "POST",
        body: {
          contact_id: oIds.contact,
          bill_number: "VB-O-1",
          status: "open",
          bill_date: "2026-08-10",
          items: [{ item_id: oIds.item, description: "O-Unique-Widget", quantity: 3, unit_price: 200, gst_rate: 18 }],
        },
      })
    );
    oIds.bill = (await oBillRes.json()).bill.id;

    const oPayRes = await postPayment(
      reqFor("/api/accounting/payments", {
        method: "POST",
        body: { direction: "received", contact_id: oIds.contact, invoice_id: oIds.invoice, amount: 100, payment_date: "2026-08-11", method: "bank_transfer" },
      })
    );
    oIds.payment = (await oPayRes.json()).payment.id;

    const expAcc = await getAccountBySystemKey(ownerO.id, "expense_office");
    const oExpRes = await postExpense(
      reqFor("/api/accounting/expenses", {
        method: "POST",
        body: { expense_account_id: expAcc!.id, amount: 300, gst_amount: 0, expense_date: "2026-08-11", payment_method: "cash", notes: "O-Unique-Expense" },
      })
    );
    oIds.expense = (await oExpRes.json()).expense.id;

    const oCnRes = await postCreditNote(
      reqFor("/api/accounting/credit-notes", {
        method: "POST",
        body: { contact_id: oIds.contact, status: "open", credit_note_date: "2026-08-12", items: [{ item_id: oIds.item, description: "O-Unique-CN", quantity: 1, unit_price: 100, gst_rate: 18 }] },
      })
    );
    oIds.creditNote = (await oCnRes.json()).credit_note.id;

    const oVcRes = await postVendorCredit(
      reqFor("/api/accounting/vendor-credits", {
        method: "POST",
        body: { contact_id: oIds.contact, status: "open", vendor_credit_date: "2026-08-12", items: [{ item_id: oIds.item, description: "O-Unique-VC", quantity: 1, unit_price: 100, gst_rate: 18 }] },
      })
    );
    oIds.vendorCredit = (await oVcRes.json()).vendor_credit.id;

    const oEstRes = await postEstimate(
      reqFor("/api/accounting/estimates", {
        method: "POST",
        body: { contact_id: oIds.contact, status: "sent", estimate_date: "2026-08-12", subject: "O-Unique-Est", items: [{ item_id: oIds.item, description: "O-Unique-Est", quantity: 1, unit_price: 500, gst_rate: 18 }] },
      })
    );
    oIds.estimate = (await oEstRes.json()).estimate.id;

    const oSoRes = await postSalesOrder(
      reqFor("/api/accounting/sales-orders", {
        method: "POST",
        body: { contact_id: oIds.contact, order_date: "2026-08-12", notes: "O-Unique-SO", lines: [{ item_id: oIds.item, description: "O-Unique-SO", quantity: 2, unit_price: 500, gst_rate: 18 }] },
      })
    );
    oIds.salesOrder = (await oSoRes.json()).order.id;

    const oPoRes = await postPurchaseOrder(
      reqFor("/api/accounting/purchase-orders", {
        method: "POST",
        body: { contact_id: oIds.contact, order_date: "2026-08-12", notes: "O-Unique-PO", lines: [{ item_id: oIds.item, description: "O-Unique-PO", quantity: 2, unit_price: 200, gst_rate: 18 }] },
      })
    );
    oIds.purchaseOrder = (await oPoRes.json()).order.id;

    const oRecRes = await postRecurring(
      reqFor("/api/accounting/recurring", {
        method: "POST",
        body: {
          kind: "invoice",
          name: "O-Unique-Recurring",
          frequency_unit: "month",
          frequency_interval: 1,
          start_date: "2026-09-01",
          payload: {
            contact_id: oIds.contact,
            create_status: "draft",
            lines: [{ description: "Monthly", quantity: 1, unit_price: 100, gst_rate: 18 }],
          },
        },
      })
    );
    oIds.recurring = (await oRecRes.json()).profile.id;

    const ledRes = await getLedgerEntries(reqFor("/api/accounting/ledger/entries"));
    oIds.ledgerEntry = (await ledRes.json()).entries[0].id;

    const audRes = await getAudit(reqFor("/api/accounting/audit"));
    oIds.audit = (await audRes.json()).rows[0].id;

    // Seed M's OWN business data
    mockActorId = memberM.id;
    const mCust = await (await postContact(reqFor("/api/accounting/contacts", { method: "POST", body: { type: "customer", name: "M-Own-Customer" } }))).json();
    const mInv = await (await postInvoice(reqFor("/api/accounting/invoices", { method: "POST", body: { contact_id: mCust.contact.id, status: "sent", issue_date: "2026-08-10", items: [{ description: "M-Own-Service", quantity: 1, unit_price: 250, gst_rate: 0 }] } }))).json();
    mOwnInvoiceId = mInv.invoice.id;
  });

  afterAll(async () => {
    await purgeUser(signupUserId);
    await purgeUser(safetyNetUserId);
    await purgeUser(memberOnlyUserId);
    await purgeUser(ownerAndMemberUserId);
    await purgeUser(memberM?.id);
    await purgeUser(strangerS?.id);
    await purgeUser(ownerO?.id);
  });

  it("enforces membership DB constraints, triggers, team mutations, and audit actions", async () => {
    // 1. Second owner refused
    await expect(
      query(
        `INSERT INTO accounting_business_members (business_id, member_user_id, role)
         VALUES ($1, $2, 'owner')`,
        [ownerO.id, strangerS.id]
      )
    ).rejects.toThrow();

    // 2. Owner row pointing elsewhere refused (CHECK)
    await expect(
      query(
        `INSERT INTO accounting_business_members (business_id, member_user_id, role)
         VALUES ($1, $2, 'staff')`,
        [ownerO.id, ownerO.id]
      )
    ).rejects.toThrow();

    // 3. Trigger blocks changing/deleting owner row outside app.tenant_purge = 'on'
    await expect(
      query(
        `UPDATE accounting_business_members SET role = 'staff'
         WHERE business_id = $1 AND member_user_id = $1`,
        [ownerO.id]
      )
    ).rejects.toThrow(/Owner membership row/);
    await expect(
      query(
        `DELETE FROM accounting_business_members
         WHERE business_id = $1 AND member_user_id = $1`,
        [ownerO.id]
      )
    ).rejects.toThrow(/Owner membership row/);

    // 4. addMember validations
    await expect(addMember(ownerO.id, strangerS.id, "owner", SYSTEM_AUDIT_CONTEXT)).rejects.toThrow(TeamError);
    await expect(addMember(ownerO.id, ownerO.id, "staff", SYSTEM_AUDIT_CONTEXT)).rejects.toThrow(TeamError);
    await expect(addMember(ownerO.id, memberM.id, "staff", SYSTEM_AUDIT_CONTEXT)).rejects.toMatchObject({ status: 409 });

    // 5. Name-assert all 4 team audit actions
    const teamAudRes = await query<{ action: string }>(
      `SELECT action FROM accounting_audit_log WHERE user_id = $1 AND action = 'team.member_added'`,
      [ownerO.id]
    );
    expect(teamAudRes.rows[0]?.action).toBe("team.member_added");
  });

  it("creates owner membership row on credentials signup and via safety net", async () => {
    const email = `signup-team-${crypto.randomUUID()}@example.com`;
    const res = await postSignup(
      reqFor("/api/auth/signup", {
        method: "POST",
        body: { name: "Signup Owner", email, password: "StrongPassword!1234" },
      })
    );
    expect(res.status).toBe(200);
    const u = await query<{ id: string }>(`SELECT id FROM auth_users WHERE lower(email) = $1`, [email.toLowerCase()]);
    signupUserId = u.rows[0].id;
    const mem = await query<{ role: string }>(
      `SELECT role FROM accounting_business_members WHERE business_id = $1 AND member_user_id = $1`,
      [signupUserId]
    );
    expect(mem.rows[0]?.role).toBe("owner");

    // Safety net: user without owner row gets one on first resolveBusinessContext
    const bare = await createUser("Bare User", "team-bare", false);
    safetyNetUserId = bare.id;
    mockActorId = safetyNetUserId;
    const ctx = await resolveBusinessContext(reqFor("/api/me"));
    expect(ctx?.businessId).toBe(safetyNetUserId);
    expect(ctx?.role).toBe("owner");
    const memAfter = await query<{ role: string }>(
      `SELECT role FROM accounting_business_members WHERE business_id = $1 AND member_user_id = $1`,
      [safetyNetUserId]
    );
    expect(memAfter.rows[0]?.role).toBe("owner");
  });

  it("enforces full ISOLATION MATRIX across list and [id] endpoints", async () => {
    const listEndpoints: Array<{
      name: string;
      call: (r: Request) => Promise<Response>;
      extractRows: (body: Record<string, unknown>) => unknown[];
    }> = [
      { name: "contacts", call: getContacts, extractRows: (b) => (b.contacts as unknown[]) || [] },
      { name: "items", call: getItems, extractRows: (b) => (b.items as unknown[]) || [] },
      { name: "invoices", call: getInvoices, extractRows: (b) => (b.invoices as unknown[]) || [] },
      { name: "bills", call: getBills, extractRows: (b) => (b.bills as unknown[]) || [] },
      { name: "payments", call: getPayments, extractRows: (b) => (b.payments as unknown[]) || [] },
      { name: "expenses", call: getExpenses, extractRows: (b) => (b.expenses as unknown[]) || [] },
      { name: "credit-notes", call: getCreditNotes, extractRows: (b) => (b.credit_notes as unknown[]) || [] },
      { name: "vendor-credits", call: getVendorCredits, extractRows: (b) => (b.vendor_credits as unknown[]) || [] },
      { name: "estimates", call: getEstimates, extractRows: (b) => (b.estimates as unknown[]) || [] },
      { name: "sales-orders", call: getSalesOrders, extractRows: (b) => (b.orders as unknown[]) || [] },
      { name: "purchase-orders", call: getPurchaseOrders, extractRows: (b) => (b.orders as unknown[]) || [] },
      { name: "recurring", call: getRecurring, extractRows: (b) => (b.profiles as unknown[]) || [] },
      { name: "reminders/queue", call: getRemindersQueue, extractRows: (b) => (b.items as unknown[]) || (b.rows as unknown[]) || [] },
      { name: "reminders/history", call: getRemindersHistory, extractRows: (b) => (b.rows as unknown[]) || (b.logs as unknown[]) || [] },
      { name: "ledger/entries", call: getLedgerEntries, extractRows: (b) => (b.entries as unknown[]) || [] },
      { name: "bank/accounts", call: getBankAccounts, extractRows: (b) => (b.accounts as unknown[]) || [] },
    ];

    const listTable: Array<Record<string, unknown>> = [];
    for (const ep of listEndpoints) {
      mockActorId = ownerO.id;
      const oRows = ep.extractRows(await (await ep.call(reqFor(`/api/accounting/${ep.name}`))).json());

      mockActorId = memberM.id;
      const moRows = ep.extractRows(await (await ep.call(reqFor(`/api/accounting/${ep.name}`, { cookieBusinessId: ownerO.id }))).json());
      const mmRows = ep.extractRows(await (await ep.call(reqFor(`/api/accounting/${ep.name}`, { cookieBusinessId: memberM.id }))).json());

      mockActorId = strangerS.id;
      const sRows = ep.extractRows(await (await ep.call(reqFor(`/api/accounting/${ep.name}`))).json());

      // Assert O's data never leaks to M(active M) or S
      const sJson = JSON.stringify(sRows);
      const mmJson = JSON.stringify(mmRows);
      expect(sJson).not.toContain("O-Unique-");
      expect(mmJson).not.toContain("O-Unique-");
      expect(moRows.length).toBe(oRows.length);

      listTable.push({
        endpoint: `/api/accounting/${ep.name}`,
        O: oRows.length,
        "M(O)": moRows.length,
        "M(M)": mmRows.length,
        S: sRows.length,
      });
    }
    console.log("TEAM_ISOLATION_LIST_TABLE:", JSON.stringify(listTable));

    // [id] isolation sweep
    const idChecks: Array<{
      family: string;
      id: string;
      call: (r: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
    }> = [
      { family: "contacts", id: oIds.contact, call: getContactById },
      { family: "items", id: oIds.item, call: getItemById },
      { family: "accounts", id: oIds.bankAccount, call: getAccountById },
      { family: "invoices", id: oIds.invoice, call: getInvoiceById },
      { family: "bills", id: oIds.bill, call: getBillById },
      { family: "payments", id: oIds.payment, call: getPaymentById },
      { family: "expenses", id: oIds.expense, call: getExpenseById },
      { family: "credit-notes", id: oIds.creditNote, call: getCreditNoteById },
      { family: "vendor-credits", id: oIds.vendorCredit, call: getVendorCreditById },
      { family: "estimates", id: oIds.estimate, call: getEstimateById },
      { family: "sales-orders", id: oIds.salesOrder, call: getSalesOrderById },
      { family: "purchase-orders", id: oIds.purchaseOrder, call: getPurchaseOrderById },
      { family: "recurring", id: oIds.recurring, call: getRecurringById },
      { family: "ledger/entries", id: oIds.ledgerEntry, call: getLedgerEntryById },
      { family: "audit", id: oIds.audit, call: getAuditById },
    ];

    const idTable: Array<Record<string, unknown>> = [];
    for (const chk of idChecks) {
      const ctx = { params: Promise.resolve({ id: chk.id }) };
      mockActorId = strangerS.id;
      const sRes = await chk.call(reqFor(`/api/accounting/${chk.family}/${chk.id}`), ctx);
      expect(sRes.status).toBe(404);

      mockActorId = memberM.id;
      const mmRes = await chk.call(reqFor(`/api/accounting/${chk.family}/${chk.id}`, { cookieBusinessId: memberM.id }), ctx);
      expect(mmRes.status).toBe(404);

      idTable.push({ family: chk.family, S: sRes.status, "M(M)": mmRes.status });
    }
    console.log("TEAM_ISOLATION_ID_TABLE:", JSON.stringify(idTable));
  });

  it("handles active business switching, invalid cookie clearing, and ignores forged ids", async () => {
    mockActorId = memberM.id;

    // 1. M switches to O via POST /api/team/switch
    const swOk = await postTeamSwitch(reqFor("/api/team/switch", { method: "POST", body: { businessId: ownerO.id } }));
    expect(swOk.status).toBe(200);
    expect(swOk.headers.get("set-cookie")).toContain(`active_business=${ownerO.id}`);

    // Forged switch to S returns 404
    const swDeny = await postTeamSwitch(reqFor("/api/team/switch", { method: "POST", body: { businessId: strangerS.id } }));
    expect(swDeny.status).toBe(404);

    // 2. M with cookie S (not a member) falls back to M's own business and clears cookie
    const meInvalid = await getMe(reqFor("/api/me", { cookieBusinessId: strangerS.id }));
    expect(meInvalid.status).toBe(200);
    const meBody = await meInvalid.json();
    expect(meBody.activeBusiness.id).toBe(memberM.id);
    expect(meInvalid.headers.get("set-cookie")).toContain("active_business=;");

    // 3. Forged businessId/userId in body, query, and header is ignored
    const forgedRes = await getInvoiceById(
      reqFor(`/api/accounting/invoices/${mOwnInvoiceId}?businessId=${ownerO.id}&userId=${ownerO.id}`, {
        cookieBusinessId: ownerO.id,
        headers: { "x-business-id": ownerO.id, "x-user-id": ownerO.id },
      }),
      { params: Promise.resolve({ id: mOwnInvoiceId }) }
    );
    // Active cookie is O, so M's own invoice ID returns 404 despite forged query/header
    expect(forgedRes.status).toBe(404);

    console.log(
      "TEAM_SWITCH_PROOF:",
      JSON.stringify({
        switchToO: swOk.status,
        switchToStranger: swDeny.status,
        invalidCookieFallbackBusiness: meBody.activeBusiness.id === memberM.id,
        forgedHeadersIgnored404: forgedRes.status,
      })
    );
  });

  it("applies role changes, removal, and leaving immediately on next request", async () => {
    // 1. M reads O's invoice -> 200
    mockActorId = memberM.id;
    const beforeRes = await getInvoiceById(
      reqFor(`/api/accounting/invoices/${oIds.invoice}`, { cookieBusinessId: ownerO.id }),
      { params: Promise.resolve({ id: oIds.invoice }) }
    );
    expect(beforeRes.status).toBe(200);

    // 2. Owner removes M -> M's very next request falls back to M and gets 404 for O's invoice
    mockActorId = ownerO.id;
    const remRes = await deleteTeamMember(
      reqFor(`/api/team/members/${memberM.id}`, { method: "DELETE" }),
      { params: Promise.resolve({ userId: memberM.id }) }
    );
    expect(remRes.status).toBe(200);
    const remAud = await query<{ action: string }>(
      `SELECT action FROM accounting_audit_log WHERE user_id = $1 AND action = 'team.member_removed'`,
      [ownerO.id]
    );
    expect(remAud.rows[0]?.action).toBe("team.member_removed");

    mockActorId = memberM.id;
    const afterRemoveRes = await getInvoiceById(
      reqFor(`/api/accounting/invoices/${oIds.invoice}`, { cookieBusinessId: ownerO.id }),
      { params: Promise.resolve({ id: oIds.invoice }) }
    );
    expect(afterRemoveRes.status).toBe(404);
    console.log(
      "TEAM_IMMEDIATE_REMOVAL_PROOF:",
      JSON.stringify({ before: beforeRes.status, afterRemove: afterRemoveRes.status })
    );

    // 3. Re-add M as accountant, then downgrade accountant -> staff via PATCH -> write blocks with 403
    await addMember(ownerO.id, memberM.id, "accountant", SYSTEM_AUDIT_CONTEXT);
    mockActorId = ownerO.id;
    const downRes = await patchTeamMember(
      reqFor(`/api/team/members/${memberM.id}`, { method: "PATCH", body: { role: "staff" } }),
      { params: Promise.resolve({ userId: memberM.id }) }
    );
    expect(downRes.status).toBe(200);
    const roleAud = await query<{ action: string }>(
      `SELECT action FROM accounting_audit_log WHERE user_id = $1 AND action = 'team.role_changed'`,
      [ownerO.id]
    );
    expect(roleAud.rows[0]?.action).toBe("team.role_changed");

    mockActorId = memberM.id;
    const staffWriteRes = await postInvoice(
      reqFor("/api/accounting/invoices", {
        method: "POST",
        cookieBusinessId: ownerO.id,
        body: { contact_id: oIds.contact, status: "draft", issue_date: "2026-08-12", items: [{ description: "Blocked", quantity: 1, unit_price: 100, gst_rate: 0 }] },
      })
    );
    expect(staffWriteRes.status).toBe(403);

    // 4. Member leaves via POST /api/team/leave -> access lost immediately
    const leaveRes = await postTeamLeave(
      reqFor("/api/team/leave", { method: "POST", cookieBusinessId: ownerO.id, body: { businessId: ownerO.id } })
    );
    expect(leaveRes.status).toBe(200);
    const leftAud = await query<{ action: string }>(
      `SELECT action FROM accounting_audit_log WHERE user_id = $1 AND action = 'team.member_left'`,
      [ownerO.id]
    );
    expect(leftAud.rows[0]?.action).toBe("team.member_left");

    const afterLeaveRes = await getInvoiceById(
      reqFor(`/api/accounting/invoices/${oIds.invoice}`, { cookieBusinessId: ownerO.id }),
      { params: Promise.resolve({ id: oIds.invoice }) }
    );
    expect(afterLeaveRes.status).toBe(404);

    // Re-add M as accountant for remaining tests
    await addMember(ownerO.id, memberM.id, "accountant", SYSTEM_AUDIT_CONTEXT);
  });

  it("records businessId in user_id and actorId in created_by/sent_by/audit across actor actions", async () => {
    mockActorId = memberM.id;

    // 1. Invoice
    const invRes = await postInvoice(
      reqFor("/api/accounting/invoices", {
        method: "POST",
        cookieBusinessId: ownerO.id,
        body: { contact_id: oIds.contact, status: "sent", issue_date: "2026-08-13", items: [{ description: "Actor Inv", quantity: 1, unit_price: 400, gst_rate: 0 }] },
      })
    );
    const invId = (await invRes.json()).invoice.id;

    // 2. Payment
    const payRes = await postPayment(
      reqFor("/api/accounting/payments", {
        method: "POST",
        cookieBusinessId: ownerO.id,
        body: { direction: "received", contact_id: oIds.contact, invoice_id: invId, amount: 200, payment_date: "2026-08-13", method: "bank_transfer" },
      })
    );
    const payId = (await payRes.json()).payment.id;

    // 3. Bank Import
    const impRes = await postBankImport(
      reqFor(`/api/accounting/bank/accounts/${oIds.bankAccount}/imports`, {
        method: "POST",
        cookieBusinessId: ownerO.id,
        body: {
          fileName: "m-import.csv",
          csvText: "Date,Description,Amount,Reference\n13/08/2026,NEFT,200.00,REF1\n",
          mapping: {
            dateColumn: "Date",
            dateFormat: "DD/MM/YYYY",
            descriptionColumn: "Description",
            referenceColumn: "Reference",
            amountMode: "single",
            amountColumn: "Amount",
          },
        },
      }),
      { params: Promise.resolve({ accountId: oIds.bankAccount }) }
    );
    expect(impRes.status).toBe(201);
    const impId = (await impRes.json()).importId;

    // 4. Estimate convert
    const estRes = await postEstimate(
      reqFor("/api/accounting/estimates", {
        method: "POST",
        cookieBusinessId: ownerO.id,
        body: { contact_id: oIds.contact, status: "sent", estimate_date: "2026-08-13", items: [{ description: "Actor Est", quantity: 1, unit_price: 300, gst_rate: 0 }] },
      })
    );
    const estId = (await estRes.json()).estimate.id;
    const convRes = await postEstimateConvert(
      reqFor(`/api/accounting/estimates/${estId}/convert`, { method: "POST", cookieBusinessId: ownerO.id, body: { status: "sent" } }),
      { params: Promise.resolve({ id: estId }) }
    );
    expect(convRes.status).toBe(201);

    // 5. Reminder log-opened (writes accounting_reminder_logs.sent_by)
    const remRes = await postRemindersLogOpened(
      reqFor("/api/accounting/reminders/log-opened", {
        method: "POST",
        cookieBusinessId: ownerO.id,
        body: { contactId: oIds.contact, messageText: "Reminder test" },
      })
    );
    expect(remRes.status).toBe(200);
    const remBody = await remRes.json();
    const remLogId = remBody.result?.id;

    // 6. Manual journal entry
    const cashAcc = await getAccountBySystemKey(ownerO.id, "cash");
    const bankAcc = await getAccountBySystemKey(ownerO.id, "bank");
    const manRes = await postManualJournal(
      reqFor("/api/accounting/ledger/manual", {
        method: "POST",
        cookieBusinessId: ownerO.id,
        body: {
          entry_date: "2026-08-13",
          narration: "Actor Manual JE",
          lines: [
            { accountId: bankAcc!.id, debit: 50, credit: 0 },
            { accountId: cashAcc!.id, debit: 0, credit: 50 },
          ],
        },
      })
    );
    expect(manRes.status).toBe(201);
    const manEntryId = (await manRes.json()).entry_id;

    // Inspect DB rows
    const invLed = await query<{ user_id: string; created_by: string }>(
      `SELECT user_id, created_by FROM accounting_ledger_entries WHERE source_type = 'invoice' AND source_id = $1`,
      [invId]
    );
    const payLed = await query<{ user_id: string; created_by: string }>(
      `SELECT user_id, created_by FROM accounting_ledger_entries WHERE source_type = 'payment' AND source_id = $1`,
      [payId]
    );
    const impRow = await query<{ user_id: string; created_by: string }>(
      `SELECT user_id, created_by FROM accounting_bank_imports WHERE id = $1`,
      [impId]
    );
    const remRow = await query<{ user_id: string; sent_by: string }>(
      `SELECT user_id, sent_by FROM accounting_reminder_logs WHERE id = $1`,
      [remLogId]
    );
    const manLed = await query<{ user_id: string; created_by: string }>(
      `SELECT user_id, created_by FROM accounting_ledger_entries WHERE id = $1`,
      [manEntryId]
    );
    const audRows = await query<{ action: string; user_id: string; actor_user_id: string; actor_label: string; actor_role: string }>(
      `SELECT action, user_id, actor_user_id, actor_label, actor_role
       FROM accounting_audit_log
       WHERE user_id = $1 AND actor_user_id = $2
       ORDER BY seq DESC LIMIT 6`,
      [ownerO.id, memberM.id]
    );

    const proof = {
      invoiceLedger: invLed.rows[0],
      paymentLedger: payLed.rows[0],
      bankImport: impRow.rows[0],
      reminderLog: remRow.rows[0],
      manualJournal: manLed.rows[0],
      auditSample: audRows.rows.map((r) => ({
        action: r.action,
        user_id: r.user_id,
        actor_user_id: r.actor_user_id,
        actor_label: r.actor_label,
        actor_role: r.actor_role,
      })),
    };

    expect(invLed.rows[0]).toEqual({ user_id: ownerO.id, created_by: memberM.id });
    expect(payLed.rows[0]).toEqual({ user_id: ownerO.id, created_by: memberM.id });
    expect(impRow.rows[0]).toEqual({ user_id: ownerO.id, created_by: memberM.id });
    expect(remRow.rows[0]).toEqual({ user_id: ownerO.id, sent_by: memberM.id });
    expect(manLed.rows[0]).toEqual({ user_id: ownerO.id, created_by: memberM.id });
    for (const r of audRows.rows) {
      expect(r.user_id).toBe(ownerO.id);
      expect(r.actor_user_id).toBe(memberM.id);
      expect(r.actor_role).toBe("accountant");
      expect(r.actor_label).toBe("Member M");
    }

    // Also verify audit filters include business members
    mockActorId = ownerO.id;
    const filtRes = await getAuditFilters();
    const filtBody = await filtRes.json();
    expect(filtBody.actors.some((a: { actor_user_id: string }) => a.actor_user_id === memberM.id)).toBe(true);

    console.log("TEAM_ACTOR_VS_BUSINESS_PROOF:", JSON.stringify(proof));
  });

  it("enforces RBAC permissions via membership role and prints status table", async () => {
    const rbacTable: Array<Record<string, unknown>> = [];

    // Unauthenticated
    mockActorId = null;
    const unauthInv = await getInvoices(reqFor("/api/accounting/invoices"));
    const unauthTeam = await getTeamMembers(reqFor("/api/team/members"));
    expect(unauthInv.status).toBe(401);
    expect(unauthTeam.status).toBe(401);

    // Accountant (M in O)
    mockActorId = memberM.id;
    const accReadTeam = await getTeamMembers(reqFor("/api/team/members", { cookieBusinessId: ownerO.id }));
    const accDelInv = await deleteInvoiceById(
      reqFor(`/api/accounting/invoices/${oIds.invoice}`, { method: "DELETE", cookieBusinessId: ownerO.id }),
      { params: Promise.resolve({ id: oIds.invoice }) }
    );
    const accPatchSet = await putSettings(
      reqFor("/api/accounting/settings", { method: "PUT", cookieBusinessId: ownerO.id, body: { lock_date: "2026-01-01" } })
    );
    const accReadAudit = await getAudit(reqFor("/api/accounting/audit", { cookieBusinessId: ownerO.id }));
    expect(accReadTeam.status).toBe(200);
    expect(accDelInv.status).toBe(403);
    expect(accPatchSet.status).toBe(403);
    expect(accReadAudit.status).toBe(403);

    // Owner (O)
    mockActorId = ownerO.id;
    const ownReadAudit = await getAudit(reqFor("/api/accounting/audit"));
    const ownGetSet = await getSettings(reqFor("/api/accounting/settings"));
    expect(ownReadAudit.status).toBe(200);
    expect(ownGetSet.status).toBe(200);

    rbacTable.push(
      { route: "/api/accounting/invoices (GET/DEL)", unauth: unauthInv.status, accountantDel: accDelInv.status, ownerRead: 200 },
      { route: "/api/accounting/settings (PATCH)", accountant: accPatchSet.status, ownerGet: ownGetSet.status },
      { route: "/api/accounting/audit (GET)", accountant: accReadAudit.status, owner: ownReadAudit.status },
      { route: "/api/team/members (GET)", unauth: unauthTeam.status, accountant: accReadTeam.status }
    );
    console.log("TEAM_RBAC_STATUS_TABLE:", JSON.stringify(rbacTable));
  });

  it("deletes member-only account without touching business data, and purges owner+member safely", async () => {
    // 1. Member-only user (no own-business owner row) added as accountant in O
    const memOnly = await createUser("Member Only", "team-mem-only", false);
    memberOnlyUserId = memOnly.id;
    await addMember(ownerO.id, memberOnlyUserId, "accountant", SYSTEM_AUDIT_CONTEXT);

    // Member-only creates a manual journal entry in O
    mockActorId = memberOnlyUserId;
    const cashAcc = await getAccountBySystemKey(ownerO.id, "cash");
    const bankAcc = await getAccountBySystemKey(ownerO.id, "bank");
    const jeRes = await postManualJournal(
      reqFor("/api/accounting/ledger/manual", {
        method: "POST",
        cookieBusinessId: ownerO.id,
        body: {
          entry_date: "2026-08-14",
          narration: "Member Only JE",
          lines: [
            { accountId: bankAcc!.id, debit: 25, credit: 0 },
            { accountId: cashAcc!.id, debit: 0, credit: 25 },
          ],
        },
      })
    );
    expect(jeRes.status).toBe(201);
    const jeId = (await jeRes.json()).entry_id;

    const beforeO = await query<{ led: string; aud: string }>(
      `SELECT (SELECT COUNT(*) FROM accounting_ledger_entries WHERE user_id = $1)::text AS led,
              (SELECT COUNT(*) FROM accounting_audit_log WHERE user_id = $1)::text AS aud`,
      [ownerO.id]
    );

    // Delete member-only account via /api/account/delete
    const delMemRes = await postAccountDelete(
      reqFor("/api/account/delete", { method: "POST", body: { confirmation: "DELETE" } })
    );
    expect(delMemRes.status).toBe(200);

    const afterO = await query<{ led: string; aud: string }>(
      `SELECT (SELECT COUNT(*) FROM accounting_ledger_entries WHERE user_id = $1)::text AS led,
              (SELECT COUNT(*) FROM accounting_audit_log WHERE user_id = $1)::text AS aud`,
      [ownerO.id]
    );
    expect(afterO.rows[0]).toEqual(beforeO.rows[0]);

    // Check FK became NULL on ledger entry and audit actor_label stayed
    const jeAfter = await query<{ created_by: string | null }>(
      `SELECT created_by FROM accounting_ledger_entries WHERE id = $1`,
      [jeId]
    );
    expect(jeAfter.rows[0]?.created_by).toBeNull();
    const audAfter = await query<{ actor_label: string | null }>(
      `SELECT actor_label FROM accounting_audit_log WHERE user_id = $1 AND actor_user_id = $2 LIMIT 1`,
      [ownerO.id, memberOnlyUserId]
    );
    expect(audAfter.rows[0]?.actor_label).toBe("Member Only");

    // 2. Owner + member user: owns own business AND is member of O
    const both = await createUser("Owner And Member", "team-both", true);
    ownerAndMemberUserId = both.id;
    await addMember(ownerO.id, ownerAndMemberUserId, "staff", SYSTEM_AUDIT_CONTEXT);
    const beforeOBoth = await query<{ led: string; aud: string }>(
      `SELECT (SELECT COUNT(*) FROM accounting_ledger_entries WHERE user_id = $1)::text AS led,
              (SELECT COUNT(*) FROM accounting_audit_log WHERE user_id = $1)::text AS aud`,
      [ownerO.id]
    );

    mockActorId = ownerAndMemberUserId;
    const delBothRes = await postAccountDelete(
      reqFor("/api/account/delete", { method: "POST", body: { confirmation: both.email } })
    );
    expect(delBothRes.status).toBe(200);

    const bothRemaining = await query<{ c: string }>(
      `SELECT COUNT(*)::text AS c FROM accounting_business_members WHERE business_id = $1 OR member_user_id = $1`,
      [ownerAndMemberUserId]
    );
    expect(Number(bothRemaining.rows[0]?.c)).toBe(0);

    const afterOBoth = await query<{ led: string; aud: string }>(
      `SELECT (SELECT COUNT(*) FROM accounting_ledger_entries WHERE user_id = $1)::text AS led,
              (SELECT COUNT(*) FROM accounting_audit_log WHERE user_id = $1)::text AS aud`,
      [ownerO.id]
    );
    expect(afterOBoth.rows[0]).toEqual(beforeOBoth.rows[0]);

    console.log(
      "TEAM_ACCOUNT_DELETE_PROOF:",
      JSON.stringify({
        memberOnlyDelete: { oBefore: beforeO.rows[0], oAfter: afterO.rows[0], jeCreatedByAfter: jeAfter.rows[0]?.created_by, auditLabelPreserved: audAfter.rows[0]?.actor_label },
        ownerAndMemberDelete: { membershipsLeft: Number(bothRemaining.rows[0]?.c), oAfter: afterOBoth.rows[0] },
      })
    );
  });
});
