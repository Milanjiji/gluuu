"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import type { DayBookResult, VoucherStatus } from "@/lib/accounting/reports";

function formatRupees(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return `₹${val}`;
  return `₹${num.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function statusBadgeClass(status: VoucherStatus): string {
  if (status === "Reversal") return "bg-rose-500/10 text-rose-600";
  if (status === "Reversed") return "bg-amber-500/15 text-amber-600";
  return "bg-emerald-500/10 text-emerald-600";
}

export function DayBookView() {
  const router = useRouter();
  const toast = useToast();

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [data, setData] = useState<DayBookResult | null>(null);

  const fetchDayBook = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      params.set("page", String(page));
      params.set("pageSize", "15");

      const res = await fetch(
        `/api/accounting/reports/day-book?${params.toString()}`
      );
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/day-book");
        return;
      }
      const json = await res.json();
      if (!res.ok || !json.success) {
        const msg = json.error || "Failed to load day book";
        setErrorMsg(msg);
        toast.show({ title: msg, variant: "error" });
        return;
      }
      setData(json as DayBookResult);
      if (!from && json.from) setFrom(json.from);
      if (!to && json.to) setTo(json.to);
    } catch {
      setErrorMsg("Unable to reach server");
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [from, page, router, to, toast]);

  useEffect(() => {
    const t = setTimeout(() => void fetchDayBook(), 0);
    return () => clearTimeout(t);
  }, [fetchDayBook]);

  const toggleEntry = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)] flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-[#6B5B7B]" />
            <span>Day Book</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Chronological daily register of all ledger postings with expandable debit/credit lines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="From date"
            value={from}
            onChange={(e) => {
              setPage(1);
              setFrom(e.target.value);
            }}
            className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[38px]"
          />
          <span className="text-xs text-[var(--text-muted)]">to</span>
          <input
            type="date"
            aria-label="To date"
            value={to}
            onChange={(e) => {
              setPage(1);
              setTo(e.target.value);
            }}
            className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[38px]"
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse"
            />
          ))}
        </div>
      ) : errorMsg || !data ? (
        <div className="p-8 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-3">
          <p className="text-sm font-semibold text-[var(--text-main)]">
            {errorMsg || "Unable to load day book"}
          </p>
          <button
            type="button"
            onClick={() => void fetchDayBook()}
            className="px-4 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : data.days.length === 0 ? (
        <div className="p-10 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-muted)]">
          No ledger entries recorded in this date range.
        </div>
      ) : (
        <div className="space-y-4">
          {data.days.map((day) => (
            <section
              key={day.date}
              className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xs overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] flex items-center justify-between text-xs">
                <span className="font-mono font-bold text-[var(--text-main)]">
                  {day.date}
                </span>
                <span className="font-mono text-[var(--text-muted)]">
                  {day.entries.length} {day.entries.length === 1 ? "entry" : "entries"} · Daily Total:{" "}
                  <strong className="text-[var(--text-main)]">
                    {formatRupees(day.dailyTotal)}
                  </strong>
                </span>
              </div>

              <div className="divide-y divide-[var(--border-subtle)]">
                {day.entries.map((entry) => {
                  const isOpen = Boolean(expanded[entry.id]);
                  return (
                    <div key={entry.id} className="text-xs">
                      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-[var(--bg-elevated)]/25">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => toggleEntry(entry.id)}
                            className="p-1 rounded-[2px] hover:bg-[var(--bg-elevated)] text-[var(--text-muted)] cursor-pointer"
                            aria-label={isOpen ? "Collapse lines" : "Expand lines"}
                          >
                            {isOpen ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <Link
                            href={`/accounting/journal/${entry.id}`}
                            className="font-mono font-semibold text-[#6B5B7B] hover:underline shrink-0"
                          >
                            #{entry.entryNumber}
                          </Link>
                          <span className="px-2 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] shrink-0">
                            {entry.voucherType}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded-[2px] shrink-0 ${statusBadgeClass(entry.status)}`}
                          >
                            {entry.status}
                          </span>
                          <span className="text-[var(--text-main)] truncate">
                            {entry.narration}
                          </span>
                        </div>

                        <div className="font-mono font-semibold text-[var(--text-main)] shrink-0">
                          {formatRupees(entry.totalAmount)}
                        </div>
                      </div>

                      {isOpen && (
                        <div className="px-4 pb-3 pt-1 bg-[var(--bg-elevated)]/15 border-t border-[var(--border-subtle)]/60">
                          <table className="w-full text-left border-collapse text-[11px]">
                            <thead>
                              <tr className="text-[10px] font-mono uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                                <th className="py-1.5 pr-3 w-20">Code</th>
                                <th className="py-1.5 px-3">Account</th>
                                <th className="py-1.5 px-3">Contact</th>
                                <th className="py-1.5 px-3 text-right w-28">Debit</th>
                                <th className="py-1.5 pl-3 text-right w-28">Credit</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border-subtle)]/50">
                              {entry.lines.map((l) => (
                                <tr key={l.id}>
                                  <td className="py-1.5 pr-3 font-mono text-[var(--text-muted)]">
                                    {l.accountCode}
                                  </td>
                                  <td className="py-1.5 px-3">
                                    <Link
                                      href={`/accounting/accounts/${l.accountId}/ledger`}
                                      className="text-[#6B5B7B] hover:underline"
                                    >
                                      {l.accountName}
                                    </Link>
                                  </td>
                                  <td className="py-1.5 px-3 text-[var(--text-muted)]">
                                    {l.contactName || "—"}
                                  </td>
                                  <td className="py-1.5 px-3 text-right font-mono text-[var(--text-main)]">
                                    {l.debitPaise > 0 ? formatRupees(l.debit) : "—"}
                                  </td>
                                  <td className="py-1.5 pl-3 text-right font-mono text-[var(--text-main)]">
                                    {l.creditPaise > 0 ? formatRupees(l.credit) : "—"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}

          {data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-muted)]">
              <span>
                Page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.totalDates} dates)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={page >= data.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
