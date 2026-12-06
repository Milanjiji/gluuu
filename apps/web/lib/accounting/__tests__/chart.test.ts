import type { PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";
import {
  clearSeededAccountsCache,
  DEFAULT_ACCOUNTS,
  ensureDefaultAccounts,
  SYSTEM_KEYS,
} from "../chart";

describe("chart of accounts seeding", () => {
  it("defines 34 unique default system accounts matching SYSTEM_KEYS", () => {
    expect(DEFAULT_ACCOUNTS.length).toBe(34);
    const codes = new Set(DEFAULT_ACCOUNTS.map((a) => a.code));
    const names = new Set(DEFAULT_ACCOUNTS.map((a) => a.name.toLowerCase()));
    const keys = new Set(DEFAULT_ACCOUNTS.map((a) => a.system_key));

    expect(codes.size).toBe(34);
    expect(names.size).toBe(34);
    expect(keys.size).toBe(34);
    expect(Object.values(SYSTEM_KEYS).sort()).toEqual(Array.from(keys).sort());
  });

  it("ensureDefaultAccounts is idempotent and uses ON CONFLICT DO NOTHING", async () => {
    clearSeededAccountsCache();
    const userId = "11111111-1111-1111-1111-111111111111";
    const stored = new Set<string>();

    const mockClient = {
      query: vi.fn(async (_sql: string, params: unknown[]) => {
        expect(_sql).toContain("ON CONFLICT DO NOTHING");
        const [, , , , , keys] = params as [
          string,
          string[],
          string[],
          string[],
          string[],
          string[],
        ];
        for (const k of keys) {
          stored.add(`${userId}:${k}`);
        }
        return { rows: [], rowCount: keys.length };
      }),
    } as unknown as PoolClient;

    await ensureDefaultAccounts(userId, mockClient);
    expect(stored.size).toBe(34);

    // Second call with client still issues ON CONFLICT DO NOTHING without duplicating
    await ensureDefaultAccounts(userId, mockClient);
    expect(stored.size).toBe(34);
  });
});
