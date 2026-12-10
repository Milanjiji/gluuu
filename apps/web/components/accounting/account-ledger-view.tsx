"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
} from "lucide-react";

interface LedgerAccountInfo {
  id: string;
  code: string;
  name: string;
  type: string;
  subtype: string | null;
  is_system: boolean;
  is_active: boolean;
}

interface LedgerLineRow {
  id: string;
  entry_id: string;
  entry_date: string;
  entry_number: string;
  narration: string;
  source_type: string;
  voucher_type?: string;
  is_reversal?: boolean;
  is_reconciled?: boolean;
  source_id: string | null;
  reverses_entry_id: string | null;
  reversed_by_entry_id: string | null;
  debit: string;
  credit: string;
  running_balance: string;
}

interface LedgerResponse {
  success: boolean;
  account: LedgerAccountInfo;
  opening_balance: string;
  period_totals: { debit: string; credit: string };
  closing_balance: string;
  lines: LedgerLineRow[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  error?: string;
}

function getSourceHref(sourceType: string, sourceId: string | null): string | null {
  if (!sourceId) return null;
  if (sourceType === "invoice") return `/accounting/invoices/${sourceId}`;
  if (sourceType === "payment") return "/accounting/payments";
  if (sourceType === "expense") return "/accounting/expenses";
  return null;
}

function formatRupees(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return `₹${val}`;
  const neg = num < 0;
  const formatted = Math.abs(num).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${neg ? "-" : ""}₹${formatted}`;
}

export function AccountLedgerView({ accountId }: { accountId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [from, setFrom] = useState(() => searchParams.get("from") || "");
  const [to, setTo] = useState(() => searchParams.get("to") || "");
  const [contactId, setContactId] = useState(
    () => searchParams.get("contactId") || ""
  );
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<LedgerResponse | null>(null);

  const fetchLedger = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (contactId) params.set("contactId", contactId);
      params.set("page", String(page));
      params.set("pageSize", "50");

      const res = await fetch(
        `/api/accounting/ledger/accounts/${encodeURIComponent(accountId)}?${params.toString()}`
      );
      if (res.status === 401) {
        router.push(`/login?callbackUrl=/accounting/accounts/${accountId}/ledger`);
        return;
      }
      const json = (await res.json()) as LedgerResponse;
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load account ledger");
      }
      setData(json);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load account ledger");
    } finally {
      setLoading(false);
    }
  }, [accountId, contactId, from, page, router, to]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchLedger();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchLedger]);

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/accounting/accounts"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Chart of accounts</span>
          </Link>
          <h1 className="text-lg font-semibold text-[var(--text-main)] flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#6B5B7B]" />
            <span>
              {data?.account
                ? `${data.account.code} — ${data.account.name}`
                : "Account Ledger"}
            </span>
          </h1>
          {data?.account && (
            <p className="text-xs text-[var(--text-muted)] uppercase font-mono">
              {data.account.type}
              {data.account.subtype ? ` · ${data.account.subtype}` : ""}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setPage(1);
              setFrom(e.target.value);
            }}
            aria-label="From date"
            className="px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
          />
          <span className="text-xs text-[var(--text-muted)]">to</span>
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setPage(1);
              setTo(e.target.value);
            }}
            aria-label="To date"
            className="px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
          />
          {(from || to || contactId) && (
            <button
              type="button"
              onClick={() => {
                setFrom("");
                setTo("");
                setContactId("");
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] text-[var(--text-muted)] cursor-pointer"
            >
              {contactId ? "Clear filters (incl. party)" : "Clear"}
            </button>
          )}
        </div>
      </div>

      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Opening Balance
            </div>
            <div className="text-sm font-mono font-semibold text-[var(--text-main)] mt-1">
              {formatRupees(data.opening_balance)}
            </div>
          </div>
          <div className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Period Debits
            </div>
            <div className="text-sm font-mono font-semibold text-[var(--text-main)] mt-1">
              {formatRupees(data.period_totals.debit)}
            </div>
          </div>
          <div className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Period Credits
            </div>
            <div className="text-sm font-mono font-semibold text-[var(--text-main)] mt-1">
              {formatRupees(data.period_totals.credit)}
            </div>
          </div>
          <div className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Closing Balance
            </div>
            <div className="text-sm font-mono font-semibold text-[#6B5B7B] mt-1">
              {formatRupees(data.closing_balance)}
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-12 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#6B5B7B] mx-auto mb-2" />
          <p className="text-xs text-[var(--text-muted)]">Loading ledger...</p>
        </div>
      ) : error ? (
        <div className="bg-rose-500/10 border border-rose-500/20 rounded-[2px] p-6 text-center space-y-2">
          <p className="text-xs font-medium text-rose-500">{error}</p>
          <button
            type="button"
            onClick={() => void fetchLedger()}
            className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : !data || data.lines.length === 0 ? (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-12 text-center space-y-1.5">
          <BookOpen className="w-8 h-8 text-[var(--text-faint)] mx-auto" />
          <p className="text-sm font-medium text-[var(--text-main)]">
            No postings yet
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Transactions posted to this account will appear here.
          </p>
        </div>
      ) : (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2.5 px-4 w-28">Date</th>
                  <th className="py-2.5 px-4 w-20">Entry #</th>
                  <th className="py-2.5 px-4">Narration</th>
                  <th className="py-2.5 px-4 w-32 text-right">Debit</th>
                  <th className="py-2.5 px-4 w-32 text-right">Credit</th>
                  <th className="py-2.5 px-4 w-36 text-right">Running Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {data.lines.map((line) => {
                  const sourceHref = getSourceHref(
                    line.source_type,
                    line.source_id
                  );
                  return (
                    <tr
                      key={line.id}
                      className="hover:bg-[var(--bg-elevated)]/60 transition-colors"
                    >
                      <td className="py-2.5 px-4 font-mono text-[var(--text-muted)]">
                        {line.entry_date}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-[var(--text-main)]">
                        #{line.entry_number}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2">
                          {line.voucher_type && (
                            <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] shrink-0">
                              {line.voucher_type}
                            </span>
                          )}
                          {line.is_reversal && (
                            <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-rose-500/10 text-rose-600 shrink-0">
                              Reversal
                            </span>
                          )}
                          {line.is_reconciled && (
                            <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 shrink-0">
                              Reconciled
                            </span>
                          )}
                          <span className="text-[var(--text-main)]">
                            {line.narration}
                          </span>
                          {sourceHref && (
                            <Link
                              href={sourceHref}
                              className="inline-flex items-center gap-1 text-[11px] text-[#6B5B7B] hover:underline shrink-0"
                            >
                              <span>{line.source_type}</span>
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          )}
                        </div>
                        {line.reversed_by_entry_id && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-amber-500/15 text-amber-600">
                            Reversed
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[var(--text-main)]">
                        {line.debit !== "0.00" ? formatRupees(line.debit) : "—"}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[var(--text-main)]">
                        {line.credit !== "0.00" ? formatRupees(line.credit) : "—"}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-[var(--text-main)]">
                        {formatRupees(line.running_balance)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {data.pagination.totalPages > 1 && (
            <div className="px-4 py-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                Page {data.pagination.page} of {data.pagination.totalPages} (
                {data.pagination.total} lines)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={data.pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={data.pagination.page >= data.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
