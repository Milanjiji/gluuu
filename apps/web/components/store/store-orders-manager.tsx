"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  FileText,
  Loader2,
  Printer,
  RefreshCw,
  Search,
  ShoppingBag,
  X,
  XCircle,
} from "lucide-react";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";
import type { StoreOrderDetail, StoreOrderRecord, StoreOrderStatus } from "@/lib/store/store-orders";

type StatusFilter = "all" | StoreOrderStatus;

const STATUS_TABS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "new", label: "New" },
  { value: "confirmed", label: "Confirmed" },
  { value: "invoiced", label: "Invoiced" },
  { value: "rejected", label: "Rejected" },
  { value: "cancelled", label: "Cancelled" },
];

function StatusBadge({ status }: { status: StoreOrderStatus }) {
  const styles: Record<StoreOrderStatus, string> = {
    new: "bg-[#FEF9EC] text-[#28282E] border-[#F2C14E]",
    confirmed: "bg-[#F4F0F7] text-[#6B5B7B] border-[#6B5B7B]/30",
    invoiced: "bg-emerald-50 text-emerald-700 border-emerald-200",
    rejected: "bg-rose-50 text-rose-700 border-rose-200",
    cancelled: "bg-[var(--bg-elevated)] text-[var(--text-muted)] border-[var(--border-subtle)]",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide rounded-[2px] border ${styles[status]}`}
    >
      {status}
    </span>
  );
}

export function StoreOrdersManager() {
  const { role } = useActiveBusinessRole();
  const canAct = role === "owner" || role === "accountant";

  const [orders, setOrders] = useState<Array<StoreOrderRecord & { item_count: number }>>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [newCount, setNewCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedOrder, setSelectedOrder] = useState<StoreOrderDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [acting, setActing] = useState(false);

  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const prevNewCountRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 4500);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(t);
  }, [search]);

  const fetchOrders = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const qs = new URLSearchParams({
          status: statusFilter,
          pageSize: "50",
        });
        if (debouncedSearch.trim()) qs.set("search", debouncedSearch.trim());
        const res = await fetch(`/api/store/orders?${qs.toString()}`, { cache: "no-store" });
        const data = (await res.json()) as {
          success?: boolean;
          orders?: Array<StoreOrderRecord & { item_count: number }>;
          newCount?: number;
          error?: string;
        };
        if (!res.ok || !data.success) {
          if (!silent) setErrorMsg(data.error || "Failed to load orders.");
          return;
        }
        setOrders(data.orders || []);
        const nextNew = Number(data.newCount ?? 0);
        if (
          prevNewCountRef.current !== null &&
          nextNew > prevNewCountRef.current
        ) {
          showToast(`${nextNew - prevNewCountRef.current} new online order(s) arrived.`);
        }
        prevNewCountRef.current = nextNew;
        setNewCount(nextNew);
      } catch {
        if (!silent) setErrorMsg("Unable to load orders.");
      } finally {
        setLoading(false);
      }
    },
    [statusFilter, debouncedSearch, showToast]
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      void fetchOrders(true);
    }, 0);
    return () => window.clearTimeout(t);
  }, [fetchOrders]);

  // Poll every 30s while open
  useEffect(() => {
    const timer = window.setInterval(() => {
      void fetchOrders(true);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [fetchOrders]);

  const openDetail = async (orderId: string) => {
    setLoadingDetail(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/store/orders/${orderId}`, { cache: "no-store" });
      const data = (await res.json()) as {
        success?: boolean;
        order?: StoreOrderDetail;
        error?: string;
      };
      if (!res.ok || !data.order) {
        setErrorMsg(data.error || "Could not load order details.");
        return;
      }
      setSelectedOrder(data.order);
    } catch {
      setErrorMsg("Unable to reach server.");
    } finally {
      setLoadingDetail(false);
    }
  };

  const runAction = async (
    orderId: string,
    action: "confirm" | "reject" | "cancel" | "invoice",
    body?: Record<string, unknown>
  ) => {
    if (!canAct || acting) return;
    setActing(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/store/orders/${orderId}/${action}`, {
        method: "POST",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = (await res.json()) as {
        success?: boolean;
        order?: StoreOrderDetail;
        error?: string;
      };
      if (!res.ok || !data.success || !data.order) {
        setErrorMsg(data.error || `Failed to ${action} order.`);
        return;
      }
      setSelectedOrder(data.order);
      if (action === "reject") {
        setRejectModalOpen(false);
        setRejectReason("");
      }
      const msgMap: Record<typeof action, string> = {
        confirm: "Order confirmed and Sales Order created.",
        reject: "Order rejected.",
        cancel: "Order cancelled.",
        invoice: "Invoice created and posted.",
      };
      showToast(msgMap[action]);
      await fetchOrders(true);
    } catch {
      setErrorMsg("Unable to complete action.");
    } finally {
      setActing(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-5">
      {toastMsg ? (
        <div className="fixed top-4 right-4 z-50 px-4 py-2.5 rounded-[2px] bg-[#28282E] text-white text-xs border border-[#6B5B7B] shadow-md print:hidden">
          {toastMsg}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] mb-1">
            <Link href="/store" className="hover:text-[#6B5B7B]">
              Store
            </Link>
            <span>/</span>
            <span className="text-[var(--text-main)] font-medium">Orders</span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg font-semibold text-[var(--text-main)]">Online Orders</h1>
            {newCount > 0 ? (
              <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded-[2px] bg-[#F2C14E] text-[#28282E]">
                {newCount} new
              </span>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          onClick={() => void fetchOrders(false)}
          className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-xs font-medium text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {errorMsg ? (
        <div className="p-3 rounded-[2px] bg-rose-50 border border-rose-200 text-xs text-rose-700 print:hidden">
          {errorMsg}
        </div>
      ) : null}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="inline-flex flex-wrap p-0.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`px-2.5 py-1.5 text-xs rounded-[2px] transition-colors cursor-pointer ${
                statusFilter === tab.value
                  ? "bg-[#6B5B7B] text-white font-semibold"
                  : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, name, phone..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
          />
        </div>
      </div>

      {/* Orders Table */}
      <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] overflow-x-auto print:hidden">
        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading orders...</span>
          </div>
        ) : orders.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <ShoppingBag className="w-8 h-8 text-[#6B5B7B]/40 mx-auto" />
            <p className="text-xs text-[var(--text-muted)]">No online orders match this filter.</p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-2.5 px-4">Order</th>
                <th className="py-2.5 px-4">Customer</th>
                <th className="py-2.5 px-4">Payment</th>
                <th className="py-2.5 px-4 text-right">Items</th>
                <th className="py-2.5 px-4 text-right">Total</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {orders.map((o) => (
                <tr key={o.id} className="hover:bg-[var(--bg-elevated)]/50">
                  <td className="py-2.5 px-4">
                    <p className="font-mono font-semibold text-[var(--text-main)]">
                      {o.order_number}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {new Date(o.created_at).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  </td>
                  <td className="py-2.5 px-4">
                    <p className="font-medium text-[var(--text-main)]">{o.customer_name}</p>
                    <p className="text-[11px] font-mono text-[var(--text-muted)]">
                      {o.customer_phone}
                    </p>
                  </td>
                  <td className="py-2.5 px-4 uppercase font-mono text-[11px] text-[var(--text-muted)]">
                    {o.payment_method}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono">{o.item_count}</td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold">
                    ₹{o.total_formatted}
                  </td>
                  <td className="py-2.5 px-4">
                    <StatusBadge status={o.status} />
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => void openDetail(o.id)}
                      className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium text-[var(--text-main)] cursor-pointer"
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Order Detail Modal / Print View */}
      {selectedOrder ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:bg-transparent print:p-0">
          <div className="w-full max-w-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xl max-h-[90vh] flex flex-col print:max-h-none print:shadow-none print:border-0">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <h2 className="text-base font-semibold text-[var(--text-main)] font-mono">
                  {selectedOrder.order_number}
                </h2>
                <StatusBadge status={selectedOrder.status} />
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="p-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] cursor-pointer"
                  aria-label="Close detail"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {loadingDetail ? (
                <div className="py-6 flex items-center justify-center gap-2 text-[var(--text-muted)]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Refreshing...</span>
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] space-y-1">
                  <p className="font-semibold text-[var(--text-main)]">Customer</p>
                  <p>{selectedOrder.customer_name}</p>
                  <p className="font-mono text-[var(--text-muted)]">
                    {selectedOrder.customer_phone}
                  </p>
                  {selectedOrder.customer_email ? (
                    <p className="text-[var(--text-muted)]">{selectedOrder.customer_email}</p>
                  ) : null}
                  <p className="text-[var(--text-muted)] pt-1">
                    {[selectedOrder.shipping_address, selectedOrder.city, selectedOrder.pincode]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                </div>

                <div className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] space-y-1.5">
                  <p className="font-semibold text-[var(--text-main)]">Order info</p>
                  <p>
                    Payment:{" "}
                    <span className="font-mono uppercase font-medium">
                      {selectedOrder.payment_method}
                    </span>
                  </p>
                  {selectedOrder.note ? (
                    <p className="text-[var(--text-muted)]">Note: {selectedOrder.note}</p>
                  ) : null}
                  {selectedOrder.reject_reason ? (
                    <p className="text-rose-600">
                      Rejected: {selectedOrder.reject_reason}
                    </p>
                  ) : null}
                  {selectedOrder.sales_order_number ? (
                    <p>
                      Sales Order:{" "}
                      <Link
                        href="/accounting/sales-orders"
                        className="font-mono text-[#6B5B7B] underline"
                      >
                        {selectedOrder.sales_order_number}
                      </Link>
                    </p>
                  ) : null}
                  {selectedOrder.invoice_number ? (
                    <p>
                      Invoice:{" "}
                      <Link
                        href="/accounting/invoices"
                        className="font-mono text-[#6B5B7B] underline"
                      >
                        {selectedOrder.invoice_number}
                      </Link>
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="border border-[var(--border-subtle)] rounded-[2px] overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] text-[var(--text-muted)]">
                      <th className="py-2 px-3">Item</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3 text-right">Price</th>
                      <th className="py-2 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {selectedOrder.lines.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 px-3 font-medium">{l.name_snapshot}</td>
                        <td className="py-2 px-3 text-right font-mono">
                          {l.quantity} {l.unit || "pcs"}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          ₹{l.unit_price_formatted}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold">
                          ₹{l.line_total_formatted}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] font-semibold">
                      <td colSpan={3} className="py-2.5 px-3 text-right">
                        Total
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-sm">
                        ₹{selectedOrder.total_formatted}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {canAct ? (
              <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-end gap-2 print:hidden">
                {selectedOrder.status === "new" ? (
                  <>
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => setRejectModalOpen(true)}
                      className="px-3 py-1.5 rounded-[2px] border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => void runAction(selectedOrder.id, "cancel")}
                      className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => void runAction(selectedOrder.id, "confirm")}
                      className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Confirm order</span>
                    </button>
                  </>
                ) : selectedOrder.status === "confirmed" ? (
                  <>
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => void runAction(selectedOrder.id, "cancel")}
                      className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => void runAction(selectedOrder.id, "invoice")}
                      className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Create invoice</span>
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Reject Reason Modal */}
      {rejectModalOpen && selectedOrder ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[var(--text-main)]">
              Reject {selectedOrder.order_number}
            </h3>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason shown to customer (e.g. Out of delivery area)"
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalOpen(false)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                disabled={acting || !rejectReason.trim()}
                onClick={() =>
                  void runAction(selectedOrder.id, "reject", { reason: rejectReason })
                }
                className="px-4 py-1.5 rounded-[2px] bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm reject
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
