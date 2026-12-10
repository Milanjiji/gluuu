import { describe, expect, it } from "vitest";
import {
  computeStatementDedupeHash,
  escapeCsvCell,
  parseBankCsvForImport,
  parseCsvText,
  parseStatementAmountPaise,
  parseStatementDate,
} from "@/lib/accounting/bank-parse";
import {
  detectVoidedPairLineIds,
  findGroupSuggestions,
  scoreSingleCandidate,
  validateMatchSums,
} from "@/lib/accounting/bank-match-math";

describe("Bank CSV parsing, amounts, dates, and matching math", () => {
  it("parses RFC 4180 CSV with BOM, quotes, embedded commas/newlines, and CRLF", () => {
    const csv =
      "\uFEFFDate,Description,Amount\r\n" +
      '01/08/2026,"NEFT, ""ACME""\nPayment","1,00,000.50"\r\n' +
      "\r\n";
    const rows = parseCsvText(csv);
    expect(rows.length).toBe(2);
    expect(rows[1][1]).toBe('NEFT, "ACME"\nPayment');
    expect(rows[1][2]).toBe("1,00,000.50");
  });

  it("parses all 5 date formats and rejects invalid calendar dates", () => {
    expect(parseStatementDate("05/08/2026", "DD/MM/YYYY")).toBe("2026-08-05");
    expect(parseStatementDate("05-08-2026", "DD-MM-YYYY")).toBe("2026-08-05");
    expect(parseStatementDate("05-Aug-2026", "DD-Mon-YYYY")).toBe("2026-08-05");
    expect(parseStatementDate("2026-08-05", "YYYY-MM-DD")).toBe("2026-08-05");
    expect(parseStatementDate("05/08/26", "DD/MM/YY")).toBe("2026-08-05");
    expect(parseStatementDate("31/02/2026", "DD/MM/YYYY")).toBeNull();
  });

  it("parses statement amounts in exact integer paise without floats", () => {
    expect(parseStatementAmountPaise("₹1,00,000.50")).toBe(10000050);
    expect(parseStatementAmountPaise("(2,500.25)")).toBe(-250025);
    expect(parseStatementAmountPaise("1,200.00 Dr")).toBe(-120000);
    expect(parseStatementAmountPaise("1,200.00 Cr")).toBe(120000);
    expect(parseStatementAmountPaise("   ")).toBe(0);
    expect(() => parseStatementAmountPaise("10.123")).toThrow("more than 2 decimal");
  });

  it("tracks balance continuity warnings, dedupe occurrences, and CSV escaping", () => {
    const csv = [
      "Date,Description,Withdrawal,Deposit,Balance",
      '01/08/2026,"Opening Deposit","","1,000.00","1,000.00"',
      '02/08/2026,"Coffee","","","1,000.00"', // zero skipped
      '02/08/2026,"Bank Fee","100.00","","900.00"',
      '02/08/2026,"Bank Fee","100.00","","750.00"', // continuity break: 900 - 100 != 750
    ].join("\n");

    const res = parseBankCsvForImport({
      csvText: csv,
      accountId: "acc-1",
      mapping: {
        dateColumn: "Date",
        dateFormat: "DD/MM/YYYY",
        descriptionColumn: "Description",
        amountMode: "split",
        withdrawalColumn: "Withdrawal",
        depositColumn: "Deposit",
        balanceColumn: "Balance",
      },
    });

    expect(res.errors).toEqual([]);
    expect(res.skippedZeroCount).toBe(1);
    expect(res.parsedRows.length).toBe(3);
    expect(res.parsedRows[1].occurrenceInFile).toBe(1);
    expect(res.parsedRows[2].occurrenceInFile).toBe(2);
    expect(res.warnings.length).toBe(1);
    expect(res.warnings[0].rowNumber).toBe(4);

    const h1 = computeStatementDedupeHash({
      accountId: "acc-1",
      lineDate: "2026-08-02",
      amountPaise: -10000,
      description: "  Bank   Fee ",
      reference: null,
    });
    const h2 = computeStatementDedupeHash({
      accountId: "acc-1",
      lineDate: "2026-08-02",
      amountPaise: -10000,
      description: "bank fee",
      reference: null,
    });
    expect(h1).toBe(h2);

    expect(escapeCsvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(escapeCsvCell("+100")).toBe("'+100");
    expect(escapeCsvCell("-100")).toBe("'-100");
    expect(escapeCsvCell("@cmd")).toBe("'@cmd");
  });

  it("validates match sums, voided pairs, scoring, and 30-candidate group cap", () => {
    expect(validateMatchSums(10000, 10000)).toEqual({ ok: true });
    const bad = validateMatchSums(10000, 9500);
    expect(bad.ok).toBe(false);

    const voided = detectVoidedPairLineIds([
      { id: "l1", entryId: "e1", reversesEntryId: null, reversedByEntryId: "e2", isMatched: false },
      { id: "l2", entryId: "e2", reversesEntryId: "e1", reversedByEntryId: null, isMatched: false },
      { id: "l3", entryId: "e3", reversesEntryId: null, reversedByEntryId: null, isMatched: false },
    ]);
    expect(voided.has("l1")).toBe(true);
    expect(voided.has("l2")).toBe(true);
    expect(voided.has("l3")).toBe(false);

    const s1 = scoreSingleCandidate(
      { lineDate: "2026-08-10", description: "NEFT Alpha Traders", reference: "INV-1", amountPaise: 50000 },
      {
        id: "c1",
        entryId: "e1",
        entryNumber: "1",
        entryDate: "2026-08-10",
        voucherType: "receipt",
        sourceType: "payment",
        sourceId: null,
        narration: "Receipt for INV-1 from Alpha Traders",
        contactName: "Alpha Traders",
        signedPaise: 50000,
      }
    );
    expect(s1.dateDiff).toBe(0);
    expect(s1.textHits).toBeGreaterThan(0);

    // 31st candidate beyond cap=30 is ignored
    const cands = Array.from({ length: 31 }, (_, i) => ({
      id: `c-${i}`,
      entryId: `e-${i}`,
      entryNumber: String(i + 1),
      entryDate: "2026-08-10",
      voucherType: "receipt",
      sourceType: "payment",
      sourceId: null,
      narration: `Receipt ${i}`,
      contactName: null,
      signedPaise: i === 30 ? 99999 : 1000,
    }));
    const groups = findGroupSuggestions(1000 + 99999, cands, 3, 30);
    expect(groups).toEqual([]);
    const found = findGroupSuggestions(2000, cands, 3, 30);
    expect(found.length).toBeGreaterThan(0);
  });
});
