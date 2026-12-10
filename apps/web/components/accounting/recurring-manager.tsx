"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { AlertTriangle, Plus, Repeat, Search } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { formatIsoDate } from "@/components/accounting/format";

interface RecurringProfileRow {
  id: string;
  kind: "invoice" | "expense";
  name: string;
  status: "active" | "paused" | "completed";
  frequency_label: string;
  next_run_date: string | null;
  last_error: string | null;
  occurrences_created: number;
  contact_name: string | null;
}

const KIND_OPTIONS = [
  { value: "", label: "All Kinds" },
  { value: "invoice", label: "Invoices" },
  { value: "expense", label: "Expenses" },
];

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
  { value: "completed", label: "Completed" },
];

export function RecurringManager() {
  const router = useRouter();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canWrite = role === "owner" || role === "accountant";
  const toast = useToast();

  const [profiles, setProfiles] = useState<RecurringProfileRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    let active = true;
    async function run() {
      try {
        const qs = new URLSearchParams();
        qs.set("page", String(page));
        if (kindFilter) qs.set("kind", kindFilter);
        if (statusFilter) qs.set("status", statusFilter);
        if (search.trim()) qs.set("q", search.trim());

        const res = await fetch(`/api/accounting/recurring?${qs.toString()}`);
        if (!active) return;
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        const data = (await res.json()) as {
          success?: boolean;
          profiles?: RecurringProfileRow[];
          pagination?: { totalPages: number };
          error?: string;
        };
        if (!res.ok || !data.success) {
          setError(data.error || "Failed to load recurring profiles");
          setLoading(false);
          return;
        }
        setProfiles(data.profiles || []);
        setTotalPages(Math.max(1, data.pagination?.totalPages || 1));
        setError(null);
      } catch {
        if (active) {
          setError("Unable to reach server");
          toast.show({ title: "Unable to load recurring profiles", variant: "error" });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void run();
    return () => {
      active = false;
    };
  }, [page, kindFilter, statusFilter, search, router, toast]);

  const statusStyles: Record<string, string> = {
    active: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
    paused: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30",
    completed: "bg-[var(--bg-elevated)] text-[var(--text-muted)] border-[var(--border-subtle)]",
  };

  return (
    <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-main)]">
            Recurring Profiles
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Automate repeating invoices and expenses on a schedule
          </p>
        </div>
        {canWrite && (
          <Link
            href="/accounting/recurring/new"
            className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs inline-flex items-center gap-1.5 min-h-[40px]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Recurring Profile</span>
          </Link>
        )}
      </div>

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
            placeholder="Search profile name or customer/vendor..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[38px]"
          />
        </div>
        <div className="w-36">
          <AccountingSelect
            ariaLabel="Filter by kind"
            value={kindFilter}
            options={KIND_OPTIONS}
            onChange={(v) => {
              setKindFilter(v);
              setPage(1);
            }}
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
      </div>

      {loading ? (
        <div className="p-8 text-center text-xs text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[2px] bg-[var(--bg-surface)]">
          Loading recurring profiles...
        </div>
      ) : error ? (
        <div className="p-6 text-center text-xs text-rose-600 border border-rose-500/30 rounded-[2px] bg-rose-500/5">
          {error}
        </div>
      ) : profiles.length === 0 ? (
        <div className="p-10 text-center border border-[var(--border-subtle)] rounded-[2px] bg-[var(--bg-surface)] space-y-2">
          <Repeat className="w-8 h-8 text-[var(--text-faint)] mx-auto" />
          <div className="text-sm font-medium text-[var(--text-main)]">
            No recurring profiles yet
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Create a recurring invoice or expense schedule to automate regular billing.
          </p>
        </div>
      ) : (
        <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <tr>
                  <th className="text-left px-3 py-2.5 font-medium">Name</th>
                  <th className="text-left px-3 py-2.5 font-medium">Kind</th>
                  <th className="text-left px-3 py-2.5 font-medium">Customer / Vendor</th>
                  <th className="text-left px-3 py-2.5 font-medium">Frequency</th>
                  <th className="text-left px-3 py-2.5 font-medium">Next Run</th>
                  <th className="text-right px-3 py-2.5 font-medium">Created</th>
                  <th className="text-left px-3 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {profiles.map((p) => (
                  <tr key={p.id} className="hover:bg-[var(--bg-elevated)]/40">
                    <td className="px-3 py-2.5 font-medium">
                      <Link
                        href={`/accounting/recurring/${p.id}`}
                        className="text-[#6B5B7B] hover:underline"
                      >
                        {p.name}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="px-2 py-0.5 text-[11px] font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] capitalize">
                        {p.kind}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-[var(--text-main)]">
                      {p.contact_name || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-[var(--text-muted)]">
                      {p.frequency_label}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--text-muted)]">
                      {p.next_run_date ? formatIsoDate(p.next_run_date) : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {p.occurrences_created}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 text-[11px] font-medium rounded-[2px] border capitalize ${
                            statusStyles[p.status] || statusStyles.completed
                          }`}
                        >
                          {p.status}
                        </span>
                        {p.last_error && (
                          <span
                            title={p.last_error}
                            className="px-1.5 py-0.5 text-[10px] font-medium rounded-[2px] border bg-rose-500/15 text-rose-600 border-rose-500/30 inline-flex items-center gap-1"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            <span>Error</span>
                          </span>
                        )}
                      </div>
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
