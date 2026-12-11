"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Printer,
  RefreshCw,
  Search,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { localTodayIso } from "@/components/accounting/format";
import { AGING_BUCKETS, type AgingBasis, type AgingSide } from "@/lib/accounting/aging-config";
import type { AgingResult } from "@/lib/accounting/aging";

interface AgingDocRow {
  id: string;
  docType: "invoice" | "bill";
  number: string;
  date: string;
  dueDate: string | null;
  total: string;
  paid: string;
  creditsApplied: string;
  amountDue: string;
  daysOverdue: number;
  bucketLabel: string;
  href: string;
}

function formatRupees(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return `₹${val}`;
  return `₹${num.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function csvCell(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? "" : String(v);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

export function AgingView({ side }: { side: AgingSide }) {
  const router = useRouter();
  const toast = useToast();

  const [asOf, setAsOf] = useState(localTodayIso());
  const [basis, setBasis] = useState<AgingBasis>("due");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [data, setData] = useState<AgingResult | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [showRecon, setShowRecon] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [docsByContact, setDocsByContact] = useState<
    Record<string, { loading: boolean; docs: AgingDocRow[] }>
  >({});

  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(true);
      setDebouncedQ(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams({
      asOf,
      basis,
      page: String(page),
      pageSize: "25",
    });
    if (debouncedQ) qs.set("q", debouncedQ);

    const endpoint =
      side === "receivable"
        ? "/api/accounting/reports/receivables-aging"
        : "/api/accounting/reports/payables-aging";

    fetch(`${endpoint}?${qs.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login?callbackUrl=/accounting/reports");
          return;
        }
        const json = await res.json();
        if (!res.ok || !json.success) {
          const msg = json.error || "Failed to load aging report";
          setErrorMsg(msg);
          toast.show({ title: msg, variant: "error" });
          return;
        }
        setErrorMsg(null);
        setData(json as AgingResult);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg("Unable to reach server");
        toast.show({ title: "Unable to reach server", variant: "error" });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [side, asOf, basis, debouncedQ, page, reloadTick, router, toast]);

  const toggleParty = useCallback(
    async (contactId: string) => {
      const nextOpen = !expanded[contactId];
      setExpanded((prev) => ({ ...prev, [contactId]: nextOpen }));
      if (nextOpen && !docsByContact[contactId]) {
        setDocsByContact((prev) => ({
          ...prev,
          [contactId]: { loading: true, docs: [] },
        }));
        try {
          const res = await fetch(
            `/api/accounting/reports/aging-documents?side=${side}&contactId=${encodeURIComponent(
              contactId
            )}&asOf=${asOf}&basis=${basis}`
          );
          const json = await res.json();
          if (res.ok && json.success) {
            setDocsByContact((prev) => ({
              ...prev,
              [contactId]: { loading: false, docs: json.documents || [] },
            }));
          } else {
            setDocsByContact((prev) => ({
              ...prev,
              [contactId]: { loading: false, docs: [] },
            }));
          }
        } catch {
          setDocsByContact((prev) => ({
            ...prev,
            [contactId]: { loading: false, docs: [] },
          }));
        }
      }
    },
    [expanded, docsByContact, side, asOf, basis]
  );

  const exportCsv = () => {
    if (!data) return;
    const lines = [
      [
        side === "receivable" ? "Customer" : "Vendor",
        "Not yet due",
        "1-30",
        "31-60",
        "61-90",
        "Over 90",
        "Opening balance",
        "Unused credits",
        "Advances",
        "Other adjustments",
        "Total",
      ]
        .map(csvCell)
        .join(","),
      ...data.rows.map((r) =>
        [
          r.contactName,
          r.notDue,
          r.b1_30,
          r.b31_60,
          r.b61_90,
          r.over90,
          r.openingBalance,
          r.unusedCredits,
          r.advances,
          r.otherAdjustments,
          r.total,
        ]
          .map(csvCell)
          .join(",")
      ),
      [
        "TOTAL",
        data.totals.notDue,
        data.totals.b1_30,
        data.totals.b31_60,
        data.totals.b61_90,
        data.totals.over90,
        data.totals.openingBalance,
        data.totals.unusedCredits,
        data.totals.advances,
        data.totals.otherAdjustments,
        data.totals.total,
      ]
        .map(csvCell)
        .join(","),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${side}-aging-${asOf}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={`Search ${side === "receivable" ? "customers" : "vendors"}...`}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
            />
          </div>
          <input
            type="date"
            value={asOf}
            onChange={(e) => {
              setLoading(true);
              setDocsByContact({});
              setExpanded({});
              setAsOf(e.target.value);
            }}
            className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
          />
          <div className="w-40">
            <AccountingSelect
              value={basis}
              onChange={(val) => {
                setLoading(true);
                setDocsByContact({});
                setExpanded({});
                setBasis(val as AgingBasis);
              }}
              options={[
                { value: "due", label: "By Due Date" },
                { value: "date", label: "By Document Date" },
              ]}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={exportCsv}
            className="px-3 py-2 text-xs font-semibold rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-56 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
      ) : errorMsg || !data ? (
        <div className="p-8 rounded-[2px] border border-rose-500/30 bg-rose-500/5 text-center space-y-3">
          <p className="text-xs text-rose-600">{errorMsg || "Unable to load aging report"}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setReloadTick((x) => x + 1);
            }}
            className="px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : (
        <>
          {/* Books Reconciliation Banner */}
          <div
            className={`p-3 rounded-[2px] border text-xs flex flex-wrap items-center justify-between gap-2 ${
              data.matchesBooks
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-rose-500/30 bg-rose-500/10 text-rose-600"
            }`}
          >
            <div className="flex items-center gap-2">
              {data.matchesBooks ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>
                {data.matchesBooks
                  ? `Matches the books as of ${data.asOf}`
                  : `Differs from the books by ${formatRupees(data.reconciliationDifference)}`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowRecon((p) => !p)}
              className="underline font-medium cursor-pointer"
            >
              {showRecon ? "Hide reconciliation" : "View reconciliation"}
            </button>
          </div>

          {showRecon && (
            <div className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
              <div>Party Total: {formatRupees(data.totals.total)}</div>
              <div>Unassigned: {formatRupees(data.unassigned)}</div>
              <div>Ledger Balance: {formatRupees(data.ledgerTotal)}</div>
              <div>Difference: {formatRupees(data.reconciliationDifference)}</div>
            </div>
          )}

          {/* Percentage Bar */}
          <div className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
            <div className="text-[11px] text-[var(--text-muted)]">
              Share of aged and not-yet-due amounts (excludes opening balance, credits, advances and adjustments)
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-muted)]">
              {AGING_BUCKETS.map((b) => (
                <span key={b.key}>
                  {b.label}: <strong className="text-[var(--text-main)]">{data.totals.percentages[b.key]}%</strong>
                </span>
              ))}
            </div>
            <div className="h-2 w-full rounded-[2px] bg-[var(--bg-elevated)] overflow-hidden flex">
              {(
                [
                  { key: "not_due", cls: "bg-emerald-500" },
                  { key: "1_30", cls: "bg-[#F2C14E]" },
                  { key: "31_60", cls: "bg-amber-500" },
                  { key: "61_90", cls: "bg-orange-500" },
                  { key: "over_90", cls: "bg-rose-600" },
                ] as const
              ).map((seg) => {
                const pct = Number(data.totals.percentages[seg.key]);
                if (!pct) return null;
                return (
                  <div
                    key={seg.key}
                    className={seg.cls}
                    style={{ width: `${pct}%` }}
                    title={`${seg.key}: ${pct}%`}
                  />
                );
              })}
            </div>
          </div>

          {/* Aging Table */}
          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--bg-elevated)]/60 text-[10px] font-mono uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                    <th className="py-2.5 px-3">Party</th>
                    <th className="py-2.5 px-3 text-right">Not yet due</th>
                    <th className="py-2.5 px-3 text-right">1-30</th>
                    <th className="py-2.5 px-3 text-right">31-60</th>
                    <th className="py-2.5 px-3 text-right">61-90</th>
                    <th className="py-2.5 px-3 text-right">Over 90</th>
                    <th className="py-2.5 px-3 text-right">Opening</th>
                    <th className="py-2.5 px-3 text-right">Credits</th>
                    <th className="py-2.5 px-3 text-right">Advances</th>
                    <th className="py-2.5 px-3 text-right">Other Adj.</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 px-3 text-right print:hidden">Statement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/50">
                  {data.rows.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-8 px-3 text-center text-[var(--text-muted)]">
                        No open balances as of {data.asOf}.
                      </td>
                    </tr>
                  ) : (
                    data.rows.map((r) => {
                      const isOpen = Boolean(expanded[r.contactId]);
                      const docState = docsByContact[r.contactId];
                      return (
                        <React.Fragment key={r.contactId}>
                          <tr className="hover:bg-[var(--bg-elevated)]/30">
                            <td className="py-2.5 px-3">
                              <button
                                type="button"
                                onClick={() => void toggleParty(r.contactId)}
                                className="inline-flex items-center gap-1.5 font-medium text-[var(--text-main)] hover:text-[#6B5B7B] cursor-pointer text-left"
                              >
                                {isOpen ? (
                                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span>{r.contactName}</span>
                              </button>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono">{formatRupees(r.notDue)}</td>
                            <td className={`py-2.5 px-3 text-right font-mono ${r.b1_30Paise > 0 ? "text-rose-600" : ""}`}>
                              {formatRupees(r.b1_30)}
                            </td>
                            <td className={`py-2.5 px-3 text-right font-mono ${r.b31_60Paise > 0 ? "text-rose-600" : ""}`}>
                              {formatRupees(r.b31_60)}
                            </td>
                            <td className={`py-2.5 px-3 text-right font-mono ${r.b61_90Paise > 0 ? "text-rose-600" : ""}`}>
                              {formatRupees(r.b61_90)}
                            </td>
                            <td className={`py-2.5 px-3 text-right font-mono font-semibold ${r.over90Paise > 0 ? "text-rose-600" : ""}`}>
                              {formatRupees(r.over90)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono">{formatRupees(r.openingBalance)}</td>
                            <td className="py-2.5 px-3 text-right font-mono">{formatRupees(r.unusedCredits)}</td>
                            <td className="py-2.5 px-3 text-right font-mono">{formatRupees(r.advances)}</td>
                            <td className="py-2.5 px-3 text-right font-mono">
                              {r.otherAdjustmentsPaise !== 0 ? (
                                <Link
                                  href={`/accounting/accounts/${data.accountId}/ledger?contactId=${r.contactId}`}
                                  className="text-[#6B5B7B] underline"
                                  title="Manual adjustments on party ledger"
                                >
                                  {formatRupees(r.otherAdjustments)}
                                </Link>
                              ) : (
                                formatRupees(r.otherAdjustments)
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-[var(--text-main)]">
                              {formatRupees(r.total)}
                            </td>
                            <td className="py-2.5 px-3 text-right print:hidden space-x-2 whitespace-nowrap">
                              {side === "receivable" && (
                                <Link
                                  href={`/accounting/reminders?contactId=${r.contactId}`}
                                  className="text-[11px] text-[#6B5B7B] hover:underline"
                                >
                                  Send reminder
                                </Link>
                              )}
                              <Link
                                href={`/accounting/statements/${side}/${r.contactId}`}
                                className="text-[11px] text-[#6B5B7B] hover:underline inline-flex items-center gap-1"
                              >
                                <span>Statement</span>
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                            </td>
                          </tr>
                          {isOpen && (
                            <tr className="bg-[var(--bg-elevated)]/20">
                              <td colSpan={12} className="px-8 py-2.5">
                                {docState?.loading ? (
                                  <span className="text-[11px] text-[var(--text-muted)]">Loading documents...</span>
                                ) : !docState || docState.docs.length === 0 ? (
                                  <span className="text-[11px] text-[var(--text-muted)]">
                                    No unpaid {side === "receivable" ? "invoices" : "bills"} as of {data.asOf}.
                                  </span>
                                ) : (
                                  <table className="w-full text-[11px] border-collapse">
                                    <thead>
                                      <tr className="text-[10px] font-mono uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]/60">
                                        <th className="py-1 text-left">Doc #</th>
                                        <th className="py-1 text-left">Date</th>
                                        <th className="py-1 text-left">Due Date</th>
                                        <th className="py-1 text-right">Days Overdue</th>
                                        <th className="py-1 text-right">Total</th>
                                        <th className="py-1 text-right">Paid</th>
                                        <th className="py-1 text-right">Credits</th>
                                        <th className="py-1 text-right">Amount Due</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--border-subtle)]/40 font-mono">
                                      {docState.docs.map((d) => (
                                        <tr key={d.id}>
                                          <td className="py-1">
                                            <Link href={d.href} className="text-[#6B5B7B] hover:underline">
                                              {d.number}
                                            </Link>
                                          </td>
                                          <td className="py-1">{d.date}</td>
                                          <td className="py-1">{d.dueDate || "—"}</td>
                                          <td className={`py-1 text-right ${d.daysOverdue > 0 ? "text-rose-600" : ""}`}>
                                            {d.daysOverdue > 0 ? `${d.daysOverdue}d (${d.bucketLabel})` : d.bucketLabel}
                                          </td>
                                          <td className="py-1 text-right">{formatRupees(d.total)}</td>
                                          <td className="py-1 text-right">{formatRupees(d.paid)}</td>
                                          <td className="py-1 text-right">{formatRupees(d.creditsApplied)}</td>
                                          <td className="py-1 text-right font-semibold">{formatRupees(d.amountDue)}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 font-mono font-bold text-xs">
                    <td className="py-2.5 px-3">Grand Total</td>
                    <td className="py-2.5 px-3 text-right">{formatRupees(data.totals.notDue)}</td>
                    <td className="py-2.5 px-3 text-right">{formatRupees(data.totals.b1_30)}</td>
                    <td className="py-2.5 px-3 text-right">{formatRupees(data.totals.b31_60)}</td>
                    <td className="py-2.5 px-3 text-right">{formatRupees(data.totals.b61_90)}</td>
                    <td className="py-2.5 px-3 text-right">{formatRupees(data.totals.over90)}</td>
                    <td className="py-2.5 px-3 text-right">{formatRupees(data.totals.openingBalance)}</td>
                    <td className="py-2.5 px-3 text-right">{formatRupees(data.totals.unusedCredits)}</td>
                    <td className="py-2.5 px-3 text-right">{formatRupees(data.totals.advances)}</td>
                    <td className="py-2.5 px-3 text-right">{formatRupees(data.totals.otherAdjustments)}</td>
                    <td className="py-2.5 px-3 text-right">{formatRupees(data.totals.total)}</td>
                    <td className="print:hidden" />
                  </tr>
                </tfoot>
              </table>
            </div>

            {data.pagination.totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--border-subtle)] text-xs print:hidden">
                <span className="font-mono text-[var(--text-muted)]">
                  Page {data.pagination.page} of {data.pagination.totalPages}
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => {
                      setLoading(true);
                      setPage((p) => Math.max(1, p - 1));
                    }}
                    className="p-1.5 border border-[var(--border-subtle)] rounded-[2px] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={page >= data.pagination.totalPages}
                    onClick={() => {
                      setLoading(true);
                      setPage((p) => p + 1);
                    }}
                    className="p-1.5 border border-[var(--border-subtle)] rounded-[2px] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
