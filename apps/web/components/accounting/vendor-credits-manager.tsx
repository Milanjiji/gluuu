"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileOutput,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { formatINR, formatIsoDate } from "@/components/accounting/format";

type VendorCreditStatus = "draft" | "open" | "closed" | "cancelled";

interface VendorCreditRow {
  id: string;
  vendor_credit_number: string;
  vendor_reference: string | null;
  contact_id: string;
  contact_name: string | null;
  bill_id: string | null;
  bill_number: string | null;
  status: VendorCreditStatus;
  vendor_credit_date: string;
  total: number;
  amount_applied: number;
  amount_refunded: number;
  balance: number;
}

const STATUS_BADGE: Record<VendorCreditStatus, { label: string; cls: string }> = {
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

export function VendorCreditsManager() {
  const router = useRouter();
  const toast = useToast();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canWrite = role === "owner" || role === "accountant";

  const [rows, setRows] = useState<VendorCreditRow[]>([]);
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

    fetch(`/api/accounting/vendor-credits?${qs.toString()}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login?callbackUrl=/accounting/vendor-credits");
          return;
        }
        const data = (await res.json()) as {
          success?: boolean;
          vendor_credits?: VendorCreditRow[];
          pagination?: { totalPages: number };
          error?: string;
        };
        if (!res.ok || !data.success) {
          const msg = data.error || "Failed to load vendor credits";
          setErrorMsg(msg);
          toast.show({ title: msg, variant: "error" });
          return;
        }
        setErrorMsg(null);
        setRows(data.vendor_credits ?? []);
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
    <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-main)]">
            Vendor Credits
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Purchase debit notes for goods returned or vendor billing adjustments
          </p>
        </div>

        {canWrite && (
          <Link
            href="/accounting/vendor-credits/new"
            className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 transition-colors min-h-[40px] self-start"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Vendor Credit</span>
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by VC #, vendor ref, vendor, or bill #..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
          />
        </div>
        <div className="w-full sm:w-44">
          <AccountingSelect
            value={statusFilter}
            onChange={(val) => {
              setLoading(true);
              setStatusFilter(val);
              setPage(1);
            }}
            options={STATUS_FILTER_OPTIONS}
          />
        </div>
      </div>

      {/* Table / States */}
      {loading ? (
        <div className="h-48 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
      ) : errorMsg ? (
        <div className="p-6 rounded-[2px] border border-rose-500/30 bg-rose-500/5 text-center space-y-3">
          <p className="text-xs text-rose-600">{errorMsg}</p>
          <button
            type="button"
            onClick={handleRetry}
            className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="p-10 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-3">
          <FileOutput className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
          <div className="text-sm font-medium text-[var(--text-main)]">
            No vendor credits yet
          </div>
          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
            Create a vendor credit when returning purchased items to a vendor or
            receiving a credit adjustment against a purchase bill.
          </p>
          {canWrite && (
            <Link
              href="/accounting/vendor-credits/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Vendor Credit</span>
            </Link>
          )}
        </div>
      ) : (
        <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2.5 px-4">Number</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Vendor</th>
                  <th className="py-2.5 px-4">Linked Bill</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  <th className="py-2.5 px-4 text-right">Balance</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/60 text-xs">
                {rows.map((vc) => {
                  const badge = STATUS_BADGE[vc.status] ?? STATUS_BADGE.draft;
                  return (
                    <tr
                      key={vc.id}
                      className="hover:bg-[var(--bg-elevated)]/40 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-semibold">
                        <Link
                          href={`/accounting/vendor-credits/${vc.id}`}
                          className="text-[#6B5B7B] hover:underline"
                        >
                          {vc.vendor_credit_number}
                        </Link>
                        {vc.vendor_reference && (
                          <div className="text-[10px] text-[var(--text-muted)] font-normal">
                            Ref: {vc.vendor_reference}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                        {formatIsoDate(vc.vendor_credit_date)}
                      </td>
                      <td className="py-3 px-4 font-medium text-[var(--text-main)]">
                        {vc.contact_name || "—"}
                      </td>
                      <td className="py-3 px-4 font-mono">
                        {vc.bill_id && vc.bill_number ? (
                          <Link
                            href={`/accounting/bills/${vc.bill_id}`}
                            className="text-[#6B5B7B] hover:underline inline-flex items-center gap-1"
                          >
                            <span>{vc.bill_number}</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[var(--text-main)]">
                        {formatINR(vc.total)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-[var(--text-main)]">
                        {formatINR(vc.balance)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-[2px] border text-[10px] font-mono uppercase tracking-wider ${badge.cls}`}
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
            <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--border-subtle)] text-xs">
              <span className="text-[var(--text-muted)] font-mono">
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => Math.max(1, p - 1));
                  }}
                  className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => Math.min(totalPages, p + 1));
                  }}
                  className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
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
