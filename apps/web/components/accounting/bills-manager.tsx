"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Ban,
  CheckCircle2,
  Edit3,
  FileCheck2,
  IndianRupee,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { DeleteConfirmModal } from "@/components/accounting/accounting-ui";
import { formatINR, formatIsoDate } from "@/components/accounting/format";
import {
  RecordPaymentModal,
  type PaymentModalPreset,
} from "@/components/accounting/payment-modal";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";

export type BillStatus =
  | "draft"
  | "open"
  | "partially_paid"
  | "paid"
  | "cancelled";

type StatusFilter = "all" | BillStatus | "overdue";

interface AccountingBillRow {
  id: string;
  contact_id: string;
  contact_name: string | null;
  bill_number: string;
  internal_number: string;
  status: BillStatus;
  bill_date: string;
  due_date: string | null;
  total: number;
  amount_paid: number;
  amount_due?: number;
  overdue?: boolean;
}

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "open", label: "Open" },
  { value: "partially_paid", label: "Partially Paid" },
  { value: "paid", label: "Paid" },
  { value: "overdue", label: "Overdue" },
  { value: "cancelled", label: "Cancelled" },
];

export function BillStatusBadge({
  status,
  overdue,
}: {
  status: BillStatus;
  overdue?: boolean;
}) {
  if (overdue) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] text-[10px] uppercase font-mono font-semibold tracking-wider bg-rose-500/15 text-rose-600">
        Overdue
      </span>
    );
  }
  const styles: Record<BillStatus, string> = {
    draft: "bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)]",
    open: "bg-[#6B5B7B]/15 text-[#6B5B7B]",
    partially_paid: "bg-[#F2C14E]/20 text-[#28282E] dark:text-[#F2C14E]",
    paid: "bg-emerald-500/15 text-emerald-600",
    cancelled: "bg-rose-500/10 text-rose-600",
  };
  const label: Record<BillStatus, string> = {
    draft: "Draft",
    open: "Open",
    partially_paid: "Partially Paid",
    paid: "Paid",
    cancelled: "Cancelled",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-[2px] text-[10px] uppercase font-mono font-semibold tracking-wider ${styles[status]}`}
    >
      {label[status]}
    </span>
  );
}

export function BillsManager() {
  const router = useRouter();
  const toast = useToast();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canWrite = role === "owner" || role === "accountant";
  const canDelete = role === "owner";

  const [bills, setBills] = useState<AccountingBillRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  const [cancelTarget, setCancelTarget] = useState<AccountingBillRow | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AccountingBillRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [markingOpenId, setMarkingOpenId] = useState<string | null>(null);
  const [paymentPreset, setPaymentPreset] = useState<PaymentModalPreset | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const reloadBills = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: "20",
      });
      if (statusFilter !== "all") qs.set("status", statusFilter);
      if (debouncedSearch) qs.set("q", debouncedSearch);

      const res = await fetch(`/api/accounting/bills?${qs.toString()}`);
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/bills");
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to load bills", variant: "error" });
        return;
      }
      setBills(data.bills || []);
      if (data.pagination) setPagination(data.pagination);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, page, router, statusFilter, toast]);

  useEffect(() => {
    const t = setTimeout(() => void reloadBills(), 0);
    return () => clearTimeout(t);
  }, [reloadBills]);

  const handleMarkOpen = async (e: React.MouseEvent, bill: AccountingBillRow) => {
    e.stopPropagation();
    if (!canWrite || markingOpenId) return;
    setMarkingOpenId(bill.id);
    try {
      const res = await fetch(`/api/accounting/bills/${bill.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "open" }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to open bill", variant: "error" });
        return;
      }
      toast.show({ title: `Bill ${bill.bill_number} opened`, variant: "success" });
      await reloadBills();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setMarkingOpenId(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget || cancelling) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/accounting/bills/${cancelTarget.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to cancel bill", variant: "error" });
        setCancelling(false);
        return;
      }
      toast.show({ title: `Bill ${cancelTarget.bill_number} cancelled`, variant: "success" });
      setCancelTarget(null);
      setCancelling(false);
      await reloadBills();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setCancelling(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/accounting/bills/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to delete bill", variant: "error" });
        setDeleting(false);
        return;
      }
      toast.show({ title: `Bill ${deleteTarget.bill_number} deleted`, variant: "success" });
      setDeleteTarget(null);
      setDeleting(false);
      await reloadBills();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setDeleting(false);
    }
  };

  return (
    <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
            Purchase Bills
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Record vendor bills, claim input GST, receive stock, and track vendor payables.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:flex-initial sm:w-64">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search bill # or vendor..."
              className="w-full pl-8 pr-8 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {canWrite && (
            <Link
              href="/accounting/bills/new"
              className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 min-h-[40px]"
            >
              <Plus className="w-4 h-4" />
              <span>New Bill</span>
            </Link>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="inline-flex p-0.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.value;
            return (
              <button
                key={f.value}
                type="button"
                onClick={() => {
                  setStatusFilter(f.value);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs rounded-[2px] transition-all duration-150 cursor-pointer whitespace-nowrap min-h-[34px] ${
                  active
                    ? "bg-[#6B5B7B] text-white shadow-xs font-semibold"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)] font-medium"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-12 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
          ))}
        </div>
      ) : bills.length === 0 ? (
        <div className="p-10 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-4">
          <div className="w-10 h-10 mx-auto rounded-[2px] bg-[#6B5B7B]/10 border border-[#6B5B7B]/20 text-[#6B5B7B] flex items-center justify-center">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[var(--text-main)]">
              No purchase bills found
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {debouncedSearch || statusFilter !== "all"
                ? "Try adjusting your search or status filter."
                : "Record your first vendor bill to track payables and stock."}
            </p>
          </div>
          {canWrite && !debouncedSearch && statusFilter === "all" && (
            <Link
              href="/accounting/bills/new"
              className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>New Bill</span>
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="hidden md:block rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Bill #</th>
                  <th className="py-3 px-4">Vendor</th>
                  <th className="py-3 px-4">Bill Date</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Amount Due</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {bills.map((bill) => {
                  const balanceDue =
                    bill.amount_due !== undefined
                      ? bill.amount_due
                      : fromPaiseNumber(
                          Math.max(0, toPaise(bill.total) - toPaise(bill.amount_paid))
                        );
                  const canEdit =
                    canWrite && (bill.status === "draft" || bill.status === "open");
                  const canPay =
                    canWrite &&
                    (bill.status === "open" || bill.status === "partially_paid") &&
                    balanceDue > 0;

                  return (
                    <tr
                      key={bill.id}
                      onClick={() => router.push(`/accounting/bills/${bill.id}`)}
                      className="hover:bg-[var(--bg-elevated)]/50 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <div className="font-mono font-semibold text-[#6B5B7B]">
                          {bill.bill_number}
                        </div>
                        <div className="font-mono text-[10px] text-[var(--text-muted)]">
                          {bill.internal_number}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-medium text-[var(--text-main)]">
                        {bill.contact_name || "—"}
                      </td>
                      <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                        {formatIsoDate(bill.bill_date)}
                      </td>
                      <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                        {formatIsoDate(bill.due_date)}
                      </td>
                      <td className="py-3 px-4 font-mono text-right text-[var(--text-main)]">
                        {formatINR(bill.total)}
                      </td>
                      <td
                        className={`py-3 px-4 font-mono text-right font-semibold ${
                          balanceDue > 0 ? "text-rose-600" : "text-emerald-600"
                        }`}
                      >
                        {formatINR(balanceDue)}
                      </td>
                      <td className="py-3 px-4">
                        <BillStatusBadge status={bill.status} overdue={bill.overdue} />
                      </td>
                      <td
                        className="py-3 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {canWrite && bill.status === "draft" && (
                            <button
                              type="button"
                              disabled={markingOpenId === bill.id}
                              onClick={(e) => void handleMarkOpen(e, bill)}
                              className="px-2 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Mark as Open"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Open</span>
                            </button>
                          )}
                          {canPay && (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentPreset({
                                  direction: "paid",
                                  contact_id: bill.contact_id,
                                  bill_id: bill.id,
                                  amount: balanceDue,
                                });
                                setPaymentModalOpen(true);
                              }}
                              className="px-2 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                              title="Record Payment"
                            >
                              <IndianRupee className="w-3 h-3 text-emerald-600" />
                              <span>Pay</span>
                            </button>
                          )}
                          {canEdit && (
                            <Link
                              href={`/accounting/bills/${bill.id}/edit`}
                              className="p-2 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B]"
                              title="Edit bill"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </Link>
                          )}
                          {canWrite && bill.status === "open" && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(bill)}
                              className="p-2 rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 cursor-pointer"
                              title="Cancel bill"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(bill)}
                              className="p-2 rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 cursor-pointer"
                              title="Delete bill"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-3">
            {bills.map((bill) => {
              const balanceDue =
                bill.amount_due !== undefined
                  ? bill.amount_due
                  : fromPaiseNumber(
                      Math.max(0, toPaise(bill.total) - toPaise(bill.amount_paid))
                    );
              return (
                <div
                  key={bill.id}
                  onClick={() => router.push(`/accounting/bills/${bill.id}`)}
                  className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-mono font-semibold text-[#6B5B7B]">
                        {bill.bill_number}
                      </p>
                      <p className="text-xs text-[var(--text-main)]">
                        {bill.contact_name || "—"}
                      </p>
                    </div>
                    <BillStatusBadge status={bill.status} overdue={bill.overdue} />
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono pt-2 border-t border-[var(--border-subtle)]">
                    <span className="text-[var(--text-muted)]">
                      {formatIsoDate(bill.bill_date)}
                    </span>
                    <span className="font-semibold text-[var(--text-main)]">
                      Total {formatINR(bill.total)} · Due {formatINR(balanceDue)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} bills)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <DeleteConfirmModal
        open={Boolean(cancelTarget)}
        title="Cancel bill?"
        description={`Cancel bill "${cancelTarget?.bill_number || ""}"? This reverses its ledger posting and stock movements.`}
        deleting={cancelling}
        confirmLabel="Cancel Bill"
        onCancel={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />

      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete bill?"
        description={`Delete bill "${deleteTarget?.bill_number || ""}"?`}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <RecordPaymentModal
        open={paymentModalOpen}
        preset={paymentPreset}
        onClose={() => {
          setPaymentModalOpen(false);
          setPaymentPreset(null);
        }}
        onSaved={() => {
          setPaymentModalOpen(false);
          setPaymentPreset(null);
          void reloadBills();
        }}
      />
    </main>
  );
}
