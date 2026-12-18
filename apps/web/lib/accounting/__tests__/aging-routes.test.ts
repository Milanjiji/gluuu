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
    mockState.userId
      ? { user: { id: mockState.userId, role: mockState.role } }
      : null,
  normalizeUserRole: (r: unknown) =>
    r === "accountant" || r === "staff" ? r : "owner",
}));
vi.mock("@/lib/accounting/business-context", () => ({
  ACTIVE_BUSINESS_COOKIE: "active_business",
  resolveBusinessContext: async () =>
    mockState.userId
      ? {
          actorId: mockState.userId,
          businessId: mockState.userId,
          role: mockState.role,
          actorLabel: "Test User",
          businessOwnerLabel: "Test User",
          shouldClearCookie: false,
        }
      : null,
}));

import { query, getPool, withTransaction } from "@/lib/db";
import { ensureDefaultAccounts } from "@/lib/accounting/chart";
import { GET as getReceivablesAgingRoute } from "@/app/api/accounting/reports/receivables-aging/route";
import { GET as getPayablesAgingRoute } from "@/app/api/accounting/reports/payables-aging/route";
import { GET as getAgingDocumentsRoute } from "@/app/api/accounting/reports/aging-documents/route";
import { GET as getAgingReconciliationRoute } from "@/app/api/accounting/reports/aging-reconciliation/route";
import { GET as getPartyStatementRoute } from "@/app/api/accounting/reports/party-statement/route";

describe.skipIf(!RUN_DB)("Aging & Statement HTTP Routes", () => {
  let userA = "";
  let userB = "";
  let contactA = "";
  let contactB = "";

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      process.loadEnvFile(path.resolve(__dirname, "../../../.env"));
    }
    const u1 = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Aging HTTP A') RETURNING id`,
      [`aging-http-a-${crypto.randomUUID()}@example.com`]
    );
    const u2 = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Aging HTTP B') RETURNING id`,
      [`aging-http-b-${crypto.randomUUID()}@example.com`]
    );
    userA = u1.rows[0].id;
    userB = u2.rows[0].id;
    await ensureDefaultAccounts(userA);
    await ensureDefaultAccounts(userB);

    const c1 = await query<{ id: string }>(
      `INSERT INTO accounting_contacts (user_id, name, type) VALUES ($1, 'HTTP Cust A', 'customer') RETURNING id`,
      [userA]
    );
    const c2 = await query<{ id: string }>(
      `INSERT INTO accounting_contacts (user_id, name, type) VALUES ($1, 'HTTP Cust B', 'customer') RETURNING id`,
      [userB]
    );
    contactA = c1.rows[0].id;
    contactB = c2.rows[0].id;
  });

  afterAll(async () => {
    await withTransaction(async (client) => {
      await client.query(`SET LOCAL app.tenant_purge = 'on'`);
      if (userA) await client.query(`DELETE FROM auth_users WHERE id = $1`, [userA]);
      if (userB) await client.query(`DELETE FROM auth_users WHERE id = $1`, [userB]);
    });
    await getPool().end();
  });

  it("returns 401 when unauthenticated on all 5 routes", async () => {
    mockState.userId = "";
    const r1 = await getReceivablesAgingRoute(
      new Request("http://localhost/api/accounting/reports/receivables-aging")
    );
    const r2 = await getPayablesAgingRoute(
      new Request("http://localhost/api/accounting/reports/payables-aging")
    );
    const r3 = await getAgingDocumentsRoute(
      new Request(
        `http://localhost/api/accounting/reports/aging-documents?side=receivable&contactId=${contactA}`
      )
    );
    const r4 = await getAgingReconciliationRoute(
      new Request(
        "http://localhost/api/accounting/reports/aging-reconciliation?side=receivable"
      )
    );
    const r5 = await getPartyStatementRoute(
      new Request(
        `http://localhost/api/accounting/reports/party-statement?side=receivable&contactId=${contactA}`
      )
    );
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
    expect(r4.status).toBe(401);
    expect(r5.status).toBe(401);
  });

  it("allows staff to read all 5 routes", async () => {
    mockState.userId = userA;
    mockState.role = "staff";

    const r1 = await getReceivablesAgingRoute(
      new Request("http://localhost/api/accounting/reports/receivables-aging")
    );
    const r2 = await getPayablesAgingRoute(
      new Request("http://localhost/api/accounting/reports/payables-aging")
    );
    const r3 = await getAgingDocumentsRoute(
      new Request(
        `http://localhost/api/accounting/reports/aging-documents?side=receivable&contactId=${contactA}`
      )
    );
    const r4 = await getAgingReconciliationRoute(
      new Request(
        "http://localhost/api/accounting/reports/aging-reconciliation?side=receivable"
      )
    );
    const r5 = await getPartyStatementRoute(
      new Request(
        `http://localhost/api/accounting/reports/party-statement?side=receivable&contactId=${contactA}`
      )
    );

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(200);
    expect(r4.status).toBe(200);
    expect(r5.status).toBe(200);
  });

  it("scopes another user's contactId to no data or 404", async () => {
    mockState.userId = userA;
    mockState.role = "owner";

    const docRes = await getAgingDocumentsRoute(
      new Request(
        `http://localhost/api/accounting/reports/aging-documents?side=receivable&contactId=${contactB}`
      )
    );
    expect(docRes.status).toBe(200);
    const docBody = await docRes.json();
    expect(docBody.documents).toEqual([]);

    const stmtRes = await getPartyStatementRoute(
      new Request(
        `http://localhost/api/accounting/reports/party-statement?side=receivable&contactId=${contactB}`
      )
    );
    expect(stmtRes.status).toBe(404);
  });

  it("returns 400 for invalid dates and asOf beyond today + 1 day", async () => {
    mockState.userId = userA;
    mockState.role = "owner";

    const badDate1 = await getReceivablesAgingRoute(
      new Request(
        "http://localhost/api/accounting/reports/receivables-aging?asOf=2026-02-31"
      )
    );
    const futureAsOf1 = await getReceivablesAgingRoute(
      new Request(
        "http://localhost/api/accounting/reports/receivables-aging?asOf=2099-01-01"
      )
    );
    const futureAsOf2 = await getPayablesAgingRoute(
      new Request(
        "http://localhost/api/accounting/reports/payables-aging?asOf=2099-01-01"
      )
    );
    const futureAsOf3 = await getAgingDocumentsRoute(
      new Request(
        `http://localhost/api/accounting/reports/aging-documents?side=receivable&contactId=${contactA}&asOf=2099-01-01`
      )
    );
    const futureAsOf4 = await getAgingReconciliationRoute(
      new Request(
        "http://localhost/api/accounting/reports/aging-reconciliation?side=receivable&asOf=2099-01-01"
      )
    );
    const badStmtDates = await getPartyStatementRoute(
      new Request(
        `http://localhost/api/accounting/reports/party-statement?side=receivable&contactId=${contactA}&from=2026-05-10&to=2026-05-01`
      )
    );

    expect(badDate1.status).toBe(400);
    expect(futureAsOf1.status).toBe(400);
    expect(futureAsOf2.status).toBe(400);
    expect(futureAsOf3.status).toBe(400);
    expect(futureAsOf4.status).toBe(400);
    expect(badStmtDates.status).toBe(400);
  });
});
