import type { PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
  postEntry,
  repostSource,
  reverseEntry,
} from "../ledger";

const USER_ID = "11111111-1111-1111-1111-111111111111";
const ACC_CASH = "22222222-2222-2222-2222-222222222222";
const ACC_SALES = "33333333-3333-3333-3333-333333333333";

function createMockLedgerClient(opts?: {
  lockDate?: string | null;
  alreadyReversed?: boolean;
}) {
  const entries = new Map<
    string,
    {
      id: string;
      entry_number: string;
      entry_date: string;
      narration: string;
      source_type: string;
      source_id: string | null;
      reversed_by_entry_id: string | null;
    }
  >();
  const linesByEntry = new Map<
    string,
    Array<{
      account_id: string;
      debit_paise: number;
      credit_paise: number;
      line_narration: string | null;
      contact_id: string | null;
    }>
  >();
  let seq = 0;

  const client = {
    query: vi.fn(async (sql: string, params: unknown[] = []) => {
      if (sql.includes("INSERT INTO accounting_settings")) {
        return { rows: [] };
      }
      if (sql.includes("SELECT lock_date::text")) {
        return { rows: [{ lock_date: opts?.lockDate ?? null }] };
      }
      if (sql.includes("FROM accounting_accounts") && sql.includes("ANY($1::uuid[])")) {
        return {
          rows: [
            { id: ACC_CASH, is_active: true },
            { id: ACC_SALES, is_active: true },
          ],
        };
      }
      if (sql.includes("COALESCE(MAX(entry_number), 0)")) {
        return { rows: [{ max_num: String(seq) }] };
      }
      if (sql.includes("INSERT INTO accounting_ledger_entries")) {
        seq += 1;
        const id = `entry-${seq}`;
        entries.set(id, {
          id,
          entry_number: String(params[1]),
          entry_date: String(params[2]),
          narration: String(params[3]),
          source_type: String(params[4]),
          source_id: (params[7] as string | null) ?? null,
          reversed_by_entry_id: opts?.alreadyReversed ? "entry-prev-rev" : null,
        });
        return { rows: [{ id }] };
      }
      if (sql.includes("INSERT INTO accounting_ledger_lines")) {
        const entryId = String(params[0]);
        const accIds = params[2] as string[];
        const debits = params[3] as string[];
        const credits = params[4] as string[];
        const narrs = params[5] as (string | null)[];
        const contacts = params[6] as (string | null)[];
        linesByEntry.set(
          entryId,
          accIds.map((account_id, i) => ({
            account_id,
            debit_paise: Number(debits[i]),
            credit_paise: Number(credits[i]),
            line_narration: narrs[i],
            contact_id: contacts[i],
          }))
        );
        return { rows: [] };
      }
      if (sql.includes("FROM accounting_ledger_entries") && sql.includes("FOR UPDATE")) {
        const entry = entries.get(String(params[0]));
        return { rows: entry ? [entry] : [] };
      }
      if (sql.includes("FROM accounting_ledger_lines") && sql.includes("WHERE entry_id = $1")) {
        return { rows: linesByEntry.get(String(params[0])) || [] };
      }
      if (sql.includes("UPDATE accounting_ledger_entries") && sql.includes("SET reversed_by_entry_id")) {
        const orig = entries.get(String(params[1]));
        if (orig) orig.reversed_by_entry_id = String(params[0]);
        return { rows: [] };
      }
      if (sql.includes("FROM accounting_ledger_entries") && sql.includes("reversed_by_entry_id IS NULL")) {
        const live = Array.from(entries.values()).filter(
          (e) =>
            e.source_type === params[1] &&
            e.source_id === params[2] &&
            e.reversed_by_entry_id === null
        );
        return { rows: live.map((e) => ({ id: e.id })) };
      }
      return { rows: [] };
    }),
  } as unknown as PoolClient;

  return { client, entries, linesByEntry };
}

