"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ClipboardList,
  ExternalLink,
  Plus,
  Search,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { formatINR, formatIsoDate } from "@/components/accounting/format";
import { toPaise, fromPaiseNumber } from "@/lib/accounting/money";

type EstimateStatus = "draft" | "sent" | "accepted" | "declined" | "invoiced";

interface EstimateRow {
  id: string;
  estimate_number: string;
  contact_id: string;
  contact_name: string | null;
  status: EstimateStatus;
  estimate_date: string;
  valid_until: string | null;
  subject: string | null;
  total: string;
  is_expired: boolean;
  converted_invoice_id: string | null;
  converted_invoice_number: string | null;
}

interface EstimateSummary {
  by_status: Record<string, { count: number; total: string }>;
  open_sent_total: string;
  expired_count: number;
  acceptance_rate: string;
}

function EstimateStatusBadge({
  status,
  isExpired,
}: {
  status: EstimateStatus;
  isExpired: boolean;
}) {
  const styles: Record<EstimateStatus, string> = {
    draft: "bg-[var(--bg-elevated)] text-[var(--text-muted)] border-[var(--border-subtle)]",
    sent: "bg-[#6B5B7B]/15 text-[#6B5B7B] border-[#6B5B7B]/30",
    accepted: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
    declined: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30",
    invoiced: "bg-[#F2C14E]/25 text-[#8A6510] dark:text-[#F2C14E] border-[#F2C14E]/40",
  };
  return (
    <span className="inline-flex items-center gap-1">
      <span
        className={`px-2 py-0.5 text-[11px] font-medium rounded-[2px] border capitalize ${styles[status]}`}
      >
        {status}
      </span>
      {isExpired && (
        <span className="px-2 py-0.5 text-[11px] font-medium rounded-[2px] border bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30">
          Expired
        </span>
      )}
    </span>
  );
}

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "accepted", label: "Accepted" },
  { value: "declined", label: "Declined" },
  { value: "invoiced", label: "Invoiced" },
];

const EXPIRED_OPTIONS = [
  { value: "", label: "All Validity" },
  { value: "true", label: "Expired Only" },
  { value: "false", label: "Not Expired" },
];

