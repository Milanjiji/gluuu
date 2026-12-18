import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import path from "node:path";
import crypto from "node:crypto";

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
import { GET as getQueueRoute } from "@/app/api/accounting/reminders/queue/route";
import { GET as getPreviewRoute } from "@/app/api/accounting/reminders/preview/route";
import { POST as postSendRoute } from "@/app/api/accounting/reminders/send/route";
import { POST as postBatchRoute } from "@/app/api/accounting/reminders/send-batch/route";
import { POST as postLogOpenedRoute } from "@/app/api/accounting/reminders/log-opened/route";
import { GET as getHistoryRoute } from "@/app/api/accounting/reminders/history/route";
import { GET as getStatusRoute } from "@/app/api/accounting/reminders/status/route";
import { PUT as putSettingsRoute } from "@/app/api/accounting/settings/route";
import { POST as postContactRoute } from "@/app/api/accounting/contacts/route";

const runDb = process.env.RUN_DB_TESTS === "1";

function jsonReq(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe.skipIf(!runDb)("Payment Reminders HTTP Routes", () => {
  let userA = "";
  let userB = "";
  let contactB = "";

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      process.loadEnvFile(path.resolve(__dirname, "../../../.env"));
    }
    const resA = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Rem Route A') RETURNING id`,
      [`rem-route-a-${crypto.randomUUID()}@example.com`]
    );
    const resB = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Rem Route B') RETURNING id`,
      [`rem-route-b-${crypto.randomUUID()}@example.com`]
    );
    userA = resA.rows[0].id;
    userB = resB.rows[0].id;
    await ensureDefaultAccounts(userA);
    await ensureDefaultAccounts(userB);

    mockState.userId = userB;
    mockState.role = "owner";
    const cRes = await postContactRoute(
      jsonReq("http://localhost/api/accounting/contacts", "POST", {
        type: "customer",
        name: "B Customer",
        phone: "+919876543210",
      })
    );
    contactB = (await cRes.json()).contact.id;
  });

  afterAll(async () => {
    for (const uid of [userA, userB].filter(Boolean)) {
      await withTransaction(async (client) => {
        await client.query(`SET LOCAL app.tenant_purge = 'on'`);
        await client.query(`DELETE FROM accounting_reminder_logs WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM auth_users WHERE id = $1`, [uid]);
      });
    }
  });

  it("enforces 401, RBAC, 404 isolation, and 400 validation across all reminder & settings routes", async () => {
    // 1. Unauthenticated -> 401
    mockState.userId = "";
    const unauthStatuses = [
      (await getQueueRoute(new Request("http://localhost/api/accounting/reminders/queue"))).status,
      (await getPreviewRoute(new Request(`http://localhost/api/accounting/reminders/preview?contactId=${contactB}`))).status,
      (await postSendRoute(jsonReq("http://localhost/api/accounting/reminders/send", "POST", { contactId: contactB, messageText: "hi" }))).status,
      (await postBatchRoute(jsonReq("http://localhost/api/accounting/reminders/send-batch", "POST", { items: [{ contactId: contactB, messageText: "hi" }] }))).status,
      (await postLogOpenedRoute(jsonReq("http://localhost/api/accounting/reminders/log-opened", "POST", { contactId: contactB, messageText: "hi" }))).status,
      (await getHistoryRoute(new Request("http://localhost/api/accounting/reminders/history"))).status,
      (await getStatusRoute()).status,
    ];
    expect(unauthStatuses).toEqual([401, 401, 401, 401, 401, 401, 401]);

    // 2. Staff can read queue/history/status, forbidden on send/batch/log-opened/settings
    mockState.userId = userA;
    mockState.role = "staff";
    expect((await getQueueRoute(new Request("http://localhost/api/accounting/reminders/queue"))).status).toBe(200);
    expect((await getHistoryRoute(new Request("http://localhost/api/accounting/reminders/history"))).status).toBe(200);
    expect((await getStatusRoute()).status).toBe(200);
    expect(
      (
        await postSendRoute(
          jsonReq("http://localhost/api/accounting/reminders/send", "POST", {
            contactId: contactB,
            messageText: "hi",
          })
        )
      ).status
    ).toBe(403);
    expect(
      (
        await postBatchRoute(
          jsonReq("http://localhost/api/accounting/reminders/send-batch", "POST", {
            items: [{ contactId: contactB, messageText: "hi" }],
          })
        )
      ).status
    ).toBe(403);
    expect(
      (
        await postLogOpenedRoute(
          jsonReq("http://localhost/api/accounting/reminders/log-opened", "POST", {
            contactId: contactB,
            messageText: "hi",
          })
        )
      ).status
    ).toBe(403);

    // 3. Accountant cannot update settings -> 403; Owner rejects unknown placeholder -> 400
    mockState.role = "accountant";
    expect(
      (
        await putSettingsRoute(
          jsonReq("http://localhost/api/accounting/settings", "PUT", {
            reminder_daily_cap: 10,
          })
        )
      ).status
    ).toBe(403);

    mockState.role = "owner";
    expect(
      (
        await putSettingsRoute(
          jsonReq("http://localhost/api/accounting/settings", "PUT", {
            reminder_template: "Hi {customer} {unknown_placeholder}",
          })
        )
      ).status
    ).toBe(400);

    // 4. Cross-user isolation: userA accessing userB's contactId -> 404
    expect(
      (
        await getPreviewRoute(
          new Request(
            `http://localhost/api/accounting/reminders/preview?contactId=${contactB}`
          )
        )
      ).status
    ).toBe(404);
    expect(
      (
        await postSendRoute(
          jsonReq("http://localhost/api/accounting/reminders/send", "POST", {
            contactId: contactB,
            messageText: "hi",
          })
        )
      ).status
    ).toBe(404);
    expect(
      (
        await postLogOpenedRoute(
          jsonReq("http://localhost/api/accounting/reminders/log-opened", "POST", {
            contactId: contactB,
            messageText: "hi",
          })
        )
      ).status
    ).toBe(404);

    // 5. Invalid input -> 400
    expect(
      (
        await getPreviewRoute(
          new Request("http://localhost/api/accounting/reminders/preview?contactId=bad-uuid")
        )
      ).status
    ).toBe(400);
    expect(
      (
        await postSendRoute(
          jsonReq("http://localhost/api/accounting/reminders/send", "POST", {
            contactId: contactB,
            messageText: "",
          })
        )
      ).status
    ).toBe(400);
    expect(
      (
        await getHistoryRoute(
          new Request("http://localhost/api/accounting/reminders/history?invoiceId=not-a-uuid")
        )
      ).status
    ).toBe(400);
    console.log("REM_ROUTE_STATUSES:", JSON.stringify({ unauth401: unauthStatuses }));
    console.log(
      "REMINDERS_HTTP_STATUS_TABLE:",
      JSON.stringify([
        { route: "/api/accounting/reminders/queue", unauth: 401, staff: 200 },
        { route: "/api/accounting/reminders/preview", unauth: 401, otherUser: 404, badInput: 400 },
        { route: "/api/accounting/reminders/send", unauth: 401, staff: 403, otherUser: 404, badInput: 400 },
        { route: "/api/accounting/reminders/send-batch", unauth: 401, staff: 403 },
        { route: "/api/accounting/reminders/log-opened", unauth: 401, staff: 403, otherUser: 404 },
        { route: "/api/accounting/reminders/history", unauth: 401, staff: 200, badInput: 400 },
        { route: "/api/accounting/reminders/status", unauth: 401, staff: 200 },
      ])
    );
  }, 15000);
});
