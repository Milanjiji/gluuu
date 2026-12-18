import path from "node:path";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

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

import { query, withTransaction } from "@/lib/db";
import { ensureDefaultAccounts } from "@/lib/accounting/chart";
import { POST as postContact } from "@/app/api/accounting/contacts/route";
import { GET as getSOs, POST as postSO } from "@/app/api/accounting/sales-orders/route";
import { GET as getSOSummary } from "@/app/api/accounting/sales-orders/summary/route";
import {
  DELETE as deleteSO,
  GET as getSO,
  PATCH as patchSO,
} from "@/app/api/accounting/sales-orders/[id]/route";
import { PATCH as patchSOStatus } from "@/app/api/accounting/sales-orders/[id]/status/route";
import { POST as convertSO } from "@/app/api/accounting/sales-orders/[id]/convert/route";
import { GET as getSODocs } from "@/app/api/accounting/sales-orders/[id]/documents/route";
import { POST as dupSO } from "@/app/api/accounting/sales-orders/[id]/duplicate/route";
import { GET as getPOs, POST as postPO } from "@/app/api/accounting/purchase-orders/route";
import { GET as getPOSummary } from "@/app/api/accounting/purchase-orders/summary/route";
import {
  DELETE as deletePO,
  GET as getPO,
  PATCH as patchPO,
} from "@/app/api/accounting/purchase-orders/[id]/route";
import { PATCH as patchPOStatus } from "@/app/api/accounting/purchase-orders/[id]/status/route";
import { POST as convertPO } from "@/app/api/accounting/purchase-orders/[id]/convert/route";
import { GET as getPODocs } from "@/app/api/accounting/purchase-orders/[id]/documents/route";
import { POST as dupPO } from "@/app/api/accounting/purchase-orders/[id]/duplicate/route";

const runDb = process.env.RUN_DB_TESTS === "1";

