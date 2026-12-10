"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  Printer,
} from "lucide-react";
import { formatIsoDate } from "@/components/accounting/format";
import type {
  CashFlowCategoryKey,
  CashFlowEntryItem,
  CashFlowResult,
} from "@/lib/accounting/statements";

function formatRupeeStr(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return "—";
  const neg = num < 0;
  return `${neg ? "-" : ""}₹${Math.abs(num).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function csvCell(val: string | number): string {
  const s = String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

interface CategoryEntriesState {
  loading: boolean;
  entries: CashFlowEntryItem[];
  page: number;
  totalPages: number;
  error?: string;
}

export function CashFlowView({
  data,
  businessName,
}: {
  data: CashFlowResult;
  businessName?: string | null;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [catEntries, setCatEntries] = useState<
    Record<string, CategoryEntriesState>
  >({});

  const loadCategoryPage = async (key: CashFlowCategoryKey, page: number) => {
    setCatEntries((prev) => ({
      ...prev,
      [key]: {
        loading: true,
        entries: prev[key]?.entries ?? [],
        page,
        totalPages: prev[key]?.totalPages ?? 1,
      },
    }));
    try {
      const qs = new URLSearchParams({
        from: data.from,
        to: data.to,
        category: key,
        page: String(page),
        pageSize: "25",
      });
      const res = await fetch(`/api/accounting/reports/cash-flow/entries?${qs.toString()}`);
      const json = (await res.json()) as {
        success?: boolean;
        entries?: CashFlowEntryItem[];
        pagination?: { page: number; totalPages: number };
        error?: string;
      };
      if (!res.ok || !json.success) {
        setCatEntries((prev) => ({
          ...prev,
          [key]: {
            loading: false,
            entries: [],
            page,
            totalPages: 1,
            error: json.error || "Failed to load entries",
          },
        }));
        return;
      }
      setCatEntries((prev) => ({
        ...prev,
        [key]: {
          loading: false,
          entries: json.entries ?? [],
          page: json.pagination?.page ?? page,
          totalPages: json.pagination?.totalPages ?? 1,
        },
      }));
    } catch {
      setCatEntries((prev) => ({
        ...prev,
        [key]: {
          loading: false,
          entries: [],
          page,
          totalPages: 1,
          error: "Unable to reach server",
        },
      }));
    }
  };

  const toggleCategory = (key: CashFlowCategoryKey) => {
    const nextOpen = !expanded[key];
    setExpanded((prev) => ({ ...prev, [key]: nextOpen }));
    if (nextOpen && !catEntries[key]) {
      void loadCategoryPage(key, 1);
    }
  };

  const handleExportCsv = () => {
    const lines: string[] = [];
    lines.push(["Cash Flow (Direct)", `${data.from} to ${data.to}`].map(csvCell).join(","));
    lines.push("");
    lines.push(["Category", "Inflow (INR)", "Outflow (INR)", "Net (INR)"].map(csvCell).join(","));
    lines.push(["Opening Cash", "", "", data.openingCash].map(csvCell).join(","));
    for (const c of data.categories) {
      lines.push([c.label, c.inflow, c.outflow, c.net].map(csvCell).join(","));
    }
    lines.push(["Net Cash Change", "", "", data.netChange].map(csvCell).join(","));
    lines.push(["Closing Cash", "", "", data.closingCash].map(csvCell).join(","));
    lines.push(
      [
        "Transfers between your accounts (net zero)",
        data.transfers.volume,
        data.transfers.volume,
        "0.00",
      ]
        .map(csvCell)
        .join(",")
    );

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cash-flow-${data.from}-to-${data.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {businessName && (
            <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              {businessName}
            </div>
          )}
          <h2 className="text-sm font-bold text-[var(--text-main)]">
            Cash Flow — {formatIsoDate(data.from)} to {formatIsoDate(data.to)}
          </h2>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Matches Ledger Banner */}
      {data.matchesLedger ? (
        <div className="px-4 py-3 rounded-[2px] border border-emerald-500/30 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-300">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Closing cash matches the ledger cash, bank, and UPI balances.</span>
          </div>
          <div className="font-mono font-semibold">
            {formatRupeeStr(data.closingCash)} ={" "}
            {formatRupeeStr(data.ledgerClosingCash)}
          </div>
        </div>
      ) : (
        <div className="px-4 py-3 rounded-[2px] border border-rose-500/30 bg-rose-500/10 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Closing cash differs from ledger balances by{" "}
              {formatRupeeStr(data.difference)}.
            </span>
          </div>
          <div className="font-mono font-semibold">
            {formatRupeeStr(data.closingCash)} vs{" "}
            {formatRupeeStr(data.ledgerClosingCash)}
          </div>
        </div>
      )}

      {/* Cash Flow Classification Table */}
      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-2.5 px-4">Activity</th>
                <th className="py-2.5 px-4 text-right">Inflow</th>
                <th className="py-2.5 px-4 text-right">Outflow</th>
                <th className="py-2.5 px-4 text-right">Net</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-xs font-semibold">
                <td className="py-2.5 px-4 text-[var(--text-main)]">
                  Opening Cash &amp; Bank Balance
                </td>
                <td className="py-2.5 px-4" />
                <td className="py-2.5 px-4" />
                <td className="py-2.5 px-4 text-right font-mono text-[var(--text-main)]">
                  {formatRupeeStr(data.openingCash)}
                </td>
              </tr>

              {data.categories.map((cat) => {
                const isOpen = Boolean(expanded[cat.key]);
                const hasEntries = cat.entryCount > 0;
                const catState = catEntries[cat.key];
                return (
                  <React.Fragment key={cat.key}>
                    <tr className="border-b border-[var(--border-subtle)]/60 hover:bg-[var(--bg-elevated)]/30 text-xs">
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          disabled={!hasEntries}
                          onClick={() => toggleCategory(cat.key)}
                          className="inline-flex items-center gap-1.5 text-left font-medium text-[var(--text-main)] disabled:cursor-default cursor-pointer"
                        >
                          {hasEntries ? (
                            isOpen ? (
                              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                            )
                          ) : (
                            <span className="w-3.5" />
                          )}
                          <span>{cat.label}</span>
                          {hasEntries && (
                            <span className="text-[10px] font-mono text-[var(--text-muted)]">
                              ({cat.entryCount})
                            </span>
                          )}
                        </button>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-emerald-600">
                        {cat.inflowPaise > 0 ? formatRupeeStr(cat.inflow) : "—"}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-rose-600">
                        {cat.outflowPaise > 0 ? formatRupeeStr(cat.outflow) : "—"}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono font-semibold ${
                          cat.netPaise < 0 ? "text-rose-600" : "text-[var(--text-main)]"
                        }`}
                      >
                        {formatRupeeStr(cat.net)}
                      </td>
                    </tr>
                    {isOpen && catState?.loading && (
                      <tr className="border-b border-[var(--border-subtle)]/30 bg-[var(--bg-elevated)]/20 text-[11px]">
                        <td colSpan={4} className="py-2 pl-10 pr-4 text-[var(--text-muted)]">
                          <span className="inline-flex items-center gap-1.5">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Loading entries...
                          </span>
                        </td>
                      </tr>
                    )}
                    {isOpen && catState?.error && (
                      <tr className="border-b border-[var(--border-subtle)]/30 bg-[var(--bg-elevated)]/20 text-[11px]">
                        <td colSpan={4} className="py-2 pl-10 pr-4 text-rose-600">
                          {catState.error}
                        </td>
                      </tr>
                    )}
                    {isOpen &&
                      !catState?.loading &&
                      catState?.entries.map((entry, idx) => (
                        <tr
                          key={`${entry.entryId}-${idx}`}
                          className="border-b border-[var(--border-subtle)]/30 bg-[var(--bg-elevated)]/20 text-[11px]"
                        >
                          <td className="py-1.5 pl-10 pr-4 text-[var(--text-muted)]">
                            <Link
                              href={`/accounting/journal/${entry.entryId}`}
                              className="text-[#6B5B7B] hover:underline inline-flex items-center gap-1 mr-2"
                            >
                              <span className="font-mono">#{entry.entryNumber}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </Link>
                            <span className="font-mono mr-2">
                              {formatIsoDate(entry.entryDate)}
                            </span>
                            <span className="text-[var(--text-main)]">
                              {entry.narration}
                            </span>
                            <span className="ml-2 text-[var(--text-muted)]">
                              ({entry.accountName})
                            </span>
                          </td>
                          <td className="py-1.5 px-4 text-right font-mono text-emerald-600">
                            {entry.amountPaise > 0 ? formatRupeeStr(entry.amount) : ""}
                          </td>
                          <td className="py-1.5 px-4 text-right font-mono text-rose-600">
                            {entry.amountPaise < 0
                              ? formatRupeeStr(entry.amount.replace("-", ""))
                              : ""}
                          </td>
                          <td className="py-1.5 px-4 text-right font-mono text-[var(--text-main)]">
                            {formatRupeeStr(entry.amount)}
                          </td>
                        </tr>
                      ))}
                    {isOpen && catState && catState.totalPages > 1 && (
                      <tr className="border-b border-[var(--border-subtle)]/30 bg-[var(--bg-elevated)]/20 text-[11px]">
                        <td colSpan={4} className="py-1.5 pl-10 pr-4 flex items-center gap-2">
                          <button
                            type="button"
                            disabled={catState.page <= 1}
                            onClick={() =>
                              void loadCategoryPage(cat.key, catState.page - 1)
                            }
                            className="px-2 py-0.5 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
                          >
                            Prev
                          </button>
                          <span className="font-mono text-[var(--text-muted)]">
                            Page {catState.page} of {catState.totalPages}
                          </span>
                          <button
                            type="button"
                            disabled={catState.page >= catState.totalPages}
                            onClick={() =>
                              void loadCategoryPage(cat.key, catState.page + 1)
                            }
                            className="px-2 py-0.5 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
                          >
                            Next
                          </button>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}

              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 text-xs text-[var(--text-muted)]">
                <td className="py-2 px-4">
                  Transfers between your accounts (net zero)
                  {data.transfers.count > 0 && (
                    <span className="ml-2 font-mono text-[10px]">
                      ({data.transfers.count} transfer
                      {data.transfers.count === 1 ? "" : "s"}, volume{" "}
                      {formatRupeeStr(data.transfers.volume)})
                    </span>
                  )}
                </td>
                <td className="py-2 px-4" />
                <td className="py-2 px-4" />
                <td className="py-2 px-4 text-right font-mono">₹0.00</td>
              </tr>

              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 text-xs font-semibold">
                <td className="py-2.5 px-4 text-[var(--text-main)]">Net Cash Change</td>
                <td className="py-2.5 px-4" />
                <td className="py-2.5 px-4" />
                <td
                  className={`py-2.5 px-4 text-right font-mono ${
                    data.netChangePaise < 0 ? "text-rose-600" : "text-emerald-600"
                  }`}
                >
                  {formatRupeeStr(data.netChange)}
                </td>
              </tr>

              <tr className="bg-[#6B5B7B]/10 text-xs font-bold">
                <td className="py-3 px-4 text-[var(--text-main)]">
                  Closing Cash &amp; Bank Balance
                </td>
                <td className="py-3 px-4" />
                <td className="py-3 px-4" />
                <td className="py-3 px-4 text-right font-mono text-[var(--text-main)]">
                  {formatRupeeStr(data.closingCash)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Per-account opening & closing breakdown */}
      {data.accounts.length > 0 && (
        <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Cash, Bank &amp; UPI Accounts
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                  <th className="py-2 px-4">Account</th>
                  <th className="py-2 px-4 text-right">Opening</th>
                  <th className="py-2 px-4 text-right">Closing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/50">
                {data.accounts.map((acc) => (
                  <tr key={acc.accountId}>
                    <td className="py-2 px-4">
                      <Link
                        href={`/accounting/accounts/${acc.accountId}/ledger?from=${data.from}&to=${data.to}`}
                        className="text-[var(--text-main)] hover:text-[#6B5B7B] hover:underline inline-flex items-center gap-2"
                      >
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {acc.code}
                        </span>
                        <span>{acc.name}</span>
                      </Link>
                    </td>
                    <td className="py-2 px-4 text-right font-mono text-[var(--text-muted)]">
                      {formatRupeeStr(acc.opening)}
                    </td>
                    <td className="py-2 px-4 text-right font-mono font-semibold text-[var(--text-main)]">
                      {formatRupeeStr(acc.closing)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
