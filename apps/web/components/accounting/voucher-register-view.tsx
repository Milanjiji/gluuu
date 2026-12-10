"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileSpreadsheet,
  RefreshCw,
  Search,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect, type SelectOption } from "@/components/accounting/accounting-ui";
import type { VoucherRegisterResult, VoucherStatus } from "@/lib/accounting/reports";
import type { VoucherType } from "@/lib/accounting/ledger";

const VOUCHER_FILTER_OPTIONS: SelectOption<string>[] = [
  { value: "", label: "All voucher types" },
  { value: "sales", label: "Sales" },
  { value: "receipt", label: "Receipt" },
  { value: "payment", label: "Payment" },
  { value: "purchase", label: "Purchase" },
  { value: "contra", label: "Contra" },
  { value: "journal", label: "Journal" },
  { value: "credit_note", label: "Credit Note" },
  { value: "debit_note", label: "Debit Note" },
];

function formatRupees(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return `₹${val}`;
  return `₹${num.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getSourceDocHref(sourceType: string, sourceId: string | null): string | null {
  if (sourceType === "invoice" && sourceId) return `/accounting/invoices/${sourceId}`;
  if (sourceType === "bill" && sourceId) return `/accounting/bills/${sourceId}`;
  if (sourceType === "credit_note" && sourceId) return `/accounting/credit-notes/${sourceId}`;
  if (sourceType === "vendor_credit" && sourceId) return `/accounting/vendor-credits/${sourceId}`;
  if (sourceType === "payment") return "/accounting/payments";
  if (sourceType === "expense") return "/accounting/expenses";
  if (sourceType === "transfer") return "/accounting/expenses?tab=transfers";
  return null;
}

function statusBadgeClass(status: VoucherStatus): string {
  if (status === "Reversal") return "bg-rose-500/10 text-rose-600";
  if (status === "Reversed") return "bg-amber-500/15 text-amber-600";
  return "bg-emerald-500/10 text-emerald-600";
}

export function VoucherRegisterView() {
  const router = useRouter();
  const toast = useToast();

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [voucherType, setVoucherType] = useState<string>("");
  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [data, setData] = useState<VoucherRegisterResult | null>(null);

  const fetchRegister = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (voucherType) params.set("voucherType", voucherType as VoucherType);
      if (q) params.set("q", q);
      params.set("page", String(page));
      params.set("pageSize", "50");

      const res = await fetch(
        `/api/accounting/reports/voucher-register?${params.toString()}`
      );
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/voucher-register");
        return;
      }
      const json = await res.json();
      if (!res.ok || !json.success) {
        const msg = json.error || "Failed to load voucher register";
        setErrorMsg(msg);
        toast.show({ title: msg, variant: "error" });
        return;
      }
      setData(json as VoucherRegisterResult);
      if (!from && json.from) setFrom(json.from);
      if (!to && json.to) setTo(json.to);
    } catch {
      setErrorMsg("Unable to reach server");
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [from, page, q, router, to, toast, voucherType]);

  useEffect(() => {
    const t = setTimeout(() => void fetchRegister(), 0);
    return () => clearTimeout(t);
  }, [fetchRegister]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setQ(searchInput.trim());
  };

  return (
    <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)] flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-[#6B5B7B]" />
            <span>Voucher Register</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            All ledger vouchers by type, date range, and status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
          <div className="w-44">
            <AccountingSelect
              ariaLabel="Voucher type filter"
              value={voucherType}
              onChange={(val) => {
                setPage(1);
                setVoucherType(val);
              }}
              options={VOUCHER_FILTER_OPTIONS}
            />
          </div>
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search narration or #..."
                className="pl-8 pr-2.5 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[38px] w-48"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-2 text-xs font-medium rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white cursor-pointer min-h-[38px]"
            >
              Search
            </button>
          </form>
        </div>
      </div>

      {data && !loading && !errorMsg && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs">
          <span className="text-[var(--text-muted)]">
            Showing <span className="font-mono font-semibold text-[var(--text-main)]">{data.totalCount}</span>{" "}
            matching vouchers
          </span>
          <span className="font-mono font-semibold text-[var(--text-main)]">
            Filter Total: {formatRupees(data.totalAmount)}
          </span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-14 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse"
            />
          ))}
        </div>
      ) : errorMsg || !data ? (
        <div className="p-8 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-3">
          <p className="text-sm font-semibold text-[var(--text-main)]">
            {errorMsg || "Unable to load voucher register"}
          </p>
          <button
            type="button"
            onClick={() => void fetchRegister()}
            className="px-4 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : data.entries.length === 0 ? (
        <div className="p-10 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-muted)]">
          No vouchers found for the selected filters.
        </div>
      ) : (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2.5 px-4 w-20">Entry #</th>
                  <th className="py-2.5 px-4 w-28">Date</th>
                  <th className="py-2.5 px-4 w-28">Type</th>
                  <th className="py-2.5 px-4">Narration</th>
                  <th className="py-2.5 px-4 w-28">Status</th>
                  <th className="py-2.5 px-4 w-32 text-right">Amount</th>
                  <th className="py-2.5 px-4 w-28 text-right">Links</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {data.entries.map((row) => {
                  const srcHref = getSourceDocHref(row.sourceType, row.sourceId);
                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-[var(--bg-elevated)]/30 transition-colors"
                    >
                      <td className="py-2.5 px-4 font-mono text-[var(--text-main)]">
                        <Link
                          href={`/accounting/journal/${row.id}`}
                          className="text-[#6B5B7B] hover:underline font-semibold"
                        >
                          #{row.entryNumber}
                        </Link>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[var(--text-muted)]">
                        {row.entryDate}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                          {row.voucherType}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-[var(--text-main)]">
                        {row.narration}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded-[2px] ${statusBadgeClass(row.status)}`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-medium text-[var(--text-main)]">
                        {formatRupees(row.totalAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            href={`/accounting/journal/${row.id}`}
                            className="text-[11px] text-[#6B5B7B] hover:underline"
                          >
                            Entry
                          </Link>
                          {srcHref && (
                            <Link
                              href={srcHref}
                              className="text-[11px] text-[var(--text-muted)] hover:text-[#6B5B7B] inline-flex items-center gap-0.5"
                              title="Open source document"
                            >
                              <span>Doc</span>
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
              <span>
                Page {data.pagination.page} of {data.pagination.totalPages}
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
