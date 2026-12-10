import {
  GROUP_SUGGESTION_CANDIDATE_CAP,
  MAX_GROUP_SIZE,
} from "@/lib/accounting/bank-config";
import { fromPaise } from "@/lib/accounting/money";

export interface VoidedPairCandidate {
  id: string;
  entryId: string;
  reversesEntryId: string | null;
  reversedByEntryId: string | null;
  isMatched: boolean;
}

/**
 * Pure helper: identifies unmatched ledger lines whose entry and its reversal
 * are both unmatched on this account (netting to zero).
 */
export function detectVoidedPairLineIds(lines: VoidedPairCandidate[]): Set<string> {
  const byEntry = new Map<string, VoidedPairCandidate[]>();
  for (const l of lines) {
    const arr = byEntry.get(l.entryId) || [];
    arr.push(l);
    byEntry.set(l.entryId, arr);
  }

  const voided = new Set<string>();
  for (const l of lines) {
    if (l.isMatched) continue;
    const partnerEntryId = l.reversedByEntryId || l.reversesEntryId;
    if (!partnerEntryId) continue;
    const partnerLines = byEntry.get(partnerEntryId);
    if (!partnerLines || partnerLines.length === 0) continue;
    if (partnerLines.every((p) => !p.isMatched)) {
      voided.add(l.id);
    }
  }
  return voided;
}

export function validateMatchSums(
  stmtTotalPaise: number,
  ledgerTotalPaise: number
): { ok: true } | { ok: false; error: string } {
  if (stmtTotalPaise === ledgerTotalPaise) return { ok: true };
  const diff = stmtTotalPaise - ledgerTotalPaise;
  return {
    ok: false,
    error: `Statement sum (₹${fromPaise(stmtTotalPaise)}) does not equal ledger sum (₹${fromPaise(ledgerTotalPaise)}); difference is ₹${fromPaise(diff)}`,
  };
}

export function daysBetweenYmd(a: string, b: string): number {
  const [ay, am, ad] = a.slice(0, 10).split("-").map(Number);
  const [by, bm, bd] = b.slice(0, 10).split("-").map(Number);
  return Math.abs(
    Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 86400000)
  );
}

function tokenOverlapScore(textA: string, textB: string): number {
  const tokenize = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .split(" ")
        .filter((t) => t.length >= 2)
    );
  const a = tokenize(textA);
  const b = tokenize(textB);
  let hits = 0;
  for (const t of a) {
    if (b.has(t)) hits += 1;
  }
  return hits;
}

export interface SuggestionLedgerCandidate {
  id: string;
  entryId: string;
  entryNumber: string;
  entryDate: string;
  voucherType: string;
  sourceType: string;
  sourceId: string | null;
  narration: string;
  contactName: string | null;
  signedPaise: number;
}

export function scoreSingleCandidate(
  stmt: {
    lineDate: string;
    description: string;
    reference: string | null;
    amountPaise: number;
  },
  led: SuggestionLedgerCandidate
): { score: number; dateDiff: number; textHits: number } {
  const dateDiff = daysBetweenYmd(stmt.lineDate, led.entryDate);
  const stmtText = `${stmt.description} ${stmt.reference || ""}`;
  const ledText = `${led.narration} ${led.contactName || ""}`;
  const textHits = tokenOverlapScore(stmtText, ledText);

  let sourceBonus = 0;
  if (stmt.amountPaise > 0 && led.voucherType === "receipt") sourceBonus = 5;
  if (
    stmt.amountPaise < 0 &&
    (led.voucherType === "payment" || led.sourceType === "expense")
  ) {
    sourceBonus = 5;
  }

  const score = Math.max(0, 100 - dateDiff * 8) + textHits * 15 + sourceBonus;
  return { score, dateDiff, textHits };
}

export function findGroupSuggestions(
  stmtAmountPaise: number,
  candidates: SuggestionLedgerCandidate[],
  maxGroupSize: number = MAX_GROUP_SIZE,
  cap: number = GROUP_SUGGESTION_CANDIDATE_CAP
): SuggestionLedgerCandidate[][] {
  const pool = candidates.slice(0, cap);
  const results: SuggestionLedgerCandidate[][] = [];
  const targetSign = Math.sign(stmtAmountPaise);
  const filtered = pool.filter((c) => Math.sign(c.signedPaise) === targetSign);

  function backtrack(
    start: number,
    chosen: SuggestionLedgerCandidate[],
    sum: number
  ) {
    if (results.length >= 3) return;
    if (chosen.length >= 2 && sum === stmtAmountPaise) {
      results.push([...chosen]);
      return;
    }
    if (chosen.length >= maxGroupSize) return;
    for (let i = start; i < filtered.length; i += 1) {
      chosen.push(filtered[i]);
      backtrack(i + 1, chosen, sum + filtered[i].signedPaise);
      chosen.pop();
    }
  }

  backtrack(0, [], 0);
  return results;
}