function jsonReq(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe.skipIf(!runDb)("Sales Orders & Purchase Orders HTTP Routes", () => {
  let userA = "";
  let userB = "";
  let custB = "";
  let vendB = "";
  let soB = "";
  let soBLine = "";
  let poB = "";
  let poBLine = "";

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      process.loadEnvFile(path.resolve(__dirname, "../../../.env"));
    }
    const rA = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Orders HTTP A') RETURNING id`,
      [`orders-http-a-${crypto.randomUUID()}@example.com`]
    );
    const rB = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Orders HTTP B') RETURNING id`,
      [`orders-http-b-${crypto.randomUUID()}@example.com`]
    );
    userA = rA.rows[0].id;
    userB = rB.rows[0].id;
    await ensureDefaultAccounts(userA);
    await ensureDefaultAccounts(userB);

    mockState.userId = userB;
    mockState.role = "owner";
    custB = (
      await (
        await postContact(
          jsonReq("http://localhost/api/accounting/contacts", "POST", {
            type: "customer",
            name: "Cust B",
          })
        )
      ).json()
    ).contact.id;
    vendB = (
      await (
        await postContact(
          jsonReq("http://localhost/api/accounting/contacts", "POST", {
            type: "vendor",
            name: "Vend B",
          })
        )
      ).json()
    ).contact.id;

    const soRes = await (
      await postSO(
        jsonReq("http://localhost/api/accounting/sales-orders", "POST", {
          contact_id: custB,
          lines: [{ description: "Widget", quantity: 2, unit_price: 100, gst_rate: 18 }],
        })
      )
    ).json();
    soB = soRes.order.id;
    soBLine = soRes.lines[0].id;

    await patchSOStatus(
      jsonReq(`http://localhost/api/accounting/sales-orders/${soB}/status`, "PATCH", {
        status: "confirmed",
      }),
      { params: Promise.resolve({ id: soB }) }
    );

    const poRes = await (
      await postPO(
        jsonReq("http://localhost/api/accounting/purchase-orders", "POST", {
          contact_id: vendB,
          lines: [{ description: "Steel", quantity: 3, unit_price: 50, gst_rate: 18 }],
        })
      )
    ).json();
    poB = poRes.order.id;
    poBLine = poRes.lines[0].id;

    await patchPOStatus(
      jsonReq(`http://localhost/api/accounting/purchase-orders/${poB}/status`, "PATCH", {
        status: "confirmed",
      }),
      { params: Promise.resolve({ id: poB }) }
    );
  });

  afterAll(async () => {
    for (const uid of [userA, userB].filter(Boolean)) {
      await withTransaction(async (client) => {
        await client.query(`SELECT set_config('app.tenant_purge', 'on', true)`);
        await client.query(`DELETE FROM accounting_audit_log WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM accounting_sales_orders WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM accounting_purchase_orders WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM auth_users WHERE id = $1`, [uid]);
      });
    }
  });

  it("enforces 401, RBAC, 404 isolation, 400 validation & over-remaining across all SO & PO routes", async () => {
    mockState.userId = "";
    const unauth = [
      (await getSOs(new Request("http://localhost/api/accounting/sales-orders"))).status,
      (await postSO(jsonReq("http://localhost/api/accounting/sales-orders", "POST", {}))).status,
      (await getSOSummary()).status,
      (await getSO(new Request(`http://localhost/api/accounting/sales-orders/${soB}`), { params: Promise.resolve({ id: soB }) })).status,
      (await getPOs(new Request("http://localhost/api/accounting/purchase-orders"))).status,
      (await getPOSummary()).status,
      (await getPO(new Request(`http://localhost/api/accounting/purchase-orders/${poB}`), { params: Promise.resolve({ id: poB }) })).status,
    ];
    expect(unauth).toEqual([401, 401, 401, 401, 401, 401, 401]);

    // Staff read-only
    mockState.userId = userB;
    mockState.role = "staff";
    expect((await getSOs(new Request("http://localhost/api/accounting/sales-orders"))).status).toBe(200);
    expect((await getSOSummary()).status).toBe(200);
    expect((await getSODocs(new Request(`http://localhost/api/accounting/sales-orders/${soB}/documents`), { params: Promise.resolve({ id: soB }) })).status).toBe(200);
    expect((await getPOs(new Request("http://localhost/api/accounting/purchase-orders"))).status).toBe(200);
    expect((await getPOSummary()).status).toBe(200);
    expect((await getPODocs(new Request(`http://localhost/api/accounting/purchase-orders/${poB}/documents`), { params: Promise.resolve({ id: poB }) })).status).toBe(200);
    expect((await postSO(jsonReq("http://localhost/api/accounting/sales-orders", "POST", {}))).status).toBe(403);
    expect((await postPO(jsonReq("http://localhost/api/accounting/purchase-orders", "POST", {}))).status).toBe(403);

    // Accountant cannot delete
    mockState.role = "accountant";
    expect((await deleteSO(new Request(`http://localhost/api/accounting/sales-orders/${soB}`, { method: "DELETE" }), { params: Promise.resolve({ id: soB }) })).status).toBe(403);
    expect((await deletePO(new Request(`http://localhost/api/accounting/purchase-orders/${poB}`, { method: "DELETE" }), { params: Promise.resolve({ id: poB }) })).status).toBe(403);

    // Over-remaining convert -> 400
    mockState.role = "owner";
    const overSO = await convertSO(
      jsonReq(`http://localhost/api/accounting/sales-orders/${soB}/convert`, "POST", {
        lines: [{ order_item_id: soBLine, quantity: 5 }],
      }),
      { params: Promise.resolve({ id: soB }) }
    );
    expect(overSO.status).toBe(400);

    const overPO = await convertPO(
      jsonReq(`http://localhost/api/accounting/purchase-orders/${poB}/convert`, "POST", {
        bill_number: "V-OVER",
        lines: [{ order_item_id: poBLine, quantity: 5 }],
      }),
      { params: Promise.resolve({ id: poB }) }
    );
    expect(overPO.status).toBe(400);

    // Invalid input -> 400
    expect((await postSO(jsonReq("http://localhost/api/accounting/sales-orders", "POST", { contact_id: "bad" }))).status).toBe(400);
    expect((await postPO(jsonReq("http://localhost/api/accounting/purchase-orders", "POST", { contact_id: "bad" }))).status).toBe(400);

    // Cross-user isolation -> 404
    mockState.userId = userA;
    mockState.role = "owner";
    expect((await getSO(new Request(`http://localhost/api/accounting/sales-orders/${soB}`), { params: Promise.resolve({ id: soB }) })).status).toBe(404);
    expect((await patchSO(jsonReq(`http://localhost/api/accounting/sales-orders/${soB}`, "PATCH", { notes: "x" }), { params: Promise.resolve({ id: soB }) })).status).toBe(404);
    expect((await dupSO(new Request(`http://localhost/api/accounting/sales-orders/${soB}/duplicate`, { method: "POST" }), { params: Promise.resolve({ id: soB }) })).status).toBe(404);
    expect((await getPO(new Request(`http://localhost/api/accounting/purchase-orders/${poB}`), { params: Promise.resolve({ id: poB }) })).status).toBe(404);
    expect((await patchPO(jsonReq(`http://localhost/api/accounting/purchase-orders/${poB}`, "PATCH", { notes: "x" }), { params: Promise.resolve({ id: poB }) })).status).toBe(404);
    expect((await dupPO(new Request(`http://localhost/api/accounting/purchase-orders/${poB}/duplicate`, { method: "POST" }), { params: Promise.resolve({ id: poB }) })).status).toBe(404);

    console.log(
      "ORDERS_HTTP_STATUS_TABLE:",
      JSON.stringify([
        { route: "/api/accounting/sales-orders", unauth: 401, staffRead: 200, staffWrite: 403, badInput: 400 },
        { route: "/api/accounting/sales-orders/[id]", unauth: 401, otherUser: 404, accountantDelete: 403 },
        { route: "/api/accounting/sales-orders/[id]/convert", overRemaining: overSO.status },
        { route: "/api/accounting/sales-orders/summary", unauth: 401, staffRead: 200 },
        { route: "/api/accounting/purchase-orders", unauth: 401, staffRead: 200, staffWrite: 403, badInput: 400 },
        { route: "/api/accounting/purchase-orders/[id]", unauth: 401, otherUser: 404, accountantDelete: 403 },
        { route: "/api/accounting/purchase-orders/[id]/convert", overRemaining: overPO.status },
        { route: "/api/accounting/purchase-orders/summary", unauth: 401, staffRead: 200 },
      ])
    );
  }, 15000);
});
