"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileMinus,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { formatINR, formatIsoDate } from "@/components/accounting/format";

type CreditNoteStatus = "draft" | "open" | "closed" | "cancelled";

interface CreditNoteRow {
  id: string;
  credit_note_number: string;
  contact_id: string;
  contact_name: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  status: CreditNoteStatus;
  credit_note_date: string;
  total: number;
  amount_applied: number;
  amount_refunded: number;
  balance: number;
}

const STATUS_BADGE: Record<CreditNoteStatus, { label: string; cls: string }> = {
  draft: {
    label: "Draft",
    cls: "bg-[var(--bg-elevated)] text-[var(--text-muted)] border-[var(--border-subtle)]",
  },
  open: {
    label: "Open",
    cls: "bg-[#F4F0F7] text-[#6B5B7B] border-[#6B5B7B]/30",
  },
  closed: {
    label: "Closed",
    cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  },
  cancelled: {
    label: "Cancelled",
    cls: "bg-rose-500/10 text-rose-600 border-rose-500/20",
  },
};

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "draft", label: "Draft" },
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
  { value: "cancelled", label: "Cancelled" },
];

export function CreditNotesManager() {
  const router = useRouter();
  const toast = useToast();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canWrite = role === "owner" || role === "accountant";

  const [rows, setRows] = useState<CreditNoteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [reloadTick, setReloadTick] = useState(0);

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
      page: String(page),
      limit: "25",
    });
    if (statusFilter !== "all") qs.set("status", statusFilter);
    if (debouncedQ) qs.set("q", debouncedQ);

    fetch(`/api/accounting/credit-notes?${qs.toString()}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login?callbackUrl=/accounting/credit-notes");
          return;
        }
        const data = (await res.json()) as {
          success?: boolean;
          credit_notes?: CreditNoteRow[];
          pagination?: { totalPages: number };
          error?: string;
        };
        if (!res.ok || !data.success) {
          const msg = data.error || "Failed to load credit notes";
          setErrorMsg(msg);
          toast.show({ title: msg, variant: "error" });
          return;
        }
        setErrorMsg(null);
        setRows(data.credit_notes ?? []);
        setTotalPages(data.pagination?.totalPages ?? 1);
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
  }, [page, statusFilter, debouncedQ, reloadTick, router, toast]);

  const handleRetry = useCallback(() => {
    setLoading(true);
    setErrorMsg(null);
    setReloadTick((t) => t + 1);
  }, []);

  return (
    <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[var(--text-main)] tracking-tight">
            Credit Notes
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Issue sales returns, apply credits to invoices, or record customer refunds
          </p>
        </div>

        {canWrite && (
          <Link
            href="/accounting/credit-notes/new"
            className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Credit Note</span>
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search number, customer, or invoice..."
            className="w-full pl-8 pr-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
          />
        </div>
        <div className="w-44">
          <AccountingSelect
            ariaLabel="Filter by status"
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
            options={STATUS_FILTER_OPTIONS}
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-12 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse"
            />
          ))}
        </div>
      ) : errorMsg ? (
        <div className="p-8 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-3">
          <p className="text-sm font-semibold text-[var(--text-main)]">{errorMsg}</p>
          <button
            type="button"
            onClick={handleRetry}
            className="px-4 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="p-10 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-3">
          <FileMinus className="w-8 h-8 mx-auto text-[var(--text-muted)]" />
          <div className="text-sm font-semibold text-[var(--text-main)]">
            No credit notes found
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Create a credit note from an invoice or issue a standalone customer credit.
          </p>
        </div>
      ) : (
        <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2.5 px-4">Number</th>
                  <th className="py-2.5 px-4">Customer</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Linked Invoice</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  <th className="py-2.5 px-4 text-right">Balance</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {rows.map((cn) => {
                  const badge = STATUS_BADGE[cn.status] || STATUS_BADGE.draft;
                  return (
                    <tr
                      key={cn.id}
                      className="hover:bg-[var(--bg-elevated)]/50 transition-colors"
                    >
                      <td className="py-2.5 px-4 font-mono font-semibold">
                        <Link
                          href={`/accounting/credit-notes/${cn.id}`}
                          className="text-[#6B5B7B] hover:underline"
                        >
                          {cn.credit_note_number}
                        </Link>
                      </td>
                      <td className="py-2.5 px-4 text-[var(--text-main)]">
                        {cn.contact_name || "—"}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[var(--text-muted)]">
                        {formatIsoDate(cn.credit_note_date)}
                      </td>
                      <td className="py-2.5 px-4 font-mono">
                        {cn.invoice_id && cn.invoice_number ? (
                          <Link
                            href={`/accounting/invoices/${cn.invoice_id}`}
                            className="text-[#6B5B7B] hover:underline inline-flex items-center gap-1"
                          >
                            <span>{cn.invoice_number}</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[var(--text-main)]">
                        {formatINR(cn.total)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-[var(--text-main)]">
                        {formatINR(cn.balance)}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-medium rounded-[2px] border ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <span className="font-mono text-[var(--text-muted)]">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