describe("ledger posting engine", () => {
  it("accepts a balanced entry and assigns entry_number", async () => {
    const { client, entries, linesByEntry } = createMockLedgerClient();
    const id = await postEntry(client, {
      userId: USER_ID,
      entryDate: "2026-12-01",
      narration: "Cash sale",
      sourceType: "manual",
      lines: [
        { accountId: ACC_CASH, debitPaise: 15000 },
        { accountId: ACC_SALES, creditPaise: 15000 },
      ],
    });
    expect(id).toBe("entry-1");
    expect(entries.get(id)?.entry_number).toBe("1");
    expect(linesByEntry.get(id)).toHaveLength(2);
  });

  it("rejects an unbalanced entry with LedgerImbalanceError and exact difference", async () => {
    const { client } = createMockLedgerClient();
    await expect(
      postEntry(client, {
        userId: USER_ID,
        entryDate: "2026-12-01",
        narration: "Unbalanced",
        sourceType: "manual",
        lines: [
          { accountId: ACC_CASH, debitPaise: 15000 },
          { accountId: ACC_SALES, creditPaise: 12000 },
        ],
      })
    ).rejects.toSatisfy((err: unknown) => {
      return (
        err instanceof LedgerImbalanceError &&
        err.debitPaise === 15000 &&
        err.creditPaise === 12000 &&
        err.differencePaise === 3000
      );
    });
  });

  it("rejects single-line entries and zero/negative amounts", async () => {
    const { client } = createMockLedgerClient();
    await expect(
      postEntry(client, {
        userId: USER_ID,
        entryDate: "2026-12-01",
        narration: "Single line",
        sourceType: "manual",
        lines: [{ accountId: ACC_CASH, debitPaise: 100 }],
      })
    ).rejects.toThrow(LedgerValidationError);

    await expect(
      postEntry(client, {
        userId: USER_ID,
        entryDate: "2026-12-01",
        narration: "Zero line",
        sourceType: "manual",
        lines: [
          { accountId: ACC_CASH, debitPaise: 0 },
          { accountId: ACC_SALES, creditPaise: 0 },
        ],
      })
    ).rejects.toThrow(LedgerValidationError);

    await expect(
      postEntry(client, {
        userId: USER_ID,
        entryDate: "2026-12-01",
        narration: "Negative line",
        sourceType: "manual",
        lines: [
          { accountId: ACC_CASH, debitPaise: -100 },
          { accountId: ACC_SALES, creditPaise: -100 },
        ],
      })
    ).rejects.toThrow(LedgerValidationError);
  });

  it("rejects entries on or before lock_date with PeriodLockedError", async () => {
    const { client } = createMockLedgerClient({ lockDate: "2026-11-30" });
    await expect(
      postEntry(client, {
        userId: USER_ID,
        entryDate: "2026-11-30",
        narration: "Locked date",
        sourceType: "manual",
        lines: [
          { accountId: ACC_CASH, debitPaise: 500 },
          { accountId: ACC_SALES, creditPaise: 500 },
        ],
      })
    ).rejects.toThrow(PeriodLockedError);
  });

  it("reverseEntry flips every line and cannot be done twice", async () => {
    const { client, entries, linesByEntry } = createMockLedgerClient();
    const origId = await postEntry(client, {
      userId: USER_ID,
      entryDate: "2026-12-01",
      narration: "Original",
      sourceType: "manual",
      lines: [
        { accountId: ACC_CASH, debitPaise: 25000 },
        { accountId: ACC_SALES, creditPaise: 25000 },
      ],
    });

    const revId = await reverseEntry(client, {
      userId: USER_ID,
      entryId: origId,
      entryDate: "2026-12-02",
    });
    expect(entries.get(origId)?.reversed_by_entry_id).toBe(revId);
    const revLines = linesByEntry.get(revId)!;
    expect(revLines[0]).toMatchObject({
      account_id: ACC_CASH,
      debit_paise: 0,
      credit_paise: 25000,
    });
    expect(revLines[1]).toMatchObject({
      account_id: ACC_SALES,
      debit_paise: 25000,
      credit_paise: 0,
    });

    // Second reversal must be rejected
    await expect(
      reverseEntry(client, {
        userId: USER_ID,
        entryId: origId,
        entryDate: "2026-12-03",
      })
    ).rejects.toThrow("already been reversed");
  });

  it("repostSource reverses live entries and posts the new entry", async () => {
    const { client, entries } = createMockLedgerClient();
    const sourceId = "44444444-4444-4444-4444-444444444444";

    const firstId = await postEntry(client, {
      userId: USER_ID,
      entryDate: "2026-12-01",
      narration: "Invoice v1",
      sourceType: "invoice",
      sourceId,
      lines: [
        { accountId: ACC_CASH, debitPaise: 10000 },
        { accountId: ACC_SALES, creditPaise: 10000 },
      ],
    });

    const secondId = await repostSource(client, {
      userId: USER_ID,
      sourceType: "invoice",
      sourceId,
      newPosting: {
        entryDate: "2026-12-02",
        narration: "Invoice v2",
        lines: [
          { accountId: ACC_CASH, debitPaise: 20000 },
          { accountId: ACC_SALES, creditPaise: 20000 },
        ],
      },
    });

    expect(entries.get(firstId)?.reversed_by_entry_id).toBeTruthy();
    expect(secondId).toBe("entry-3");
    expect(entries.get(secondId!)?.reversed_by_entry_id).toBeNull();
  });
});
