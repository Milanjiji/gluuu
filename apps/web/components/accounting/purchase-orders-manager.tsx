"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ClipboardList,
  Eye,
  FileCheck2,
  Loader2,
  PackageCheck,
  Plus,
  Printer,
  Search,
} from "lucide-react";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";
import { formatINR } from "@/components/accounting/format";
import {
  BusinessDetailsWarningBanner,
  PoStatusBadge,
  type PoBusinessSettings,
} from "@/components/accounting/purchase-orders-shared";
import { useToast } from "@/components/ui/toast-provider";

interface PurchaseOrderListRow {
  id: string;
  order_number: string;
  status: string;
  order_date: string;
  expected_date: string | null;
  contact_name: string;
  total: string | number;
  invoiced_qty?: string | number;
  ordered_qty?: string | number;
}

const STATUS_TABS = [
  { id: "all", label: "All" },
  { id: "draft", label: "Draft" },
  { id: "confirmed", label: "Confirmed" },
  { id: "closed", label: "Closed" },
  { id: "cancelled", label: "Cancelled" },
] as const;

export function PurchaseOrdersManager() {
  const router = useRouter();
  const toast = useToast();
  const { role } = useActiveBusinessRole();
  const canEdit = role === "owner" || role === "accountant";

  const [orders, setOrders] = useState<PurchaseOrderListRow[]>([]);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [grnReceivingId, setGrnReceivingId] = useState<string | null>(null);
  const [settings, setSettings] = useState<PoBusinessSettings | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const loadOrders = useCallback(
    async (opts: { page: number; status: string; q: string }) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set("page", String(opts.page));
        params.set("limit", "20");
        if (opts.status !== "all") params.set("status", opts.status);
        if (opts.q.trim()) params.set("q", opts.q.trim());

        const res = await fetch(`/api/accounting/purchase-orders?${params.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          orders?: PurchaseOrderListRow[];
          items?: PurchaseOrderListRow[];
          total?: number;
          page?: number;
          totalPages?: number;
        };
        const rows = data.orders ?? data.items ?? [];
        setOrders(rows);
        setTotal(data.total ?? rows.length);
        setPage(data.page ?? opts.page);
        setTotalPages(data.totalPages ?? 1);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadOrders({ page: 1, status: statusFilter, q: searchQuery });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadOrders, statusFilter, searchQuery]);

  useEffect(() => {
    fetch("/api/accounting/settings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { settings?: PoBusinessSettings } | null) => {
        if (d?.settings) setSettings(d.settings);
      })
      .catch(() => {})
      .finally(() => setSettingsLoaded(true));
  }, []);

  const handleReceiveAndBill = async (po: PurchaseOrderListRow) => {
    if (convertingId) return;
    setConvertingId(po.id);
    try {
      const detailRes = await fetch(`/api/accounting/purchase-orders/${po.id}`, {
        cache: "no-store",
      });
      const detailData = (await detailRes.json().catch(() => ({}))) as {
        lines?: Array<{ id: string; quantity: string | number; invoiced_qty?: string | number }>;
        error?: string;
      };
      if (!detailRes.ok || !Array.isArray(detailData.lines)) {
        toast.show({ title: detailData.error || "Could not load PO items", variant: "error" });
        return;
      }
      const convertLines = detailData.lines
        .map((l) => ({
          order_item_id: l.id,
          quantity: Math.max(0, Number(l.quantity) - Number(l.invoiced_qty ?? 0)),
        }))
        .filter((l) => l.quantity > 0);
      if (convertLines.length === 0) {
        toast.show({ title: "All items on this PO are already billed.", variant: "error" });
        return;
      }
      const res = await fetch(`/api/accounting/purchase-orders/${po.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: convertLines,
          bill_number: `${po.order_number}-BILL`,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        bill?: { id: string };
        error?: string;
      };
      if (!res.ok || !data.bill) {
        toast.show({ title: data.error || "Could not create bill", variant: "error" });
        return;
      }
      toast.show({ title: "Bill created from Purchase Order." });
      router.push(`/accounting/bills/${data.bill.id}`);
    } finally {
      setConvertingId(null);
    }
  };

  const handleReceiveGrn = async (po: PurchaseOrderListRow) => {
    if (grnReceivingId || convertingId) return;
    setGrnReceivingId(po.id);
    try {
      const detailRes = await fetch(`/api/accounting/purchase-orders/${po.id}`, {
        cache: "no-store",
      });
      const detailData = (await detailRes.json().catch(() => ({}))) as {
        order?: { contact_id?: string };
        lines?: Array<{
          id: string;
          item_id?: string | null;
          description: string;
          hsn_code?: string | null;
          quantity: string | number;
          unit_price: string | number;
          invoiced_qty?: string | number;
        }>;
        error?: string;
      };
      if (!detailRes.ok || !detailData.order?.contact_id || !Array.isArray(detailData.lines)) {
        toast.show({ title: detailData.error || "Could not load PO items", variant: "error" });
        return;
      }
      const grnLines = detailData.lines
        .map((l) => ({
          purchase_order_item_id: l.id,
          item_id: l.item_id ?? null,
          description: l.description,
          hsn_code: l.hsn_code ?? null,
          quantity_received: Math.max(0, Number(l.quantity) - Number(l.invoiced_qty ?? 0)),
          unit_price: Number(l.unit_price),
        }))
        .filter((l) => l.quantity_received > 0);
      if (grnLines.length === 0) {
        toast.show({ title: "No remaining items to receive on this PO.", variant: "error" });
        return;
      }
      const res = await fetch("/api/accounting/grns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contact_id: detailData.order.contact_id,
          purchase_order_id: po.id,
          grn_date: new Date().toISOString().slice(0, 10),
          lines: grnLines,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        grn?: { id: string; grn_number: string };
        error?: string;
      };
      if (!res.ok || !data.grn) {
        toast.show({ title: data.error || "Could not create GRN", variant: "error" });
        return;
      }
      toast.show({ title: `GRN ${data.grn.grn_number} recorded — stock updated.` });
      router.push(`/accounting/grns/${data.grn.id}`);
    } finally {
      setGrnReceivingId(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-main)] flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-[#6B5B7B]" />
            <span>Purchase Orders</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Create supplier purchase orders, send printable PO documents, and convert deliveries into bills.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/accounting/settings"
            className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium text-[var(--text-main)] transition-colors"
          >
            Business Details
          </Link>
          {canEdit && (
            <Link
              href="/accounting/purchase-orders/new"
              className="px-3.5 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Purchase Order</span>
            </Link>
          )}
        </div>
      </div>

      {settingsLoaded && <BusinessDetailsWarningBanner settings={settings} />}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setStatusFilter(tab.id);
                setPage(1);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-[2px] transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? "bg-[#6B5B7B] text-white"
                  : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search PO # or supplier..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading purchase orders...</span>
          </div>
        ) : orders.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-[var(--text-main)]">No purchase orders yet</p>
            <p className="text-xs text-[var(--text-muted)]">
              Create your first Purchase Order to send an itemized order document to your supplier.
            </p>
            {canEdit && (
              <div className="pt-2">
                <Link
                  href="/accounting/purchase-orders/new"
                  className="px-3.5 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Purchase Order</span>
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] uppercase text-[10px] font-mono tracking-wider">
                  <th className="py-2.5 px-4">PO Number</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Expected</th>
                  <th className="py-2.5 px-4">Supplier</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {orders.map((po) => (
                  <tr key={po.id} className="hover:bg-[var(--bg-elevated)]/50 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-[var(--text-main)]">
                      <Link
                        href={`/accounting/purchase-orders/${po.id}`}
                        className="hover:text-[#6B5B7B] hover:underline"
                      >
                        {po.order_number}
                      </Link>
                    </td>
                    <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                      {po.order_date}
                    </td>
                    <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                      {po.expected_date || "—"}
                    </td>
                    <td className="py-3 px-4 text-[var(--text-main)] font-medium">
                      {po.contact_name}
                    </td>
                    <td className="py-3 px-4">
                      <PoStatusBadge status={po.status} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-[var(--text-main)]">
                      {formatINR(Number(po.total))}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canEdit && po.status === "confirmed" && (
                          <>
                            <button
                              type="button"
                              disabled={grnReceivingId === po.id || convertingId === po.id}
                              onClick={() => void handleReceiveGrn(po)}
                              className="px-2.5 py-1 rounded-[2px] border border-[#6B5B7B] bg-[#F4F0F7] dark:bg-[#2C2535] text-[#6B5B7B] dark:text-[#C5B3D9] hover:bg-[#6B5B7B] hover:text-white font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <PackageCheck className="w-3 h-3" />
                              <span>
                                {grnReceivingId === po.id ? "Receiving..." : "Receive Goods (GRN)"}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={convertingId === po.id || grnReceivingId === po.id}
                              onClick={() => void handleReceiveAndBill(po)}
                              className="px-2.5 py-1 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <FileCheck2 className="w-3 h-3" />
                              <span>
                                {convertingId === po.id ? "Creating..." : "Receive & Create Bill"}
                              </span>
                            </button>
                          </>
                        )}
                        <Link
                          href={`/accounting/purchase-orders/${po.id}`}
                          title="View PO"
                          aria-label="View PO"
                          className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center justify-center"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Link>
                        <Link
                          href={`/accounting/purchase-orders/${po.id}/print`}
                          title="Print PO"
                          aria-label="Print PO"
                          className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center justify-center"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>
            Page {page} of {totalPages} ({total} purchase orders)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => void loadOrders({ page: page - 1, status: statusFilter, q: searchQuery })}
              className="px-3 py-1 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => void loadOrders({ page: page + 1, status: statusFilter, q: searchQuery })}
              className="px-3 py-1 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
