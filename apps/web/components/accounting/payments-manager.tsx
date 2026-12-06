"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  CreditCard,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { DeleteConfirmModal } from "@/components/accounting/accounting-ui";
import {
  formatINR,
  formatIsoDate,
} from "@/components/accounting/format";
import { fromPaiseNumber, sumPaise, toPaise } from "@/lib/accounting/money";
import {
  RecordPaymentModal,
  type PaymentDirection,
  type PaymentRecord,
} from "@/components/accounting/payment-modal";

type DirectionFilter = "all" | PaymentDirection;

interface PaginationState {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const DIRECTION_FILTERS: { value: DirectionFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "received", label: "Received" },
  { value: "paid", label: "Paid" },
];

function DirectionBadge({ direction }: { direction: PaymentDirection }) {
  const cls =
    direction === "received"
      ? "bg-emerald-500/10 text-emerald-600"
      : "bg-[#6B5B7B]/10 text-[#6B5B7B]";
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-[2px] text-[10px] uppercase font-mono font-medium tracking-wider ${cls}`}
    >
      {direction}
    </span>
  );
}

function MethodBadge({ method }: { method: string }) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] text-[10px] uppercase font-mono font-medium tracking-wider bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
      {method.replace("_", " ")}
    </span>
  );
}

export function PaymentsManager() {
  const router = useRouter();
  const toast = useToast();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canWrite = role === "owner" || role === "accountant";
  const canDelete = role === "owner";

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [invoiceNumbers, setInvoiceNumbers] = useState<Record<string, string>>(
    {}
  );
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [directionFilter, setDirectionFilter] =
    useState<DirectionFilter>("all");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationState>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<PaymentRecord | null>(
    null
  );

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<PaymentRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const reloadPayments = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: "50",
      });
      if (directionFilter !== "all") qs.set("direction", directionFilter);
      if (debouncedSearch) qs.set("search", debouncedSearch);

      const [payRes, invRes] = await Promise.all([
        fetch(`/api/accounting/payments?${qs.toString()}`),
        fetch("/api/accounting/invoices?limit=100"),
      ]);
      if (payRes.status === 401 || invRes.status === 401) {
        router.push("/login?callbackUrl=/accounting/payments");
        return;
      }
      const [payData, invData] = await Promise.all([
        payRes.json(),
        invRes.json(),
      ]);
      if (!payRes.ok || !payData?.success) {
        toast.show({
          title: payData?.error || "Failed to load payments",
          variant: "error",
        });
        return;
      }
      setPayments((payData.payments || []) as PaymentRecord[]);
      if (payData.pagination) setPagination(payData.pagination);

      if (invData?.success && Array.isArray(invData.invoices)) {
        const map: Record<string, string> = {};
        for (const inv of invData.invoices as Array<{
          id: string;
          invoice_number: string;
        }>) {
          map[inv.id] = inv.invoice_number;
        }
        setInvoiceNumbers(map);
      }
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [directionFilter, debouncedSearch, page, router, toast]);

  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams({
      page: String(page),
      limit: "50",
    });
    if (directionFilter !== "all") qs.set("direction", directionFilter);
    if (debouncedSearch) qs.set("search", debouncedSearch);

    Promise.all([
      fetch(`/api/accounting/payments?${qs.toString()}`, {
        signal: controller.signal,
      }),
      fetch("/api/accounting/invoices?limit=100", {
        signal: controller.signal,
      }),
    ])
      .then(async ([payRes, invRes]) => {
        if (payRes.status === 401 || invRes.status === 401) {
          router.push("/login?callbackUrl=/accounting/payments");
          return;
        }
        const [payData, invData] = await Promise.all([
          payRes.json(),
          invRes.json(),
        ]);
        if (!payRes.ok || !payData?.success) {
          toast.show({
            title: payData?.error || "Failed to load payments",
            variant: "error",
          });
          return;
        }
        setPayments((payData.payments || []) as PaymentRecord[]);
        if (payData.pagination) setPagination(payData.pagination);

        if (invData?.success && Array.isArray(invData.invoices)) {
          const map: Record<string, string> = {};
          for (const inv of invData.invoices as Array<{
            id: string;
            invoice_number: string;
          }>) {
            map[inv.id] = inv.invoice_number;
          }
          setInvoiceNumbers(map);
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
  }, [directionFilter, debouncedSearch, page, router, toast]);

  const stats = useMemo(() => {
    const recList: number[] = [];
    const paidList: number[] = [];
    for (const p of payments) {
      const paise = toPaise(p.amount);
      if (p.direction === "received") recList.push(paise);
      else paidList.push(paise);
    }
    const recPaise = sumPaise(recList);
    const paidPaise = sumPaise(paidList);
    return {
      received: fromPaiseNumber(recPaise),
      paid: fromPaiseNumber(paidPaise),
      net: fromPaiseNumber(recPaise - paidPaise),
    };
  }, [payments]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/accounting/payments/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/payments");
        return;
      }
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to delete payment",
          variant: "error",
        });
        setDeleting(false);
        return;
      }
      toast.show({
        title: deleteTarget.invoice_id
          ? "Payment deleted and linked invoice updated"
          : "Payment deleted",
        variant: "success",
      });
      setDeleteTarget(null);
      setDeleting(false);
      await reloadPayments();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setDeleting(false);
    }
  };

  return (
    <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
            Payments
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Track money received from customers and payments made to vendors.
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
              placeholder="Search contact or reference..."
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

          {/* Direction Segmented Filter */}
          <div className="inline-flex p-0.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            {DIRECTION_FILTERS.map((f) => {
              const active = directionFilter === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => {
                    setDirectionFilter(f.value);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1.5 text-xs rounded-[2px] transition-all duration-150 cursor-pointer min-h-[34px] ${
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

          {canWrite && (
            <button
              type="button"
              onClick={() => {
                setEditingPayment(null);
                setModalOpen(true);
              }}
              className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
            >
              <Plus className="w-4 h-4" />
              <span>Record Payment</span>
            </button>
          )}
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="text-xs font-medium text-[var(--text-muted)]">
            Total Received (shown)
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono text-emerald-600">
            {formatINR(stats.received)}
          </div>
        </div>
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="text-xs font-medium text-[var(--text-muted)]">
            Total Paid (shown)
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono text-[var(--text-main)]">
            {formatINR(stats.paid)}
          </div>
        </div>
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="text-xs font-medium text-[var(--text-muted)]">
            Net Cashflow (shown)
          </div>
          <div
            className={`mt-1.5 text-xl font-bold font-mono ${
              stats.net >= 0 ? "text-emerald-600" : "text-rose-600"
            }`}
          >
            {formatINR(stats.net)}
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
      ) : payments.length === 0 ? (
        <div className="p-10 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-4">
          <div className="w-10 h-10 mx-auto rounded-[2px] bg-[#6B5B7B]/10 border border-[#6B5B7B]/20 text-[#6B5B7B] flex items-center justify-center">
            <CreditCard className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[var(--text-main)]">
              No payments recorded
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {debouncedSearch || directionFilter !== "all"
                ? "Try adjusting your search or direction filter."
                : "Record a customer receipt or vendor payment to get started."}
            </p>
          </div>
          {!debouncedSearch && directionFilter === "all" && (
            <button
              type="button"
              onClick={() => {
                setEditingPayment(null);
                setModalOpen(true);
              }}
              className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Record Payment</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Direction</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {payments.map((p) => (
                  <tr
                    key={p.id}
                    className="hover:bg-[var(--bg-elevated)]/50 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                      {formatIsoDate(p.payment_date)}
                    </td>
                    <td className="py-3 px-4">
                      <DirectionBadge direction={p.direction} />
                    </td>
                    <td className="py-3 px-4 font-medium text-[var(--text-main)]">
                      {p.contact_name || "—"}
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {p.invoice_id ? (
                        <Link
                          href={`/accounting/invoices/${p.invoice_id}`}
                          className="text-[#6B5B7B] hover:underline font-semibold"
                        >
                          {invoiceNumbers[p.invoice_id] || "View Invoice"}
                        </Link>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <MethodBadge method={p.method} />
                    </td>
                    <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                      {p.reference || "—"}
                    </td>
                    <td
                      className={`py-3 px-4 font-mono text-right font-semibold ${
                        p.direction === "received"
                          ? "text-emerald-600"
                          : "text-rose-600"
                      }`}
                    >
                      {formatINR(p.amount)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPayment(p);
                              setModalOpen(true);
                            }}
                            className="p-2 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer"
                            title="Edit payment"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            className="p-2 rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 transition-colors cursor-pointer"
                            title="Delete payment"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-3">
            {payments.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <DirectionBadge direction={p.direction} />
                      <MethodBadge method={p.method} />
                    </div>
                    <p className="text-sm font-semibold text-[var(--text-main)] mt-1.5">
                      {p.contact_name || "Unassigned Contact"}
                    </p>
                  </div>
                  <div
                    className={`text-sm font-mono font-bold ${
                      p.direction === "received"
                        ? "text-emerald-600"
                        : "text-rose-600"
                    }`}
                  >
                    {formatINR(p.amount)}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-[var(--border-subtle)]">
                  <div>
                    <span className="text-[11px] text-[var(--text-muted)] block">
                      Date
                    </span>
                    <span className="font-mono text-[var(--text-main)]">
                      {formatIsoDate(p.payment_date)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[var(--text-muted)] block">
                      Invoice
                    </span>
                    {p.invoice_id ? (
                      <Link
                        href={`/accounting/invoices/${p.invoice_id}`}
                        className="font-mono text-[#6B5B7B] font-semibold"
                      >
                        {invoiceNumbers[p.invoice_id] || "View Invoice"}
                      </Link>
                    ) : (
                      <span className="text-[var(--text-muted)]">—</span>
                    )}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPayment(p);
                      setModalOpen(true);
                    }}
                    className="p-2 rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[#6B5B7B] cursor-pointer"
                    aria-label="Edit payment"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(p)}
                    className="p-2 rounded-[2px] bg-rose-600/10 text-rose-600 border border-rose-600/20 cursor-pointer"
                    aria-label="Delete payment"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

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
                  className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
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
                  className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <RecordPaymentModal
        open={modalOpen}
        editingPayment={editingPayment}
        onClose={() => setModalOpen(false)}
        onSaved={() => void reloadPayments()}
      />

      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete payment?"
        description={
          deleteTarget?.invoice_id
            ? "Deleting this payment will recalculate and update the linked invoice's paid amount and status."
            : "Are you sure you want to delete this payment record?"
        }
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </main>
  );
}
