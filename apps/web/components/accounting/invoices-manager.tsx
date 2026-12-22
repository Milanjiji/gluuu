"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";
import {
  Ban,
  Edit3,
  FileText,
  IndianRupee,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import {
  AccountingSelect,
  DeleteConfirmModal,
  InvoiceStatusBadge,
  type InvoiceStatus,
} from "@/components/accounting/accounting-ui";
import {
  formatINR,
  formatIsoDate,
  isInvoiceOverdue,
  localTodayIso,
} from "@/components/accounting/format";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";

type StatusFilter = "all" | InvoiceStatus | "overdue";

interface AccountingInvoiceRow {
  id: string;
  contact_id: string;
  contact_name: string | null;
  invoice_number: string;
  status: InvoiceStatus;
  issue_date: string;
  due_date: string | null;
  total: number;
  amount_paid: number;
}

interface PaginationState {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "partially_paid", label: "Partially Paid" },
  { value: "paid", label: "Paid" },
  { value: "overdue", label: "Overdue" },
  { value: "cancelled", label: "Cancelled" },
];

export function InvoicesManager() {
  const router = useRouter();
  const toast = useToast();
  const { role } = useActiveBusinessRole();
  const canWrite = role === "owner" || role === "accountant";
  const canDelete = role === "owner";

  const [invoices, setInvoices] = useState<AccountingInvoiceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationState>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  // Action modals
  const [cancelTarget, setCancelTarget] = useState<AccountingInvoiceRow | null>(
    null
  );
  const [cancelling, setCancelling] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AccountingInvoiceRow | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const [markingSentId, setMarkingSentId] = useState<string | null>(null);
  const [payTarget, setPayTarget] = useState<AccountingInvoiceRow | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(localTodayIso());
  const [payMethod, setPayMethod] = useState("upi");
  const [payRef, setPayRef] = useState("");
  const [recordingPay, setRecordingPay] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const reloadInvoices = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        page: String(statusFilter === "overdue" ? 1 : page),
        limit: statusFilter === "overdue" ? "100" : "20",
      });
      if (statusFilter !== "all" && statusFilter !== "overdue") {
        qs.set("status", statusFilter);
      }
      if (debouncedSearch) qs.set("search", debouncedSearch);

      const res = await fetch(`/api/accounting/invoices?${qs.toString()}`);
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/invoices");
        return;
      }
      const data = (await res.json()) as {
        success?: boolean;
        invoices?: AccountingInvoiceRow[];
        pagination?: PaginationState;
        error?: string;
      };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to load invoices",
          variant: "error",
        });
        return;
      }
      const raw = data.invoices || [];
      if (statusFilter === "overdue") {
        const filtered = raw.filter((inv) =>
          isInvoiceOverdue(inv.status, inv.due_date)
        );
        setInvoices(filtered);
        setPagination({
          page: 1,
          limit: 20,
          total: filtered.length,
          totalPages: 1,
        });
      } else {
        setInvoices(raw);
        if (data.pagination) setPagination(data.pagination);
      }
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, debouncedSearch, page, router, toast]);

  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams({
      page: String(statusFilter === "overdue" ? 1 : page),
      limit: statusFilter === "overdue" ? "100" : "20",
    });
    if (statusFilter !== "all" && statusFilter !== "overdue") {
      qs.set("status", statusFilter);
    }
    if (debouncedSearch) qs.set("search", debouncedSearch);

    fetch(`/api/accounting/invoices?${qs.toString()}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login?callbackUrl=/accounting/invoices");
          return;
        }
        const data = (await res.json()) as {
          success?: boolean;
          invoices?: AccountingInvoiceRow[];
          pagination?: PaginationState;
          error?: string;
        };
        if (!res.ok || !data.success) {
          toast.show({
            title: data.error || "Failed to load invoices",
            variant: "error",
          });
          return;
        }
        const raw = data.invoices || [];
        if (statusFilter === "overdue") {
          const filtered = raw.filter((inv) =>
            isInvoiceOverdue(inv.status, inv.due_date)
          );
          setInvoices(filtered);
          setPagination({
            page: 1,
            limit: 20,
            total: filtered.length,
            totalPages: 1,
          });
        } else {
          setInvoices(raw);
          if (data.pagination) setPagination(data.pagination);
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        toast.show({ title: "Unable to reach server", variant: "error" });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [statusFilter, debouncedSearch, page, router, toast]);

  const handleMarkAsSent = async (
    e: React.MouseEvent,
    inv: AccountingInvoiceRow
  ) => {
    e.stopPropagation();
    if (markingSentId) return;
    setMarkingSentId(inv.id);
    try {
      const res = await fetch(`/api/accounting/invoices/${inv.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "sent" }),
      });
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/invoices");
        return;
      }
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to mark invoice as sent",
          variant: "error",
        });
        return;
      }
      toast.show({
        title: `${inv.invoice_number} marked as sent`,
        variant: "success",
      });
      await reloadInvoices();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setMarkingSentId(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget || cancelling) return;
    setCancelling(true);
    try {
      const res = await fetch(
        `/api/accounting/invoices/${cancelTarget.id}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "cancelled" }),
        }
      );
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/invoices");
        return;
      }
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to cancel invoice",
          variant: "error",
        });
        setCancelling(false);
        return;
      }
      toast.show({
        title: `${cancelTarget.invoice_number} cancelled`,
        variant: "success",
      });
      setCancelTarget(null);
      setCancelling(false);
      await reloadInvoices();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setCancelling(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/accounting/invoices/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/invoices");
        return;
      }
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to delete invoice",
          variant: "error",
        });
        setDeleting(false);
        return;
      }
      toast.show({ title: "Invoice deleted", variant: "success" });
      setDeleteTarget(null);
      setDeleting(false);
      await reloadInvoices();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setDeleting(false);
    }
  };

  const openQuickPay = (e: React.MouseEvent, inv: AccountingInvoiceRow) => {
    e.stopPropagation();
    const due = fromPaiseNumber(Math.max(0, toPaise(inv.total) - toPaise(inv.amount_paid)));
    setPayTarget(inv);
    setPayAmount(due > 0 ? String(due) : "");
    setPayDate(localTodayIso());
    setPayMethod("upi");
    setPayRef("");
  };

  const handleQuickPaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget || recordingPay) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.show({ title: "Enter a payment amount greater than 0", variant: "error" });
      return;
    }
    setRecordingPay(true);
    try {
      const res = await fetch("/api/accounting/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "received",
          contact_id: payTarget.contact_id,
          invoice_id: payTarget.id,
          amount: amt,
          payment_date: payDate,
          method: payMethod,
          reference: payRef.trim() || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Could not record payment", variant: "error" });
        return;
      }
      toast.show({ title: `Payment recorded for ${payTarget.invoice_number}`, variant: "success" });
      setPayTarget(null);
      await reloadInvoices();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setRecordingPay(false);
    }
  };

  return (
    <main className="max-w-7xl w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
              Invoices
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Create GST-compliant invoices, track payments, and export PDFs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Search Input */}
            <div className="relative flex-1 sm:flex-initial sm:w-64">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search invoice # or customer..."
                className="w-full pl-8 pr-8 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B] transition-colors"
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
                href="/accounting/invoices/new"
                className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 min-h-[40px]"
              >
                <Plus className="w-4 h-4" />
                <span>New Invoice</span>
              </Link>
            )}
          </div>
        </div>

        {/* Status Segmented Filter */}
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
                  className={`px-2.5 py-1.5 text-xs rounded-[2px] transition-all duration-150 cursor-pointer whitespace-nowrap min-h-[34px] ${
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
      </div>

      {/* Content */}
      {loading ? (
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-11 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse"
            />
          ))}
        </div>
      ) : invoices.length === 0 ? (
        <div className="p-10 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-4">
          <div className="w-10 h-10 mx-auto rounded-[2px] bg-[#6B5B7B]/10 border border-[#6B5B7B]/20 text-[#6B5B7B] flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[var(--text-main)]">
              No invoices yet
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {debouncedSearch || statusFilter !== "all"
                ? "Try adjusting your search or status filter."
                : "Create your first GST invoice to start billing customers."}
            </p>
          </div>
          {!debouncedSearch && statusFilter === "all" && (
            <Link
              href="/accounting/invoices/new"
              className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>New Invoice</span>
            </Link>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Issue Date</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Amount Paid</th>
                  <th className="py-3 px-4 text-right">Balance Due</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {invoices.map((inv) => {
                  const balanceDue = fromPaiseNumber(
                    Math.max(0, toPaise(inv.total) - toPaise(inv.amount_paid))
                  );
                  const canEdit =
                    canWrite &&
                    (inv.status === "draft" || inv.status === "cancelled");
                  const canSend = canWrite && inv.status === "draft";
                  const canCancel = canWrite && inv.status !== "cancelled";

                  return (
                    <tr
                      key={inv.id}
                      onClick={() =>
                        router.push(`/accounting/invoices/${inv.id}`)
                      }
                      className="hover:bg-[var(--bg-elevated)]/50 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-[#6B5B7B]">
                        {inv.invoice_number}
                      </td>
                      <td className="py-3 px-4 font-medium text-[var(--text-main)]">
                        {inv.contact_name || "—"}
                      </td>
                      <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                        {formatIsoDate(inv.issue_date)}
                      </td>
                      <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                        {formatIsoDate(inv.due_date)}
                      </td>
                      <td className="py-3 px-4 font-mono text-right text-[var(--text-main)]">
                        {formatINR(inv.total)}
                      </td>
                      <td className="py-3 px-4 font-mono text-right text-[var(--text-muted)]">
                        {formatINR(inv.amount_paid)}
                      </td>
                      <td
                        className={`py-3 px-4 font-mono text-right font-semibold ${
                          balanceDue > 0 ? "text-rose-600" : "text-emerald-600"
                        }`}
                      >
                        {formatINR(balanceDue)}
                      </td>
                      <td className="py-3 px-4">
                        <InvoiceStatusBadge
                          status={inv.status}
                          dueDate={inv.due_date}
                        />
                      </td>
                      <td
                        className="py-3 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {canWrite &&
                            (inv.status === "sent" || inv.status === "partially_paid") &&
                            balanceDue > 0 && (
                              <button
                                type="button"
                                onClick={(e) => openQuickPay(e, inv)}
                                className="px-2 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                title="Record Payment"
                              >
                                <IndianRupee className="w-3 h-3" />
                                <span>Record Payment</span>
                              </button>
                            )}
                          {canSend && (
                            <button
                              type="button"
                              disabled={markingSentId === inv.id}
                              onClick={(e) => handleMarkAsSent(e, inv)}
                              className="px-2 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                              title="Mark as Sent"
                            >
                              <Send className="w-3 h-3" />
                              <span>Send</span>
                            </button>
                          )}
                          {canEdit && (
                            <Link
                              href={`/accounting/invoices/${inv.id}/edit`}
                              className="p-2 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors"
                              title="Edit invoice"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </Link>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(inv)}
                              className="p-2 rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 transition-colors cursor-pointer"
                              title="Cancel invoice"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(inv)}
                              className="p-2 rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 transition-colors cursor-pointer"
                              title="Delete invoice"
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

          {/* Mobile Card List */}
          <div className="md:hidden space-y-3">
            {invoices.map((inv) => {
              const balanceDue = fromPaiseNumber(
                Math.max(0, toPaise(inv.total) - toPaise(inv.amount_paid))
              );
              const canEdit =
                canWrite &&
                (inv.status === "draft" || inv.status === "cancelled");

              return (
                <div
                  key={inv.id}
                  onClick={() => router.push(`/accounting/invoices/${inv.id}`)}
                  className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] transition-colors duration-150 space-y-3 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-mono font-semibold text-[#6B5B7B]">
                        {inv.invoice_number}
                      </p>
                      <p className="text-xs font-medium text-[var(--text-main)] mt-0.5">
                        {inv.contact_name || "—"}
                      </p>
                    </div>
                    <InvoiceStatusBadge
                      status={inv.status}
                      dueDate={inv.due_date}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-[var(--border-subtle)]">
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)] block">
                        Total
                      </span>
                      <span className="font-mono text-[var(--text-main)]">
                        {formatINR(inv.total)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)] block">
                        Balance Due
                      </span>
                      <span
                        className={`font-mono font-semibold ${
                          balanceDue > 0 ? "text-rose-600" : "text-emerald-600"
                        }`}
                      >
                        {formatINR(balanceDue)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)] block">
                        Issue Date
                      </span>
                      <span className="font-mono text-[var(--text-main)]">
                        {formatIsoDate(inv.issue_date)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-muted)] block">
                        Due Date
                      </span>
                      <span className="font-mono text-[var(--text-main)]">
                        {formatIsoDate(inv.due_date)}
                      </span>
                    </div>
                  </div>

                  <div
                    className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {inv.status === "draft" && (
                      <button
                        type="button"
                        disabled={markingSentId === inv.id}
                        onClick={(e) => handleMarkAsSent(e, inv)}
                        className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-3 h-3" />
                        <span>Mark Sent</span>
                      </button>
                    )}
                    {canEdit && (
                      <Link
                        href={`/accounting/invoices/${inv.id}/edit`}
                        className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(inv)}
                      className="px-2.5 py-1.5 rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Footer */}
          {pagination.totalPages > 1 && (
            <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
              <div>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </div>
              <div className="flex items-center gap-1 font-mono">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  Prev
                </button>
                <span className="px-2.5 py-1.5 bg-[#6B5B7B] text-white rounded-[2px]">
                  {pagination.page}
                </span>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(pagination.totalPages, p + 1))
                  }
                  className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Cancel Confirm Modal */}
      <DeleteConfirmModal
        open={Boolean(cancelTarget)}
        title="Cancel invoice?"
        description={`Mark invoice "${cancelTarget?.invoice_number || ""}" as cancelled?`}
        deleting={cancelling}
        onCancel={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />

      {/* Delete Confirm Modal */}
      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete invoice?"
        description={`Are you sure you want to delete "${deleteTarget?.invoice_number || ""}"?`}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* Quick Record Payment Modal */}
      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-main)]">
                  Record Payment — {payTarget.invoice_number}
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {payTarget.contact_name || "Customer"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleQuickPaySubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Amount Received (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Payment Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Method
                  </label>
                  <AccountingSelect
                    ariaLabel="Payment method"
                    value={payMethod}
                    onChange={setPayMethod}
                    options={[
                      { value: "upi", label: "UPI" },
                      { value: "cash", label: "Cash" },
                      { value: "bank_transfer", label: "Bank Transfer" },
                      { value: "card", label: "Card" },
                      { value: "cheque", label: "Cheque" },
                    ]}
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Reference (optional)
                  </label>
                  <input
                    type="text"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="UPI ref / cheque #"
                    className="w-full px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayTarget(null)}
                  className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={recordingPay}
                  className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {recordingPay ? "Saving..." : "Save Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
