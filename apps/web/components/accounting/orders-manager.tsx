"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Plus,
  Search,
  ShoppingBag,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { formatINR, formatIsoDate } from "@/components/accounting/format";
import { toPaise } from "@/lib/accounting/money";

export type OrderKind = "sales" | "purchase";

interface OrderListItem {
  id: string;
  order_number: string;
  contact_name: string | null;
  order_date: string;
  expected_date: string | null;
  status: "draft" | "confirmed" | "closed" | "cancelled";
  fulfilment: "not_invoiced" | "partially_invoiced" | "fully_invoiced";
  ordered_total: string;
  invoiced_total?: string;
  billed_total?: string;
  remaining_total: string;
  total: string;
}

interface OrderSummary {
  by_status: Record<string, { count: number; total: string }>;
  open_orders_value: string;
  value_left_to_invoice?: string;
  value_left_to_bill?: string;
}

const STATUS_BADGE: Record<string, string> = {
  draft: "bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)]",
  confirmed: "bg-[#6B5B7B]/15 text-[#6B5B7B] dark:text-[#c7b8d6] border border-[#6B5B7B]/30",
  closed: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30",
  cancelled: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30",
};

export function OrdersManager({ kind }: { kind: OrderKind }) {
  const router = useRouter();
  const toast = useToast();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canWrite = role === "owner" || role === "accountant";

  const isSales = kind === "sales";
  const apiBase = isSales
    ? "/api/accounting/sales-orders"
    : "/api/accounting/purchase-orders";
  const routeBase = isSales
    ? "/accounting/sales-orders"
    : "/accounting/purchase-orders";
  const title = isSales ? "Sales Orders" : "Purchase Orders";
  const counterLabel = isSales ? "Invoiced" : "Billed";

  const [orders, setOrders] = useState<OrderListItem[]>([]);
  const [summary, setSummary] = useState<OrderSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [fulfilmentFilter, setFulfilmentFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        page: String(page),
        limit: "25",
      });
      if (statusFilter !== "all") sp.set("status", statusFilter);
      if (fulfilmentFilter !== "all") sp.set("fulfilment", fulfilmentFilter);
      if (search.trim()) sp.set("q", search.trim());

      const [listRes, sumRes] = await Promise.all([
        fetch(`${apiBase}?${sp.toString()}`),
        fetch(`${apiBase}/summary`),
      ]);
      if (listRes.status === 401) {
        router.push(`/login?callbackUrl=${routeBase}`);
        return;
      }
      const listData = await listRes.json();
      const sumData = await sumRes.json();
      if (listData.success) {
        setOrders(listData.orders || []);
        setTotal(listData.pagination?.total || 0);
        setTotalPages(listData.pagination?.totalPages || 1);
      } else {
        toast.show({ title: listData.error || "Failed to load orders", variant: "error" });
      }
      if (sumData.success) {
        setSummary(sumData.summary);
      }
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [apiBase, fulfilmentFilter, page, routeBase, router, search, statusFilter, toast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(t);
  }, [loadData]);

  const fulfilmentLabel = (f: OrderListItem["fulfilment"]) => {
    if (f === "fully_invoiced") return isSales ? "Fully invoiced" : "Fully billed";
    if (f === "partially_invoiced") return isSales ? "Partially invoiced" : "Partially billed";
    return isSales ? "Not invoiced" : "Not billed";
  };

  const Icon = isSales ? ShoppingBag : ClipboardCheck;

  return (
    <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-main)] flex items-center gap-2">
            <Icon className="w-5 h-5 text-[#6B5B7B]" />
            <span>{title}</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Track confirmed {isSales ? "customer" : "vendor"} orders and convert them in full or parts.
          </p>
        </div>
        {canWrite && (
          <Link
            href={`${routeBase}/new`}
            className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 min-h-[38px]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New {isSales ? "Sales Order" : "Purchase Order"}</span>
          </Link>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Confirmed (Open)
          </div>
          <div className="text-xl font-bold font-mono text-[var(--text-main)] mt-1">
            {summary?.by_status?.confirmed?.count ?? 0}
          </div>
        </div>
        <div className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Open Order Value
          </div>
          <div className="text-xl font-bold font-mono text-[var(--text-main)] mt-1">
            {formatINR(Number(summary?.open_orders_value ?? 0))}
          </div>
        </div>
        <div className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Left to {isSales ? "Invoice" : "Bill"}
          </div>
          <div className="text-xl font-bold font-mono text-[#6B5B7B] dark:text-[#c7b8d6] mt-1">
            {formatINR(
              Number(
                isSales
                  ? summary?.value_left_to_invoice ?? 0
                  : summary?.value_left_to_bill ?? 0
              )
            )}
          </div>
        </div>
        <div className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Closed Orders
          </div>
          <div className="text-xl font-bold font-mono text-[var(--text-main)] mt-1">
            {summary?.by_status?.closed?.count ?? 0}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-faint)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search order #, reference, contact..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
          />
        </div>
        <div className="w-40">
          <AccountingSelect
            ariaLabel="Filter by status"
            value={statusFilter}
            onChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
            options={[
              { value: "all", label: "All statuses" },
              { value: "draft", label: "Draft" },
              { value: "confirmed", label: "Confirmed" },
              { value: "closed", label: "Closed" },
              { value: "cancelled", label: "Cancelled" },
            ]}
          />
        </div>
        <div className="w-44">
          <AccountingSelect
            ariaLabel="Filter by fulfilment"
            value={fulfilmentFilter}
            onChange={(v) => {
              setFulfilmentFilter(v);
              setPage(1);
            }}
            options={[
              { value: "all", label: "All fulfilment" },
              { value: "not_invoiced", label: isSales ? "Not invoiced" : "Not billed" },
              { value: "partially_invoiced", label: isSales ? "Partially invoiced" : "Partially billed" },
              { value: "fully_invoiced", label: isSales ? "Fully invoiced" : "Fully billed" },
            ]}
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            Loading {title.toLowerCase()}...
          </div>
        ) : orders.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            No {title.toLowerCase()} found.
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                <th className="p-3 font-medium">Order #</th>
                <th className="p-3 font-medium">{isSales ? "Customer" : "Vendor"}</th>
                <th className="p-3 font-medium">Date</th>
                <th className="p-3 font-medium">Expected</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Fulfilment</th>
                <th className="p-3 font-medium text-right">Total</th>
                <th className="p-3 font-medium w-44">{counterLabel} Progress</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {orders.map((o) => {
                const orderedPaise = toPaise(o.ordered_total || o.total);
                const donePaise = toPaise(
                  (isSales ? o.invoiced_total : o.billed_total) || "0.00"
                );
                const pct =
                  orderedPaise > 0
                    ? Math.min(100, Math.round((donePaise * 100) / orderedPaise))
                    : 0;
                return (
                  <tr
                    key={o.id}
                    onClick={() => router.push(`${routeBase}/${o.id}`)}
                    className="hover:bg-[var(--bg-elevated)]/60 cursor-pointer"
                  >
                    <td className="p-3 font-mono font-semibold text-[#6B5B7B] dark:text-[#c7b8d6]">
                      {o.order_number}
                    </td>
                    <td className="p-3 text-[var(--text-main)] font-medium">
                      {o.contact_name || "—"}
                    </td>
                    <td className="p-3 font-mono text-[var(--text-muted)]">
                      {formatIsoDate(o.order_date)}
                    </td>
                    <td className="p-3 font-mono text-[var(--text-muted)]">
                      {o.expected_date ? formatIsoDate(o.expected_date) : "—"}
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-medium uppercase rounded-[2px] ${
                          STATUS_BADGE[o.status] || STATUS_BADGE.draft
                        }`}
                      >
                        {o.status}
                      </span>
                    </td>
                    <td className="p-3 text-[var(--text-muted)]">
                      {fulfilmentLabel(o.fulfilment)}
                    </td>
                    <td className="p-3 text-right font-mono font-semibold text-[var(--text-main)]">
                      {formatINR(Number(o.total))}
                    </td>
                    <td className="p-3">
                      <div className="space-y-1">
                        <div className="w-full h-1.5 bg-[var(--bg-elevated)] rounded-[2px] overflow-hidden">
                          <div
                            className="h-full bg-[#6B5B7B]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="text-[10px] font-mono text-[var(--text-muted)]">
                          {pct}% ({formatINR(donePaise / 100)})
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {total > 25 && (
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>
            Page {page} of {totalPages} ({total} orders)
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 border border-[var(--border-subtle)] rounded-[2px] disabled:opacity-50"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="p-1.5 border border-[var(--border-subtle)] rounded-[2px] disabled:opacity-50"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
