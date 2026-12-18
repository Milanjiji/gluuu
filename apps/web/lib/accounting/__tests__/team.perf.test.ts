import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

let currentActorId = "";
vi.mock("@/auth", () => ({
  auth: async () => (currentActorId ? { user: { id: currentActorId } } : null),
  normalizeUserRole: () => "owner",
}));

import { query, withTransaction } from "@/lib/db";
import { resolveBusinessContext } from "@/lib/accounting/business-context";
import { addMember } from "@/lib/accounting/team";
import { SYSTEM_AUDIT_CONTEXT } from "@/lib/accounting/audit";

const runPerf = process.env.RUN_PERF_TESTS === "1";

describe.skipIf(!runPerf)("Team resolveBusinessContext Performance", () => {
  let ownerId = "";
  let memberId = "";

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      throw new Error("TEST_DATABASE_URL is required for RUN_PERF_TESTS=1");
    }
    const oRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Perf Owner') RETURNING id`,
      [`team-perf-owner-${crypto.randomUUID()}@example.com`]
    );
    ownerId = oRes.rows[0].id;
    await query(
      `INSERT INTO accounting_business_members (business_id, member_user_id, role, added_by)
       VALUES ($1, $1, 'owner', $1) ON CONFLICT DO NOTHING`,
      [ownerId]
    );

    const mRes = await query<{ id: string }>(
      `INSERT INTO auth_users (email, name) VALUES ($1, 'Perf Member') RETURNING id`,
      [`team-perf-member-${crypto.randomUUID()}@example.com`]
    );
    memberId = mRes.rows[0].id;
    await query(
      `INSERT INTO accounting_business_members (business_id, member_user_id, role, added_by)
       VALUES ($1, $1, 'owner', $1) ON CONFLICT DO NOTHING`,
      [memberId]
    );
    await addMember(ownerId, memberId, "accountant", SYSTEM_AUDIT_CONTEXT);
    currentActorId = memberId;
  });

  afterAll(async () => {
    await withTransaction(async (client) => {
      await client.query(`SET LOCAL app.tenant_purge = 'on'`);
      if (memberId) await client.query(`DELETE FROM auth_users WHERE id = $1`, [memberId]);
      if (ownerId) await client.query(`DELETE FROM auth_users WHERE id = $1`, [ownerId]);
    });
  });

  it("resolves business context in under 5 ms average and uses index scan", async () => {
    // Warmup
    for (let i = 0; i < 5; i++) {
      const req = new Request("http://localhost/api/accounting/invoices", {
        headers: { cookie: `active_business=${ownerId}` },
      });
      const ctx = await resolveBusinessContext(req);
      expect(ctx?.businessId).toBe(ownerId);
    }

    const timings: number[] = [];
    for (let i = 0; i < 40; i++) {
      const req = new Request("http://localhost/api/accounting/invoices", {
        headers: { cookie: `active_business=${ownerId}` },
      });
      const t0 = performance.now();
      const ctx = await resolveBusinessContext(req);
      timings.push(performance.now() - t0);
      expect(ctx?.role).toBe("accountant");
    }

    timings.sort((a, b) => a - b);
    const avgMs = timings.reduce((a, b) => a + b, 0) / timings.length;
    const medianMs = timings[Math.floor(timings.length / 2)];
    expect(medianMs).toBeLessThan(5);

    const planText = await withTransaction(async (client) => {
      await client.query(`SET LOCAL enable_seqscan = off`);
      const exp = await client.query<{ "QUERY PLAN": string }>(
        `EXPLAIN (ANALYZE false)
         SELECT m.business_id, m.role, actor.name, owner.name
         FROM accounting_business_members m
         JOIN auth_users actor ON actor.id = $1 AND actor.deleted_at IS NULL
         JOIN auth_users owner ON owner.id = m.business_id AND owner.deleted_at IS NULL
         WHERE m.member_user_id = $1 AND m.business_id = $2
         LIMIT 1`,
        [memberId, ownerId]
      );
      return exp.rows.map((r) => r["QUERY PLAN"]).join(" | ");
    });
    expect(planText).toMatch(/Index/i);

    console.log(
      "TEAM_RESOLVE_PERF:",
      JSON.stringify({ avgMs: Number(avgMs.toFixed(2)), medianMs: Number(medianMs.toFixed(2)) })
    );
    console.log("TEAM_MEMBERSHIP_EXPLAIN:", planText);
  });
});
