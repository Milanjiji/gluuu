"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Eye, Loader2, PackageCheck, Search } from "lucide-react";
import { formatINR } from "@/components/accounting/format";

interface GrnRow {
  id: string;
  grn_number: string;
  challan_number: string | null;
  status: string;
  grn_date: string;
  purchase_order_id: string | null;
  purchase_order_number: string | null;
  bill_id: string | null;
  bill_internal_number: string | null;
  contact_name: string;
  total: string | number;
}

const STATUS_TABS = [
  { id: "all", label: "All" },
  { id: "received", label: "Received (Unbilled)" },
  { id: "billed", label: "Billed" },
] as const;

export function GrnsManager() {
  const [grns, setGrns] = useState<GrnRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const loadGrns = useCallback(async (opts: { page: number; status: string; q: string }) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(opts.page));
      params.set("limit", "20");
      if (opts.status !== "all") params.set("status", opts.status);
      if (opts.q.trim()) params.set("q", opts.q.trim());
      const res = await fetch(`/api/accounting/grns?${params.toString()}`, { cache: "no-store" });
      const data = (await res.json()) as {
        grns?: GrnRow[];
        total?: number;
        page?: number;
        totalPages?: number;
      };
      setGrns(data.grns ?? []);
      setTotal(data.total ?? 0);
      setPage(data.page ?? opts.page);
      setTotalPages(data.totalPages ?? 1);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadGrns({ page: 1, status: statusFilter, q: searchQuery });
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadGrns, statusFilter, searchQuery]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-main)] flex items-center gap-2">
            <PackageCheck className="w-5 h-5 text-[#6B5B7B]" />
            <span>Goods Received Notes (GRN)</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Stock received from suppliers before the official bill arrives. Convert any GRN to a Bill once the invoice arrives.
          </p>
        </div>
        <Link
          href="/accounting/purchase-orders"
          className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium text-[var(--text-main)]"
        >
          Go to Purchase Orders
        </Link>
      </div>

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
              className={`px-2.5 py-1 text-xs font-medium rounded-[2px] cursor-pointer ${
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
            placeholder="Search GRN #, challan, supplier..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
          />
        </div>
      </div>

      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading GRNs...</span>
          </div>
        ) : grns.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-[var(--text-main)]">No Goods Received Notes yet</p>
            <p className="text-xs text-[var(--text-muted)]">
              Open a confirmed Purchase Order and click &ldquo;Receive Goods (GRN)&rdquo; when stock arrives without a bill.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] uppercase text-[10px] font-mono tracking-wider">
                  <th className="py-2.5 px-4">GRN #</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Challan #</th>
                  <th className="py-2.5 px-4">Supplier</th>
                  <th className="py-2.5 px-4">PO #</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Stock Value</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {grns.map((g) => (
                  <tr key={g.id} className="hover:bg-[var(--bg-elevated)]/50 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-[var(--text-main)]">
                      <Link href={`/accounting/grns/${g.id}`} className="hover:text-[#6B5B7B] hover:underline">
                        {g.grn_number}
                      </Link>
                    </td>
                    <td className="py-3 px-4 font-mono text-[var(--text-muted)]">{g.grn_date}</td>
                    <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                      {g.challan_number || "—"}
                    </td>
                    <td className="py-3 px-4 font-medium text-[var(--text-main)]">{g.contact_name}</td>
                    <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                      {g.purchase_order_id ? (
                        <Link
                          href={`/accounting/purchase-orders/${g.purchase_order_id}`}
                          className="text-[#6B5B7B] hover:underline"
                        >
                          {g.purchase_order_number || "PO"}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 text-[10px] uppercase font-medium rounded-[2px] ${
                          g.status === "billed"
                            ? "bg-emerald-500/10 text-emerald-700 border border-emerald-500/30"
                            : "bg-[#FEF9EC] text-[#28282E] border border-[#F2C14E]"
                        }`}
                      >
                        {g.status === "received" ? "Unbilled" : g.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold">
                      {formatINR(Number(g.total))}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/accounting/grns/${g.id}`}
                          title={g.status === "received" ? "View / Create Bill" : "View GRN"}
                          aria-label={g.status === "received" ? "View / Create Bill" : "View GRN"}
                          className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center justify-center"
                        >
                          <Eye className="w-3.5 h-3.5" />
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
            Page {page} of {totalPages} ({total} GRNs)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => void loadGrns({ page: page - 1, status: statusFilter, q: searchQuery })}
              className="px-3 py-1 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => void loadGrns({ page: page + 1, status: statusFilter, q: searchQuery })}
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
