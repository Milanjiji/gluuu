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
import { recordAudit, SYSTEM_AUDIT_CONTEXT } from "@/lib/accounting/audit";
import { GET as getAudit } from "@/app/api/accounting/audit/route";
import { GET as getAuditEntry } from "@/app/api/accounting/audit/[id]/route";
import { GET as getAuditFilters } from "@/app/api/accounting/audit/filters/route";
import { GET as getAuditExport } from "@/app/api/accounting/audit/export/route";
import { GET as getEntityHistory } from "@/app/api/accounting/audit/entity/[entityType]/[entityId]/route";

function req(url: string) {
  return new Request(url, { method: "GET" });
}

describe.skipIf(!RUN_DB)("Audit HTTP routes (RUN_DB_TESTS=1 only)", () => {
  let userId = "";
  let otherUserId = "";
  let entryId = "";
  let otherEntryId = "";

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      process.loadEnvFile(path.resolve(__dirname, "../../../.env"));
    }
    const mk = async (name: string) => {
      const r = await query<{ id: string }>(
        `INSERT INTO auth_users (email, password_hash, name) VALUES ($1, 'hash', $2) RETURNING id`,
        [`audit-http-${Date.now()}-${crypto.randomUUID().slice(0, 6)}@example.com`, name]
      );
      return r.rows[0].id;
    };
    userId = await mk("Http Owner");
    otherUserId = await mk("Other Owner");
    await ensureDefaultAccounts(userId);
    await ensureDefaultAccounts(otherUserId);
    mockState.userId = userId;
    mockState.role = "owner";
    entryId = (await withTransaction(async (c) => {
      const r = await recordAudit(c, {
        userId, actor: SYSTEM_AUDIT_CONTEXT, action: "test.create",
        entityType: "test", entityLabel: "=evil formula",
        summary: "seeded row =SUM(A1)",
      });
      return r.id!;
    })) as string;
    otherEntryId = (await withTransaction(async (c) => {
      const r = await recordAudit(c, {
        userId: otherUserId, actor: SYSTEM_AUDIT_CONTEXT, action: "test.create",
        entityType: "test", summary: "other tenant row",
      });
      return r.id!;
    })) as string;
    console.log("HTTP_SEED", JSON.stringify({ entryId, otherEntryId }));
  });

  afterAll(async () => { await closePool(); });

  it("401 when unauthenticated", async () => {
    mockState.userId = "";
    const res = await getAudit(req("http://localhost/api/accounting/audit"));
    expect(res.status).toBe(401);
    mockState.userId = userId;
  });

  it("403 for accountant and staff roles", async () => {
    for (const role of ["accountant", "staff"] as const) {
      mockState.role = role;
      const res = await getAudit(req("http://localhost/api/accounting/audit"));
      expect(res.status).toBe(403);
      const byId = await getAuditEntry(req(`http://localhost/api/accounting/audit/${entryId}`), { params: Promise.resolve({ id: entryId }) });
      expect(byId.status).toBe(403);
      const exp = await getAuditExport(req("http://localhost/api/accounting/audit/export"));
      expect(exp.status).toBe(403);
    }
    mockState.role = "owner";
  });

  it("owner lists rows, gets filters, reads entry, sees export self-audit row", async () => {
    const list = await getAudit(req("http://localhost/api/accounting/audit?limit=5"));
    expect(list.status).toBe(200);
    const listBody = await list.json();
    expect(listBody.success).toBe(true);
    expect(listBody.rows.length).toBeGreaterThan(0);

    const filters = await getAuditFilters();
    expect(filters.status).toBe(200);
    const fBody = await filters.json();
    expect(Array.isArray(fBody.entityTypes)).toBe(true);

    const one = await getAuditEntry(req(`http://localhost/api/accounting/audit/${entryId}`), { params: Promise.resolve({ id: entryId }) });
    expect(one.status).toBe(200);
    expect((await one.json()).row.id).toBe(entryId);

    const hist = await getEntityHistory(req("http://localhost/api/accounting/audit/entity/test/x"), {
      params: Promise.resolve({ entityType: "test", entityId: crypto.randomUUID() }),
    });
    expect(hist.status).toBe(200);

    const exp = await getAuditExport(req("http://localhost/api/accounting/audit/export"));
    expect(exp.status).toBe(200);
    const csv = await exp.text();
    expect(csv.split("\n")[0]).toContain("seq");
    // Formula-leading cells must be quote-prefixed in the CSV.
    // Cells starting with = get the quote prefix; mid-string = is left alone.
    expect(csv).toContain("'=evil formula");
    expect(csv).toContain("seeded row =SUM(A1)");
    console.log("HTTP_CSV_HEAD:", csv.split("\n").slice(0, 2).join(" | ").slice(0, 300));

    const after = await query<{ action: string }>(
      `SELECT action FROM accounting_audit_log WHERE user_id = $1 AND action = 'audit.export' ORDER BY seq DESC LIMIT 1`,
      [userId]
    );
    expect(after.rows[0].action).toBe("audit.export");
  });

  it("400 on bad params, 404 on missing/other-tenant entry", async () => {
    const badLimit = await getAudit(req("http://localhost/api/accounting/audit?limit=abc"));
    expect(badLimit.status).toBe(400);
    const badDate = await getAudit(req("http://localhost/api/accounting/audit?from=2026/01/01"));
    expect(badDate.status).toBe(400);
    const badId = await getAuditEntry(req("http://localhost/api/accounting/audit/nope"), { params: Promise.resolve({ id: "nope" }) });
    expect(badId.status).toBe(400);
    const missing = await getAuditEntry(req(`http://localhost/api/accounting/audit/${crypto.randomUUID()}`), { params: Promise.resolve({ id: crypto.randomUUID() }) });
    expect(missing.status).toBe(404);
    const other = await getAuditEntry(req(`http://localhost/api/accounting/audit/${otherEntryId}`), { params: Promise.resolve({ id: otherEntryId }) });
    expect(other.status).toBe(404);
    const badEntity = await getEntityHistory(req("http://localhost/api/accounting/audit/entity/test/nope"), {
      params: Promise.resolve({ entityType: "test", entityId: "nope" }),
    });
    expect(badEntity.status).toBe(400);
  });
});

