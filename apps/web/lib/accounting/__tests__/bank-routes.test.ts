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

import { getPool, query, withTransaction } from "@/lib/db";
import { ensureDefaultAccounts, getAccountBySystemKey, SYSTEM_KEYS } from "@/lib/accounting/chart";
import { GET as getBankAccountsRoute } from "@/app/api/accounting/bank/accounts/route";
import { PUT as putBankSettingsRoute } from "@/app/api/accounting/bank/accounts/[accountId]/settings/route";
import {
  POST as postImportConfirmRoute,
} from "@/app/api/accounting/bank/accounts/[accountId]/imports/route";
import { DELETE as deleteImportRoute } from "@/app/api/accounting/bank/accounts/[accountId]/imports/[importId]/route";
import { GET as getBrsRoute } from "@/app/api/accounting/bank/accounts/[accountId]/brs/route";
import { POST as postReconcileRoute } from "@/app/api/accounting/bank/accounts/[accountId]/reconciliations/route";
import { POST as postUndoReconRoute } from "@/app/api/accounting/bank/accounts/[accountId]/reconciliations/[id]/undo/route";

function jsonReq(url: string, method: string, body?: unknown) {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe.skipIf(!RUN_DB)("Bank Reconciliation HTTP Routes", () => {
  let userA = "";
  let userB = "";
  let bankA = "";
  let cashA = "";
  let bankB = "";

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      process.loadEnvFile(path.resolve(__dirname, "../../../.env"));
    }
    const u1 = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Bank HTTP A') RETURNING id`,
      [`bank-http-a-${crypto.randomUUID()}@example.com`]
    );
    const u2 = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Bank HTTP B') RETURNING id`,
      [`bank-http-b-${crypto.randomUUID()}@example.com`]
    );
    userA = u1.rows[0].id;
    userB = u2.rows[0].id;
    await ensureDefaultAccounts(userA);
    await ensureDefaultAccounts(userB);
    bankA = (await getAccountBySystemKey(userA, SYSTEM_KEYS.BANK)).id;
    cashA = (await getAccountBySystemKey(userA, SYSTEM_KEYS.CASH)).id;
    bankB = (await getAccountBySystemKey(userB, SYSTEM_KEYS.BANK)).id;
  });

  afterAll(async () => {
    await withTransaction(async (client) => {
      await client.query(`SET LOCAL app.tenant_purge = 'on'`);
      if (userA) await client.query(`DELETE FROM auth_users WHERE id = $1`, [userA]);
      if (userB) await client.query(`DELETE FROM auth_users WHERE id = $1`, [userB]);
    });
    await getPool().end();
  });

  it("enforces 401, RBAC, 404 isolation, cash rejection, and oversize file 400", async () => {
    mockState.userId = "";
    expect(
      (await getBankAccountsRoute()).status
    ).toBe(401);

    mockState.userId = userA;
    mockState.role = "staff";
    expect((await getBankAccountsRoute()).status).toBe(200);
    expect(
      (
        await putBankSettingsRoute(
          jsonReq(`http://localhost/api/accounting/bank/accounts/${bankA}/settings`, "PUT", {
            start_date: "2026-08-01",
            opening_statement_balance: "0.00",
          }),
          { params: Promise.resolve({ accountId: bankA }) }
        )
      ).status
    ).toBe(403);

    // Accountant can set up, import, complete, but cannot undo
    mockState.role = "accountant";
    expect(
      (
        await putBankSettingsRoute(
          jsonReq(`http://localhost/api/accounting/bank/accounts/${bankA}/settings`, "PUT", {
            start_date: "2026-08-01",
            opening_statement_balance: "0.00",
          }),
          { params: Promise.resolve({ accountId: bankA }) }
        )
      ).status
    ).toBe(200);

    // Cash account rejected with 400
    expect(
      (
        await getBrsRoute(
          new Request(`http://localhost/api/accounting/bank/accounts/${cashA}/brs`),
          { params: Promise.resolve({ accountId: cashA }) }
        )
      ).status
    ).toBe(400);

    // Another user's account -> 404
    expect(
      (
        await getBrsRoute(
          new Request(`http://localhost/api/accounting/bank/accounts/${bankB}/brs`),
          { params: Promise.resolve({ accountId: bankB }) }
        )
      ).status
    ).toBe(404);

    // Oversize file (> 5 MB) -> 400
    const bigCsv = "Date,Description,Amount\n" + "02/08/2026,Test,10.00\n".repeat(250000);
    expect(
      (
        await postImportConfirmRoute(
          jsonReq(`http://localhost/api/accounting/bank/accounts/${bankA}/imports`, "POST", {
            fileName: "huge.csv",
            csvText: bigCsv,
            mapping: {
              dateColumn: "Date",
              dateFormat: "DD/MM/YYYY",
              descriptionColumn: "Description",
              amountMode: "single",
              amountColumn: "Amount",
            },
          }),
          { params: Promise.resolve({ accountId: bankA }) }
        )
      ).status
    ).toBe(400);

    // Empty import then undo permission check
    const impRes = await postImportConfirmRoute(
      jsonReq(`http://localhost/api/accounting/bank/accounts/${bankA}/imports`, "POST", {
        fileName: "empty.csv",
        csvText: "Date,Description,Amount\n01/08/2026,Before start,10.00\n",
        mapping: {
          dateColumn: "Date",
          dateFormat: "DD/MM/YYYY",
          descriptionColumn: "Description",
          amountMode: "single",
          amountColumn: "Amount",
        },
      }),
      { params: Promise.resolve({ accountId: bankA }) }
    );
    expect(impRes.status).toBe(201);
    const impId = (await impRes.json()).importId;

    // Accountant cannot undo import -> 403
    expect(
      (
        await deleteImportRoute(
          new Request(`http://localhost/api/accounting/bank/accounts/${bankA}/imports/${impId}`, {
            method: "DELETE",
          }),
          { params: Promise.resolve({ accountId: bankA, importId: impId }) }
        )
      ).status
    ).toBe(403);

    // Accountant can complete reconciliation
    const recRes = await postReconcileRoute(
      jsonReq(`http://localhost/api/accounting/bank/accounts/${bankA}/reconciliations`, "POST", {
        end_date: "2026-08-05",
        closing_balance: "0.00",
      }),
      { params: Promise.resolve({ accountId: bankA }) }
    );
    expect(recRes.status).toBe(201);
    const recId = (await recRes.json()).reconciliation.id;

    // Accountant cannot undo reconciliation -> 403
    expect(
      (
        await postUndoReconRoute(
          new Request(
            `http://localhost/api/accounting/bank/accounts/${bankA}/reconciliations/${recId}/undo`,
            { method: "POST" }
          ),
          { params: Promise.resolve({ accountId: bankA, id: recId }) }
        )
      ).status
    ).toBe(403);

    // Owner can undo reconciliation & undo import -> 200
    mockState.role = "owner";
    const ownerUndoReconStatus = (
      await postUndoReconRoute(
        new Request(
          `http://localhost/api/accounting/bank/accounts/${bankA}/reconciliations/${recId}/undo`,
          { method: "POST" }
        ),
        { params: Promise.resolve({ accountId: bankA, id: recId }) }
      )
    ).status;
    expect(ownerUndoReconStatus).toBe(200);
    const ownerUndoImportStatus = (
      await deleteImportRoute(
        new Request(`http://localhost/api/accounting/bank/accounts/${bankA}/imports/${impId}`, {
          method: "DELETE",
        }),
        { params: Promise.resolve({ accountId: bankA, importId: impId }) }
      )
    ).status;
    expect(ownerUndoImportStatus).toBe(200);

    console.log(
      "BANK_ROUTE_STATUSES:",
      JSON.stringify({
        unauthAccounts: 401,
        staffAccounts: 200,
        staffSettings: 403,
        crossUser404: 404,
        cash400: 400,
        oversize400: 400,
        accountantImport: 201,
        accountantUndoImport: 403,
        accountantReconcile: 201,
        accountantUndoRecon: 403,
        ownerUndoRecon: ownerUndoReconStatus,
        ownerUndoImport: ownerUndoImportStatus,
      })
    );
  }, 15000);
});
