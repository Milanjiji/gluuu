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
import { ensureDefaultAccounts } from "@/lib/accounting/chart";
import {
  GET as getEstimatesRoute,
  POST as postEstimateRoute,
} from "@/app/api/accounting/estimates/route";
import {
  GET as getEstimateRoute,
  DELETE as deleteEstimateRoute,
} from "@/app/api/accounting/estimates/[id]/route";
import {
  GET as getRecurringRoute,
  POST as postRecurringRoute,
} from "@/app/api/accounting/recurring/route";
import {
  GET as getRecurringOneRoute,
  DELETE as deleteRecurringRoute,
} from "@/app/api/accounting/recurring/[id]/route";
import {
  GET as getSchedulerRunRoute,
  POST as postSchedulerRunRoute,
} from "@/app/api/internal/recurring/run/route";
import { runDueProfiles } from "@/lib/accounting/recurring";

function jsonReq(url: string, method: string, body?: unknown) {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe.skipIf(!RUN_DB)("Estimates, Recurring & Scheduler HTTP Routes", () => {
  let userA = "";
  let userB = "";
  let custA = "";
  let custB = "";
  let estA = "";
  let recA = "";
  let origCronSecret: string | undefined;

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      process.loadEnvFile(path.resolve(__dirname, "../../../.env"));
    }
    origCronSecret = process.env.CRON_SECRET;

    const u1 = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'HTTP Est/Rec A') RETURNING id`,
      [`http-er-a-${crypto.randomUUID()}@example.com`]
    );
    const u2 = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'HTTP Est/Rec B') RETURNING id`,
      [`http-er-b-${crypto.randomUUID()}@example.com`]
    );
    userA = u1.rows[0].id;
    userB = u2.rows[0].id;
    await ensureDefaultAccounts(userA);
    await ensureDefaultAccounts(userB);

    const c1 = await query<{ id: string }>(
      `INSERT INTO accounting_contacts (user_id, name, type) VALUES ($1, 'Cust A', 'customer') RETURNING id`,
      [userA]
    );
    const c2 = await query<{ id: string }>(
      `INSERT INTO accounting_contacts (user_id, name, type) VALUES ($1, 'Cust B', 'customer') RETURNING id`,
      [userB]
    );
    custA = c1.rows[0].id;
    custB = c2.rows[0].id;
  });

  afterAll(async () => {
    if (origCronSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = origCronSecret;
    }
    await withTransaction(async (client) => {
      await client.query(`SET LOCAL app.tenant_purge = 'on'`);
      if (userA) await client.query(`DELETE FROM auth_users WHERE id = $1`, [userA]);
      if (userB) await client.query(`DELETE FROM auth_users WHERE id = $1`, [userB]);
    });
    await getPool().end();
  });

  it("enforces auth, RBAC, 404 isolation, and 400 validation on estimates routes", async () => {
    mockState.userId = "";
    expect(
      (await getEstimatesRoute(new Request("http://localhost/api/accounting/estimates"))).status
    ).toBe(401);

    mockState.userId = userA;
    mockState.role = "staff";
    expect(
      (await getEstimatesRoute(new Request("http://localhost/api/accounting/estimates"))).status
    ).toBe(200);
    expect(
      (
        await postEstimateRoute(
          jsonReq("http://localhost/api/accounting/estimates", "POST", {
            contact_id: custA,
            items: [{ description: "S1", quantity: 1, unit_price: 100, gst_rate: 0 }],
          })
        )
      ).status
    ).toBe(403);

    mockState.role = "accountant";
    const createRes = await postEstimateRoute(
      jsonReq("http://localhost/api/accounting/estimates", "POST", {
        contact_id: custA,
        items: [{ description: "A1", quantity: 1, unit_price: 100, gst_rate: 18 }],
      })
    );
    expect(createRes.status).toBe(201);
    estA = (await createRes.json()).estimate.id;

    expect(
      (
        await deleteEstimateRoute(
          new Request(`http://localhost/api/accounting/estimates/${estA}`, { method: "DELETE" }),
          { params: Promise.resolve({ id: estA }) }
        )
      ).status
    ).toBe(403);

    // Invalid input -> 400
    expect(
      (
        await postEstimateRoute(
          jsonReq("http://localhost/api/accounting/estimates", "POST", {
            contact_id: "bad-uuid",
            items: [],
          })
        )
      ).status
    ).toBe(400);

    // Another user -> 404
    mockState.userId = userB;
    mockState.role = "owner";
    expect(
      (
        await getEstimateRoute(
          new Request(`http://localhost/api/accounting/estimates/${estA}`),
          { params: Promise.resolve({ id: estA }) }
        )
      ).status
    ).toBe(404);

    // Owner delete -> 200
    mockState.userId = userA;
    mockState.role = "owner";
    expect(
      (
        await deleteEstimateRoute(
          new Request(`http://localhost/api/accounting/estimates/${estA}`, { method: "DELETE" }),
          { params: Promise.resolve({ id: estA }) }
        )
      ).status
    ).toBe(200);
  });

  it("enforces auth, RBAC, 404 isolation, and 400 validation on recurring routes", async () => {
    mockState.userId = "";
    expect(
      (await getRecurringRoute(new Request("http://localhost/api/accounting/recurring"))).status
    ).toBe(401);

    mockState.userId = userA;
    mockState.role = "staff";
    expect(
      (await getRecurringRoute(new Request("http://localhost/api/accounting/recurring"))).status
    ).toBe(200);
    expect(
      (
        await postRecurringRoute(
          jsonReq("http://localhost/api/accounting/recurring", "POST", {
            kind: "invoice",
            name: "Staff attempt",
            frequency_unit: "month",
            frequency_interval: 1,
            start_date: "2026-09-01",
            payload: {
              contact_id: custA,
              lines: [{ description: "Fee", quantity: 1, unit_price: 100, gst_rate: 0 }],
            },
          })
        )
      ).status
    ).toBe(403);

    mockState.role = "accountant";
    const createRes = await postRecurringRoute(
      jsonReq("http://localhost/api/accounting/recurring", "POST", {
        kind: "invoice",
        name: "Accountant Profile",
        frequency_unit: "month",
        frequency_interval: 1,
        start_date: "2099-01-01",
        payload: {
          contact_id: custA,
          lines: [{ description: "Fee", quantity: 1, unit_price: 100, gst_rate: 0 }],
        },
      })
    );
    expect(createRes.status).toBe(201);
    recA = (await createRes.json()).profile.id;

    expect(
      (
        await deleteRecurringRoute(
          new Request(`http://localhost/api/accounting/recurring/${recA}`, { method: "DELETE" }),
          { params: Promise.resolve({ id: recA }) }
        )
      ).status
    ).toBe(403);

    // Invalid input -> 400
    expect(
      (
        await postRecurringRoute(
          jsonReq("http://localhost/api/accounting/recurring", "POST", {
            kind: "invoice",
            name: "",
            frequency_unit: "month",
            frequency_interval: 999,
            start_date: "bad",
            payload: {},
          })
        )
      ).status
    ).toBe(400);

    // Another user -> 404
    mockState.userId = userB;
    mockState.role = "owner";
    expect(
      (
        await getRecurringOneRoute(
          new Request(`http://localhost/api/accounting/recurring/${recA}`),
          { params: Promise.resolve({ id: recA }) }
        )
      ).status
    ).toBe(404);
    expect(custB).toBeTruthy();

    // Owner delete -> 200
    mockState.userId = userA;
    mockState.role = "owner";
    expect(
      (
        await deleteRecurringRoute(
          new Request(`http://localhost/api/accounting/recurring/${recA}`, { method: "DELETE" }),
          { params: Promise.resolve({ id: recA }) }
        )
      ).status
    ).toBe(200);
  });

  it("enforces CRON_SECRET on GET and POST /api/internal/recurring/run (503, 401, 200)", async () => {
    delete process.env.CRON_SECRET;
    const unsetPost = await postSchedulerRunRoute(
      new Request("http://localhost/api/internal/recurring/run", { method: "POST" })
    );
    const unsetGet = await getSchedulerRunRoute(
      new Request("http://localhost/api/internal/recurring/run", { method: "GET" })
    );
    expect(unsetPost.status).toBe(503);
    expect(unsetGet.status).toBe(503);

    process.env.CRON_SECRET = "test-cron-secret-value";
    const noHeaderPost = await postSchedulerRunRoute(
      new Request("http://localhost/api/internal/recurring/run", { method: "POST" })
    );
    const noHeaderGet = await getSchedulerRunRoute(
      new Request("http://localhost/api/internal/recurring/run", { method: "GET" })
    );
    expect(noHeaderPost.status).toBe(401);
    expect(noHeaderGet.status).toBe(401);

    const wrongPost = await postSchedulerRunRoute(
      new Request("http://localhost/api/internal/recurring/run", {
        method: "POST",
        headers: { Authorization: "Bearer wrong-secret" },
      })
    );
    const wrongGet = await getSchedulerRunRoute(
      new Request("http://localhost/api/internal/recurring/run", {
        method: "GET",
        headers: { Authorization: "Bearer wrong-secret" },
      })
    );
    expect(wrongPost.status).toBe(401);
    expect(wrongGet.status).toBe(401);

    // Test isolation check: ensure no active due profiles belong to other users
    const otherDueRes = await query<{ c: string }>(
      `SELECT COUNT(*)::text AS c
       FROM accounting_recurring_profiles
       WHERE user_id NOT IN ($1, $2)
         AND deleted_at IS NULL
         AND status = 'active'
         AND next_run_date IS NOT NULL
         AND next_run_date <= CURRENT_DATE`,
      [userA, userB]
    );
    const otherDueCount = Number(otherDueRes.rows[0]?.c || 0);
    const otherDocsBefore = Number(
      (
        await query<{ c: string }>(
          `SELECT (
             (SELECT COUNT(*) FROM accounting_invoices WHERE user_id NOT IN ($1, $2) AND recurring_profile_id IS NOT NULL) +
             (SELECT COUNT(*) FROM accounting_expenses WHERE user_id NOT IN ($1, $2) AND recurring_profile_id IS NOT NULL)
           )::text AS c`,
          [userA, userB]
        )
      ).rows[0]?.c || 0
    );

    if (otherDueCount > 0) {
      console.warn(
        `SCHEDULER_ISOLATION_WARN: ${otherDueCount} active due profile(s) belong to other users; skipping global CRON_SECRET 200 call and running scoped runDueProfiles({ userId }) instead.`
      );
      const scopedRes = await runDueProfiles({ userId: userA });
      expect(typeof scopedRes.processed).toBe("number");
    } else {
      const okGet = await getSchedulerRunRoute(
        new Request("http://localhost/api/internal/recurring/run", {
          method: "GET",
          headers: { Authorization: "Bearer test-cron-secret-value" },
        })
      );
      expect(okGet.status).toBe(200);
      const okBody = await okGet.json();
      expect(okBody.success).toBe(true);
      expect(typeof okBody.processed).toBe("number");
    }

    const otherDocsAfter = Number(
      (
        await query<{ c: string }>(
          `SELECT (
             (SELECT COUNT(*) FROM accounting_invoices WHERE user_id NOT IN ($1, $2) AND recurring_profile_id IS NOT NULL) +
             (SELECT COUNT(*) FROM accounting_expenses WHERE user_id NOT IN ($1, $2) AND recurring_profile_id IS NOT NULL)
           )::text AS c`,
          [userA, userB]
        )
      ).rows[0]?.c || 0
    );
    expect(otherDocsAfter).toBe(otherDocsBefore);
    console.log(
      "SCHEDULER_ISOLATION_PROOF:",
      JSON.stringify({ otherDueCount, otherDocsBefore, otherDocsAfter })
    );
  });
});
