"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  PlusCircle,
  Sparkles,
  Trash2,
  Unlink,
  Upload,
  XCircle,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { formatINR, formatIsoDate } from "@/components/accounting/format";
import { fromPaise, fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import type { BankCsvMapping, BankDateFormat } from "@/lib/accounting/bank-parse";
import { getLocalTodayIso } from "@/lib/accounting/estimates";

interface StatementLine {
  id: string;
  lineDate: string;
  description: string;
  reference: string | null;
  amountPaise: number;
  amount: string;
  matchId: string | null;
  matchKind: string | null;
  isReconciled: boolean;
}

interface LedgerLine {
  id: string;
  entryNumber: string;
  entryDate: string;
  voucherType: string;
  sourceType: string;
  sourceId: string | null;
  narration: string;
  contactName: string | null;
  signedPaise: number;
  amount: string;
  isVoidedPair: boolean;
  matchId: string | null;
  isReconciled: boolean;
}

interface SuggestionItem {
  confidence: "high" | "medium" | "low";
  ledgerLines: Array<{
    id: string;
    entryNumber: string;
    entryDate: string;
    narration: string;
    contactName: string | null;
    amount: string;
  }>;
}

interface ReconcilePreviewData {
  canComplete: boolean;
  blockingReasons: string[];
  unmatchedCount: number;
  integrityDifference: string;
  booksCheckDifference: string;
  openingStatementBalance: string;
  periodLinesTotal: string;
}

interface ReconciliationRow {
  id: string;
  period_start: string | null;
  statement_end_date: string;
  closing_statement_balance: string;
  status: "completed" | "undone";
}

interface ImportRow {
  id: string;
  file_name: string;
  row_count: number;
  imported_count: number;
  duplicate_count: number;
  skipped_count: number;
  created_at: string;
}

export function BankingWorkspace({
  accountId,
  initialTab = "statement",
}: {
  accountId: string;
  initialTab?: string;
}) {
  const router = useRouter();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canWrite = role === "owner" || role === "accountant";
  const isOwner = role === "owner";
  const toast = useToast();

  const [tab, setTab] = useState<"statement" | "books" | "import" | "reconcile">(
    initialTab === "import"
      ? "import"
      : initialTab === "books"
        ? "books"
        : initialTab === "reconcile"
          ? "reconcile"
          : "statement"
  );
  const [accountName, setAccountName] = useState("Bank Account");
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  // Statement lines state
  const [stmtStatus, setStmtStatus] = useState("unmatched");
  const [stmtQ, setStmtQ] = useState("");
  const [stmtLines, setStmtLines] = useState<StatementLine[]>([]);
  const [suggestions, setSuggestions] = useState<Record<string, SuggestionItem[]>>({});
  const [selectedStmtIds, setSelectedStmtIds] = useState<string[]>([]);

  // Ledger lines state
  const [ledStatus, setLedStatus] = useState("unmatched");
  const [includeVoided, setIncludeVoided] = useState(false);
  const [ledQ, setLedQ] = useState("");
  const [ledLines, setLedLines] = useState<LedgerLine[]>([]);
  const [selectedLedIds, setSelectedLedIds] = useState<string[]>([]);

  // Import state
  const [csvText, setCsvText] = useState("");
  const [fileName, setFileName] = useState("statement.csv");
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<BankCsvMapping | null>(null);
  const [previewRows, setPreviewRows] = useState<
    Array<{
      rowNumber: number;
      lineDate: string;
      description: string;
      reference: string | null;
      amount: string;
    }>
  >([]);
  const [importErrors, setImportErrors] = useState<Array<{ rowNumber: number; reason: string }>>([]);
  const [importWarnings, setImportWarnings] = useState<Array<{ rowNumber: number; message: string }>>([]);
  const [importsHistory, setImportsHistory] = useState<ImportRow[]>([]);

  // Reconcile state
  const [reconEndDate, setReconEndDate] = useState(() => getLocalTodayIso());
  const [reconClosingBalance, setReconClosingBalance] = useState("0.00");
  const [reconPreview, setReconPreview] = useState<ReconcilePreviewData | null>(null);
  const [reconsHistory, setReconsHistory] = useState<ReconciliationRow[]>([]);

  // Create entry modal
  const [createLine, setCreateLine] = useState<StatementLine | null>(null);
  const [createKind, setCreateKind] = useState<
    "expense" | "payment_received" | "payment_paid" | "transfer" | "journal"
  >("expense");
  const [createCounterId, setCreateCounterId] = useState("");
  const [createContactId, setCreateContactId] = useState("");
  const [createAmountBeforeGst, setCreateAmountBeforeGst] = useState("0");
  const [createGstAmount, setCreateGstAmount] = useState("0");
  const [createInterState, setCreateInterState] = useState(false);
  const [createNarration, setCreateNarration] = useState("");
  const [allAccounts, setAllAccounts] = useState<Array<{ id: string; code: string; name: string; type: string; subtype: string | null }>>([]);
  const [contacts, setContacts] = useState<Array<{ id: string; name: string; type: string }>>([]);

  useEffect(() => {
    let active = true;
    async function run() {
      try {
        const [setRes, stRes, ldRes, impRes, recRes, accRes, conRes] = await Promise.all([
          fetch(`/api/accounting/bank/accounts/${accountId}/settings`),
          fetch(
            `/api/accounting/bank/accounts/${accountId}/statement-lines?status=${stmtStatus}&q=${encodeURIComponent(
              stmtQ
            )}`
          ),
          fetch(
            `/api/accounting/bank/accounts/${accountId}/ledger-lines?status=${ledStatus}&includeVoided=${includeVoided}&q=${encodeURIComponent(
              ledQ
            )}`
          ),
          fetch(`/api/accounting/bank/accounts/${accountId}/imports`),
          fetch(`/api/accounting/bank/accounts/${accountId}/reconciliations`),
          fetch("/api/accounting/accounts?active=true"),
          fetch("/api/accounting/contacts?limit=500"),
        ]);
        if (!active) return;
        if (setRes.status === 401) {
          router.push("/login");
          return;
        }
        const setJson = (await setRes.json()) as {
          account?: { name: string };
        };
        const stJson = (await stRes.json()) as { lines?: StatementLine[] };
        const ldJson = (await ldRes.json()) as { lines?: LedgerLine[] };
        const impJson = (await impRes.json()) as { imports?: ImportRow[] };
        const recJson = (await recRes.json()) as { reconciliations?: ReconciliationRow[] };
        const accJson = (await accRes.json()) as {
          accounts?: Array<{ id: string; code: string; name: string; type: string; subtype: string | null }>;
        };
        const conJson = (await conRes.json()) as {
          contacts?: Array<{ id: string; name: string; type: string }>;
        };

        if (setJson.account) setAccountName(setJson.account.name);
        const sLines = stJson.lines || [];
        setStmtLines(sLines);
        setLedLines(ldJson.lines || []);
        setImportsHistory(impJson.imports || []);
        setReconsHistory(recJson.reconciliations || []);
        setAllAccounts(accJson.accounts || []);
        setContacts(conJson.contacts || []);

        const unmatchedIds = sLines.filter((l) => !l.matchId).map((l) => l.id).slice(0, 100);
        if (unmatchedIds.length > 0) {
          const sugRes = await fetch(
            `/api/accounting/bank/accounts/${accountId}/suggestions`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ statementLineIds: unmatchedIds }),
            }
          );
          const sugJson = (await sugRes.json()) as {
            suggestions?: Record<string, SuggestionItem[]>;
          };
          if (active && sugJson.suggestions) {
            setSuggestions(sugJson.suggestions);
          }
        } else {
          setSuggestions({});
        }
      } catch {
        if (active) toast.show({ title: "Failed to load banking data", variant: "error" });
      } finally {
        if (active) setLoading(false);
      }
    }
    void run();
    return () => {
      active = false;
    };
  }, [accountId, stmtStatus, stmtQ, ledStatus, includeVoided, ledQ, reloadTick, router, toast]);

  const stmtSelectedSumPaise = stmtLines
    .filter((l) => selectedStmtIds.includes(l.id))
    .reduce((s, l) => s + l.amountPaise, 0);
  const ledSelectedSumPaise = ledLines
    .filter((l) => selectedLedIds.includes(l.id))
    .reduce((s, l) => s + l.signedPaise, 0);
  const manualDiffPaise = stmtSelectedSumPaise - ledSelectedSumPaise;

  const handleManualMatch = async () => {
    if (selectedStmtIds.length === 0 || selectedLedIds.length === 0) return;
    const res = await fetch(`/api/accounting/bank/accounts/${accountId}/matches`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        statementLineIds: selectedStmtIds,
        ledgerLineIds: selectedLedIds,
      }),
    });
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) {
      toast.show({ title: data.error || "Match failed", variant: "error" });
      return;
    }
    toast.show({ title: "Transactions matched", variant: "success" });
    setSelectedStmtIds([]);
    setSelectedLedIds([]);
    setReloadTick((t) => t + 1);
  };

  const handleAcceptSuggestion = async (stmtId: string, ledgerLineIds: string[]) => {
    const res = await fetch(
      `/api/accounting/bank/accounts/${accountId}/matches/accept-suggestions`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matches: [{ statementLineIds: [stmtId], ledgerLineIds }],
        }),
      }
    );
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) {
      toast.show({ title: data.error || "Failed to accept match", variant: "error" });
      return;
    }
    toast.show({ title: "Suggestion matched", variant: "success" });
    setReloadTick((t) => t + 1);
  };

  const handleAcceptAllHigh = async () => {
    const highMatches: Array<{ statementLineIds: string[]; ledgerLineIds: string[] }> = [];
    let totalPaise = 0;
    for (const line of stmtLines) {
      if (line.matchId) continue;
      const best = suggestions[line.id]?.[0];
      if (best && best.confidence === "high") {
        highMatches.push({
          statementLineIds: [line.id],
          ledgerLineIds: best.ledgerLines.map((l) => l.id),
        });
        totalPaise += line.amountPaise;
      }
    }
    if (highMatches.length === 0) {
      toast.show({ title: "No high-confidence suggestions on this page", variant: "info" });
      return;
    }
    if (
      !window.confirm(
        `Accept ${highMatches.length} high-confidence suggestions (net ₹${fromPaise(totalPaise)})?`
      )
    ) {
      return;
    }
    const res = await fetch(
      `/api/accounting/bank/accounts/${accountId}/matches/accept-suggestions`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matches: highMatches }),
      }
    );
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) {
      toast.show({ title: data.error || "Bulk accept failed", variant: "error" });
      return;
    }
    toast.show({ title: `Accepted ${highMatches.length} matches`, variant: "success" });
    setReloadTick((t) => t + 1);
  };

  const handleUnmatch = async (matchId: string) => {
    const res = await fetch(
      `/api/accounting/bank/accounts/${accountId}/matches/${matchId}`,
      { method: "DELETE" }
    );
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) {
      toast.show({ title: data.error || "Failed to unmatch", variant: "error" });
      return;
    }
    toast.show({ title: "Match removed", variant: "success" });
    setReloadTick((t) => t + 1);
  };

  const handlePreviewCsv = async (text: string, customMapping?: BankCsvMapping) => {
    const res = await fetch(
      `/api/accounting/bank/accounts/${accountId}/imports/preview`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText: text, mapping: customMapping }),
      }
    );
    const data = (await res.json()) as {
      success?: boolean;
      headers?: string[];
      suggestedMapping?: BankCsvMapping;
      previewRows?: typeof previewRows;
      errors?: typeof importErrors;
      warnings?: typeof importWarnings;
      error?: string;
    };
    if (!res.ok || !data.success) {
      toast.show({ title: data.error || "Failed to parse CSV", variant: "error" });
      return;
    }
    setHeaders(data.headers || []);
    setMapping(data.suggestedMapping || null);
    setPreviewRows(data.previewRows || []);
    setImportErrors(data.errors || []);
    setImportWarnings(data.warnings || []);
  };

  const handleConfirmImport = async () => {
    if (!csvText || !mapping) return;
    const res = await fetch(`/api/accounting/bank/accounts/${accountId}/imports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileName, csvText, mapping }),
    });
    const data = (await res.json()) as {
      success?: boolean;
      importedCount?: number;
      duplicateCount?: number;
      skippedCount?: number;
      error?: string;
    };
    if (!res.ok || !data.success) {
      toast.show({ title: data.error || "Import failed", variant: "error" });
      return;
    }
    toast.show({
      title: `Imported ${data.importedCount} lines (${data.duplicateCount} duplicates, ${data.skippedCount} skipped)`,
      variant: "success",
    });
    setCsvText("");
    setPreviewRows([]);
    setTab("statement");
    setReloadTick((t) => t + 1);
  };

  const handleCheckReconcile = async () => {
    const res = await fetch(
      `/api/accounting/bank/accounts/${accountId}/reconcile/preview?endDate=${encodeURIComponent(
        reconEndDate
      )}&closingBalance=${encodeURIComponent(reconClosingBalance)}`
    );
    const data = (await res.json()) as {
      success?: boolean;
      preview?: ReconcilePreviewData;
      error?: string;
    };
    if (!res.ok || !data.success || !data.preview) {
      toast.show({ title: data.error || "Preview failed", variant: "error" });
      return;
    }
    setReconPreview(data.preview);
  };

  const handleCompleteReconcile = async () => {
    const res = await fetch(
      `/api/accounting/bank/accounts/${accountId}/reconciliations`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          end_date: reconEndDate,
          closing_balance: reconClosingBalance,
        }),
      }
    );
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) {
      toast.show({ title: data.error || "Reconciliation failed", variant: "error" });
      return;
    }
    toast.show({ title: "Reconciliation completed", variant: "success" });
    setReconPreview(null);
    setReloadTick((t) => t + 1);
  };

  const handleCreateEntrySubmit = async () => {
    if (!createLine) return;
    const payload =
      createKind === "expense"
        ? {
            kind: "expense",
            date: createLine.lineDate,
            expense_account_id: createCounterId,
            vendor_id: createContactId || null,
            amount: createAmountBeforeGst,
            gst_amount: createGstAmount,
            is_inter_state: createInterState,
            notes: createNarration || createLine.description,
          }
        : createKind === "payment_received" || createKind === "payment_paid"
          ? {
              kind: createKind,
              date: createLine.lineDate,
              contact_id: createContactId,
              notes: createNarration || createLine.description,
            }
          : createKind === "transfer"
            ? {
                kind: "transfer",
                date: createLine.lineDate,
                counter_account_id: createCounterId,
                notes: createNarration || createLine.description,
              }
            : {
                kind: "journal",
                date: createLine.lineDate,
                counter_account_id: createCounterId,
                contact_id: createContactId || null,
                narration: createNarration || createLine.description,
              };

    const res = await fetch(
      `/api/accounting/bank/accounts/${accountId}/statement-lines/${createLine.id}/create-entry`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) {
      toast.show({ title: data.error || "Failed to create entry", variant: "error" });
      return;
    }
    toast.show({ title: "Entry created and matched", variant: "success" });
    setCreateLine(null);
    setReloadTick((t) => t + 1);
  };

  return (
    <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Link
            href="/accounting/banking"
            className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-lg font-semibold text-[var(--text-main)]">
              {accountName}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Match bank statement lines with your accounting ledger
            </p>
          </div>
        </div>
        <Link
          href={`/accounting/banking/${accountId}/brs`}
          className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] inline-flex items-center gap-1.5"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>View BRS</span>
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--border-subtle)] pb-2">
        {(
          [
            { id: "statement", label: "Bank statement lines" },
            { id: "books", label: "Books (unmatched)" },
            { id: "import", label: "Import CSV" },
            { id: "reconcile", label: "Reconcile" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-[2px] cursor-pointer ${
              tab === t.id
                ? "bg-[#6B5B7B] text-white"
                : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Manual match sticky bar */}
      {canWrite && (selectedStmtIds.length > 0 || selectedLedIds.length > 0) && (
        <div className="p-3 rounded-[2px] border border-[#6B5B7B] bg-[#6B5B7B]/10 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <div className="flex flex-wrap items-center gap-4">
            <span>Statement ({selectedStmtIds.length}): ₹{fromPaise(stmtSelectedSumPaise)}</span>
            <span>Books ({selectedLedIds.length}): ₹{fromPaise(ledSelectedSumPaise)}</span>
            <span className={manualDiffPaise === 0 ? "text-emerald-600 font-semibold" : "text-rose-600 font-semibold"}>
              Diff: ₹{fromPaise(manualDiffPaise)}
            </span>
          </div>
          <button
            type="button"
            disabled={
              selectedStmtIds.length === 0 ||
              selectedLedIds.length === 0 ||
              manualDiffPaise !== 0
            }
            onClick={handleManualMatch}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Match Selected</span>
          </button>
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-xs text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[2px] bg-[var(--bg-surface)]">
          Loading...
        </div>
      ) : tab === "statement" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-36">
                <AccountingSelect
                  ariaLabel="Statement filter"
                  value={stmtStatus}
                  options={[
                    { value: "unmatched", label: "Unmatched" },
                    { value: "matched", label: "Matched" },
                    { value: "all", label: "All" },
                  ]}
                  onChange={setStmtStatus}
                />
              </div>
              <input
                type="text"
                value={stmtQ}
                onChange={(e) => setStmtQ(e.target.value)}
                placeholder="Search description or ref..."
                className="px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={handleAcceptAllHigh}
                className="px-3 py-1.5 text-xs font-medium rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Accept all high-confidence on this page</span>
              </button>
            )}
          </div>

          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-3 py-2 w-8"></th>
                  <th className="text-left px-3 py-2">Date</th>
                  <th className="text-left px-3 py-2">Description</th>
                  <th className="text-right px-3 py-2">Amount</th>
                  <th className="text-left px-3 py-2">Suggestion / Status</th>
                  <th className="text-right px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {stmtLines.map((line) => {
                  const best = suggestions[line.id]?.[0];
                  return (
                    <tr key={line.id}>
                      <td className="px-3 py-2">
                        {!line.matchId && canWrite && (
                          <input
                            type="checkbox"
                            checked={selectedStmtIds.includes(line.id)}
                            onChange={(e) =>
                              setSelectedStmtIds((prev) =>
                                e.target.checked
                                  ? [...prev, line.id]
                                  : prev.filter((x) => x !== line.id)
                              )
                            }
                          />
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono">{formatIsoDate(line.lineDate)}</td>
                      <td className="px-3 py-2">
                        <div className="text-[var(--text-main)]">{line.description}</div>
                        {line.reference && (
                          <div className="text-[11px] font-mono text-[var(--text-muted)]">
                            Ref: {line.reference}
                          </div>
                        )}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-mono font-medium ${
                          line.amountPaise >= 0 ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {formatINR(fromPaiseNumber(line.amountPaise))}
                      </td>
                      <td className="px-3 py-2">
                        {line.isReconciled ? (
                          <span className="px-2 py-0.5 text-[11px] rounded-[2px] bg-emerald-500/15 text-emerald-700 border border-emerald-500/30">
                            Reconciled
                          </span>
                        ) : line.matchId ? (
                          <span className="px-2 py-0.5 text-[11px] rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B] border border-[#6B5B7B]/30">
                            Matched ({line.matchKind})
                          </span>
                        ) : best ? (
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 text-[10px] uppercase rounded-[2px] bg-[#F2C14E]/25 text-[#8A6510]">
                              {best.confidence}
                            </span>
                            <span className="truncate max-w-[200px] text-[var(--text-muted)]">
                              {best.ledgerLines.map((l) => `#${l.entryNumber} ${l.narration}`).join(" + ")}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[var(--text-faint)]">No suggestion</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {canWrite && !line.matchId && (
                          <div className="inline-flex items-center gap-1">
                            {best && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleAcceptSuggestion(
                                    line.id,
                                    best.ledgerLines.map((l) => l.id)
                                  )
                                }
                                className="px-2 py-1 text-[11px] font-medium rounded-[2px] bg-[#F2C14E] text-[#28282E] cursor-pointer"
                              >
                                Accept
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setCreateLine(line);
                                setCreateKind(line.amountPaise < 0 ? "expense" : "payment_received");
                                setCreateAmountBeforeGst(fromPaise(Math.abs(line.amountPaise)));
                                setCreateGstAmount("0");
                                setCreateNarration(line.description);
                              }}
                              className="px-2 py-1 text-[11px] rounded-[2px] border border-[var(--border-subtle)] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <PlusCircle className="w-3 h-3" />
                              <span>Create</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(
                                  `/api/accounting/bank/accounts/${accountId}/statement-lines/${line.id}`,
                                  { method: "DELETE" }
                                );
                                setReloadTick((t) => t + 1);
                              }}
                              className="p-1 text-rose-600 cursor-pointer"
                              aria-label="Delete statement line"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                        {canWrite && line.matchId && !line.isReconciled && (
                          <button
                            type="button"
                            onClick={() => handleUnmatch(line.matchId!)}
                            className="px-2 py-1 text-[11px] rounded-[2px] border border-[var(--border-subtle)] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Unlink className="w-3 h-3" />
                            <span>Unmatch</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === "books" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-36">
              <AccountingSelect
                ariaLabel="Books filter"
                value={ledStatus}
                options={[
                  { value: "unmatched", label: "Unmatched" },
                  { value: "matched", label: "Matched" },
                  { value: "all", label: "All" },
                ]}
                onChange={setLedStatus}
              />
            </div>
            <input
              type="text"
              value={ledQ}
              onChange={(e) => setLedQ(e.target.value)}
              placeholder="Search narration, entry #, contact..."
              className="px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            />
            <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={includeVoided}
                onChange={(e) => setIncludeVoided(e.target.checked)}
              />
              <span>Show voided pairs</span>
            </label>
          </div>
          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-3 py-2 w-8"></th>
                  <th className="text-left px-3 py-2">Date</th>
                  <th className="text-left px-3 py-2">Entry</th>
                  <th className="text-left px-3 py-2">Narration</th>
                  <th className="text-right px-3 py-2">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {ledLines.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2">
                      {!l.matchId && canWrite && (
                        <input
                          type="checkbox"
                          checked={selectedLedIds.includes(l.id)}
                          onChange={(e) =>
                            setSelectedLedIds((prev) =>
                              e.target.checked
                                ? [...prev, l.id]
                                : prev.filter((x) => x !== l.id)
                            )
                          }
                        />
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono">{formatIsoDate(l.entryDate)}</td>
                    <td className="px-3 py-2 font-mono">#{l.entryNumber}</td>
                    <td className="px-3 py-2">{l.narration}</td>
                    <td
                      className={`px-3 py-2 text-right font-mono font-medium ${
                        l.signedPaise >= 0 ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {formatINR(fromPaiseNumber(l.signedPaise))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === "import" ? (
        <div className="space-y-4">
          <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3 text-xs">
            <div className="font-semibold text-[var(--text-main)]">
              Import Bank Statement (.csv only)
            </div>
            <p className="text-[var(--text-muted)]">
              Only .csv text files are supported. Excel (.xlsx) and PDF files are not supported.
            </p>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setFileName(file.name);
                const text = await file.text();
                setCsvText(text);
                await handlePreviewCsv(text);
              }}
              className="block text-xs"
            />
            {mapping && headers.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <div className="space-y-1">
                  <label className="font-medium">Date Format</label>
                  <AccountingSelect
                    ariaLabel="Date format"
                    value={mapping.dateFormat}
                    options={[
                      { value: "DD/MM/YYYY", label: "DD/MM/YYYY" },
                      { value: "DD-MM-YYYY", label: "DD-MM-YYYY" },
                      { value: "DD-Mon-YYYY", label: "DD-Mon-YYYY" },
                      { value: "YYYY-MM-DD", label: "YYYY-MM-DD" },
                      { value: "DD/MM/YY", label: "DD/MM/YY" },
                    ]}
                    onChange={(v) => {
                      const next = { ...mapping, dateFormat: v as BankDateFormat };
                      setMapping(next);
                      void handlePreviewCsv(csvText, next);
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium">Date Column</label>
                  <AccountingSelect
                    ariaLabel="Date column"
                    value={mapping.dateColumn}
                    options={headers.map((h) => ({ value: h, label: h }))}
                    onChange={(v) => {
                      const next = { ...mapping, dateColumn: v };
                      setMapping(next);
                      void handlePreviewCsv(csvText, next);
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium">Description Column</label>
                  <AccountingSelect
                    ariaLabel="Description column"
                    value={mapping.descriptionColumn}
                    options={headers.map((h) => ({ value: h, label: h }))}
                    onChange={(v) => {
                      const next = { ...mapping, descriptionColumn: v };
                      setMapping(next);
                      void handlePreviewCsv(csvText, next);
                    }}
                  />
                </div>
              </div>
            )}
            {importErrors.length > 0 && (
              <div className="p-3 rounded-[2px] border border-rose-500/30 bg-rose-500/10 text-rose-600 space-y-1">
                {importErrors.map((err, i) => (
                  <div key={i}>
                    Row {err.rowNumber}: {err.reason}
                  </div>
                ))}
              </div>
            )}
            {importWarnings.length > 0 && (
              <div className="p-3 rounded-[2px] border border-amber-500/30 bg-amber-500/10 text-amber-700 space-y-1">
                {importWarnings.map((w, i) => (
                  <div key={i}>{w.message}</div>
                ))}
              </div>
            )}
            {previewRows.length > 0 && (
              <div className="space-y-2">
                <div className="border border-[var(--border-subtle)] rounded-[2px] overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)]">
                      <tr>
                        <th className="text-left px-2 py-1.5">Row</th>
                        <th className="text-left px-2 py-1.5">Date</th>
                        <th className="text-left px-2 py-1.5">Description</th>
                        <th className="text-right px-2 py-1.5">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {previewRows.map((r) => (
                        <tr key={r.rowNumber}>
                          <td className="px-2 py-1.5 font-mono">{r.rowNumber}</td>
                          <td className="px-2 py-1.5 font-mono">{r.lineDate}</td>
                          <td className="px-2 py-1.5">{r.description}</td>
                          <td className="px-2 py-1.5 text-right font-mono">{r.amount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {canWrite && importErrors.length === 0 && (
                  <button
                    type="button"
                    onClick={handleConfirmImport}
                    className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Confirm Import</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Import History */}
          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
            <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold">
              Import History
            </div>
            <table className="w-full text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <tr>
                  <th className="text-left px-3 py-2">File</th>
                  <th className="text-right px-3 py-2">Imported</th>
                  <th className="text-right px-3 py-2">Duplicates</th>
                  <th className="text-right px-3 py-2">Skipped</th>
                  <th className="text-right px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {importsHistory.map((imp) => (
                  <tr key={imp.id}>
                    <td className="px-3 py-2">{imp.file_name}</td>
                    <td className="px-3 py-2 text-right font-mono">{imp.imported_count}</td>
                    <td className="px-3 py-2 text-right font-mono">{imp.duplicate_count}</td>
                    <td className="px-3 py-2 text-right font-mono">{imp.skipped_count}</td>
                    <td className="px-3 py-2 text-right">
                      {isOwner && (
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await fetch(
                              `/api/accounting/bank/accounts/${accountId}/imports/${imp.id}`,
                              { method: "DELETE" }
                            );
                            const d = (await r.json()) as { error?: string };
                            if (!r.ok) {
                              toast.show({ title: d.error || "Cannot undo import", variant: "error" });
                              return;
                            }
                            toast.show({ title: "Import undone", variant: "success" });
                            setReloadTick((t) => t + 1);
                          }}
                          className="text-rose-600 hover:underline cursor-pointer"
                        >
                          Undo import
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div className="space-y-1">
                <label className="font-medium">Statement End Date</label>
                <input
                  type="date"
                  value={reconEndDate}
                  onChange={(e) => setReconEndDate(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium">Closing Statement Balance (₹)</label>
                <input
                  type="text"
                  value={reconClosingBalance}
                  onChange={(e) => setReconClosingBalance(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCheckReconcile}
                  className="px-3.5 py-2 text-xs font-medium rounded-[2px] bg-[#6B5B7B] text-white cursor-pointer"
                >
                  Check
                </button>
                {canWrite && (
                  <button
                    type="button"
                    disabled={!reconPreview?.canComplete}
                    onClick={handleCompleteReconcile}
                    className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] disabled:opacity-40 cursor-pointer"
                  >
                    Complete
                  </button>
                )}
              </div>
            </div>

            {reconPreview && (
              <div className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
                {reconPreview.canComplete ? (
                  <div className="flex items-center gap-2 text-emerald-600 font-medium">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>All checks passed. Ready to complete reconciliation.</span>
                  </div>
                ) : (
                  <div className="space-y-1 text-rose-600">
                    {reconPreview.blockingReasons.map((reason, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <XCircle className="w-4 h-4 shrink-0" />
                        <span>{reason}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
            <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold">
              Reconciliation History
            </div>
            <table className="w-full text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <tr>
                  <th className="text-left px-3 py-2">End Date</th>
                  <th className="text-right px-3 py-2">Closing Balance</th>
                  <th className="text-left px-3 py-2">Status</th>
                  <th className="text-right px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {reconsHistory.map((r, idx) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2 font-mono">{formatIsoDate(r.statement_end_date)}</td>
                    <td className="px-3 py-2 text-right font-mono">
                      {formatINR(fromPaiseNumber(toPaise(r.closing_statement_balance)))}
                    </td>
                    <td className="px-3 py-2 capitalize">{r.status}</td>
                    <td className="px-3 py-2 text-right space-x-3">
                      <Link
                        href={`/accounting/banking/${accountId}/brs?asOf=${r.statement_end_date}`}
                        className="text-[#6B5B7B] hover:underline inline-flex items-center gap-1"
                      >
                        <span>View report</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                      {isOwner && r.status === "completed" && idx === 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await fetch(
                              `/api/accounting/bank/accounts/${accountId}/reconciliations/${r.id}/undo`,
                              { method: "POST" }
                            );
                            if (res.ok) {
                              toast.show({ title: "Reconciliation undone", variant: "success" });
                              setReloadTick((t) => t + 1);
                            }
                          }}
                          className="text-rose-600 hover:underline cursor-pointer"
                        >
                          Undo
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Entry Modal */}
      {createLine && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold">
              Create Entry ({formatINR(fromPaiseNumber(Math.abs(createLine.amountPaise)))})
            </h2>
            <div className="space-y-2">
              <AccountingSelect
                ariaLabel="Entry kind"
                value={createKind}
                options={
                  createLine.amountPaise < 0
                    ? [
                        { value: "expense", label: "Expense" },
                        { value: "payment_paid", label: "Vendor Payment" },
                        { value: "transfer", label: "Transfer Out" },
                        { value: "journal", label: "Manual Journal" },
                      ]
                    : [
                        { value: "payment_received", label: "Customer Payment" },
                        { value: "transfer", label: "Transfer In" },
                        { value: "journal", label: "Manual Journal" },
                      ]
                }
                onChange={(v) => setCreateKind(v as typeof createKind)}
              />
              {(createKind === "expense" ||
                createKind === "transfer" ||
                createKind === "journal") && (
                <AccountingSelect
                  ariaLabel="Counter account"
                  value={createCounterId}
                  options={[
                    { value: "", label: "Select account..." },
                    ...allAccounts
                      .filter((a) =>
                        createKind === "expense"
                          ? a.type === "expense"
                          : createKind === "transfer"
                            ? a.type === "asset" &&
                              ["cash", "bank", "upi"].includes(a.subtype || "") &&
                              a.id !== accountId
                            : a.id !== accountId
                      )
                      .map((a) => ({ value: a.id, label: `${a.code} — ${a.name}` })),
                  ]}
                  onChange={setCreateCounterId}
                />
              )}
              {(createKind === "payment_received" ||
                createKind === "payment_paid" ||
                createKind === "expense" ||
                createKind === "journal") && (
                <AccountingSelect
                  ariaLabel="Contact"
                  value={createContactId}
                  options={[
                    { value: "", label: "Select contact..." },
                    ...contacts.map((c) => ({ value: c.id, label: c.name })),
                  ]}
                  onChange={setCreateContactId}
                />
              )}
              {createKind === "expense" && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={createAmountBeforeGst}
                    onChange={(e) => setCreateAmountBeforeGst(e.target.value)}
                    placeholder="Amount before GST"
                    className="px-2 py-1.5 font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  />
                  <input
                    type="text"
                    value={createGstAmount}
                    onChange={(e) => setCreateGstAmount(e.target.value)}
                    placeholder="GST amount"
                    className="px-2 py-1.5 font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  />
                  <label className="col-span-2 inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={createInterState}
                      onChange={(e) => setCreateInterState(e.target.checked)}
                    />
                    <span>Inter-state (IGST)</span>
                  </label>
                </div>
              )}
              <input
                type="text"
                value={createNarration}
                onChange={(e) => setCreateNarration(e.target.value)}
                placeholder="Narration / Notes"
                className="w-full px-2 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateLine(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateEntrySubmit}
                className="px-4 py-1.5 font-semibold rounded-[2px] bg-[#F2C14E] text-[#28282E] cursor-pointer"
              >
                Create & Match
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