export function EstimatesManager() {
  const router = useRouter();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canWrite = role === "owner" || role === "accountant";
  const toast = useToast();

  const [estimates, setEstimates] = useState<EstimateRow[]>([]);
  const [summary, setSummary] = useState<EstimateSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState("");
  const [expiredFilter, setExpiredFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    let active = true;
    async function run() {
      try {
        const qs = new URLSearchParams();
        qs.set("page", String(page));
        if (statusFilter) qs.set("status", statusFilter);
        if (expiredFilter) qs.set("expired", expiredFilter);
        if (search.trim()) qs.set("q", search.trim());

        const [listRes, sumRes] = await Promise.all([
          fetch(`/api/accounting/estimates?${qs.toString()}`),
          fetch("/api/accounting/estimates/summary"),
        ]);
        if (!active) return;
        if (listRes.status === 401 || sumRes.status === 401) {
          router.push("/login");
          return;
        }
        const listData = (await listRes.json()) as {
          success?: boolean;
          estimates?: EstimateRow[];
          pagination?: { totalPages: number };
          error?: string;
        };
        const sumData = (await sumRes.json()) as {
          success?: boolean;
          summary?: EstimateSummary;
        };
        if (!active) return;
        if (!listRes.ok || !listData.success) {
          setError(listData.error || "Failed to load estimates");
          setLoading(false);
          return;
        }
        setEstimates(listData.estimates || []);
        setTotalPages(Math.max(1, listData.pagination?.totalPages || 1));
        if (sumRes.ok && sumData.success && sumData.summary) {
          setSummary(sumData.summary);
        }
      } catch {
        if (active) {
          setError("Unable to reach server");
          toast.show({ title: "Unable to load estimates", variant: "error" });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void run();
    return () => {
      active = false;
    };
  }, [page, statusFilter, expiredFilter, search, router, toast]);

  return (
    <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-main)]">
            Estimates
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Create sales quotes and convert accepted estimates into invoices
          </p>
        </div>
        {canWrite && (
          <Link
            href="/accounting/estimates/new"
            className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs inline-flex items-center gap-1.5 min-h-[40px]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Estimate</span>
          </Link>
        )}
      </div>

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="text-[11px] text-[var(--text-muted)]">Open (Sent) Value</div>
            <div className="text-base font-mono font-semibold text-[var(--text-main)] mt-0.5">
              {formatINR(fromPaiseNumber(toPaise(summary.open_sent_total)))}
            </div>
            <div className="text-[11px] text-[var(--text-faint)] mt-0.5">
              {summary.by_status.sent?.count ?? 0} sent
            </div>
          </div>
          <div className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="text-[11px] text-[var(--text-muted)]">Accepted</div>
            <div className="text-base font-mono font-semibold text-emerald-600 mt-0.5">
              {formatINR(fromPaiseNumber(toPaise(summary.by_status.accepted?.total ?? "0")))}
            </div>
            <div className="text-[11px] text-[var(--text-faint)] mt-0.5">
              {summary.by_status.accepted?.count ?? 0} ready to invoice
            </div>
          </div>
          <div className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="text-[11px] text-[var(--text-muted)]">Acceptance Rate</div>
            <div className="text-base font-mono font-semibold text-[var(--text-main)] mt-0.5">
              {summary.acceptance_rate === "-" ? "-" : `${summary.acceptance_rate}%`}
            </div>
            <div className="text-[11px] text-[var(--text-faint)] mt-0.5">
              {summary.by_status.invoiced?.count ?? 0} invoiced
            </div>
          </div>
          <div className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="text-[11px] text-[var(--text-muted)]">Expired</div>
            <div className="text-base font-mono font-semibold text-amber-600 mt-0.5">
              {summary.expired_count}
            </div>
            <div className="text-[11px] text-[var(--text-faint)] mt-0.5">
              {summary.by_status.draft?.count ?? 0} drafts total
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search number, customer, subject, reference..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[38px]"
          />
        </div>
        <div className="w-40">
          <AccountingSelect
            ariaLabel="Filter by status"
            value={statusFilter}
            options={STATUS_OPTIONS}
            onChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
          />
        </div>
        <div className="w-40">
          <AccountingSelect
            ariaLabel="Filter by expired"
            value={expiredFilter}
            options={EXPIRED_OPTIONS}
            onChange={(v) => {
              setExpiredFilter(v);
              setPage(1);
            }}
          />
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-xs text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[2px] bg-[var(--bg-surface)]">
          Loading estimates...
        </div>
      ) : error ? (
        <div className="p-6 text-center text-xs text-rose-600 border border-rose-500/30 rounded-[2px] bg-rose-500/5">
          {error}
        </div>
      ) : estimates.length === 0 ? (
        <div className="p-10 text-center border border-[var(--border-subtle)] rounded-[2px] bg-[var(--bg-surface)] space-y-2">
          <ClipboardList className="w-8 h-8 text-[var(--text-faint)] mx-auto" />
          <div className="text-sm font-medium text-[var(--text-main)]">
            No estimates found
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Create an estimate to share a quote with a customer without affecting your books.
          </p>
        </div>
      ) : (
        <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <tr>
                  <th className="text-left px-3 py-2.5 font-medium">Number</th>
                  <th className="text-left px-3 py-2.5 font-medium">Customer</th>
                  <th className="text-left px-3 py-2.5 font-medium">Date</th>
                  <th className="text-left px-3 py-2.5 font-medium">Valid Until</th>
                  <th className="text-right px-3 py-2.5 font-medium">Total</th>
                  <th className="text-left px-3 py-2.5 font-medium">Status</th>
                  <th className="text-left px-3 py-2.5 font-medium">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {estimates.map((est) => (
                  <tr
                    key={est.id}
                    className="hover:bg-[var(--bg-elevated)]/40 transition-colors"
                  >
                    <td className="px-3 py-2.5 font-mono font-medium">
                      <Link
                        href={`/accounting/estimates/${est.id}`}
                        className="text-[#6B5B7B] hover:underline"
                      >
                        {est.estimate_number}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-[var(--text-main)]">
                      {est.contact_name || "—"}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--text-muted)]">
                      {formatIsoDate(est.estimate_date)}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--text-muted)]">
                      {est.valid_until ? formatIsoDate(est.valid_until) : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-medium text-[var(--text-main)]">
                      {formatINR(fromPaiseNumber(toPaise(est.total)))}
                    </td>
                    <td className="px-3 py-2.5">
                      <EstimateStatusBadge
                        status={est.status}
                        isExpired={est.is_expired}
                      />
                    </td>
                    <td className="px-3 py-2.5 font-mono">
                      {est.converted_invoice_id ? (
                        <Link
                          href={`/accounting/invoices/${est.converted_invoice_id}`}
                          className="text-[#6B5B7B] hover:underline inline-flex items-center gap-1"
                        >
                          <span>{est.converted_invoice_number || "View"}</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      ) : (
                        <span className="text-[var(--text-faint)]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="px-3 py-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
