"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Download, Loader2, PackageX, Printer } from "lucide-react";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import type { DeadStockResult } from "@/lib/accounting/reports";

function formatINRStr(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return `₹${val}`;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

const THRESHOLD_OPTIONS = [
  { value: "30", label: "Unsold 30+ days" },
  { value: "60", label: "Unsold 60+ days" },
  { value: "90", label: "Unsold 90+ days (Critical)" },
  { value: "0", label: "All in-stock items" },
];

export function DeadStockView({
  asOf,
  businessName,
}: {
  asOf: string;
  businessName: string;
}) {
  const [minDays, setMinDays] = useState("30");
  const [data, setData] = useState<DeadStockResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ minDays });
      if (asOf) qs.set("asOf", asOf);
      const res = await fetch(`/api/accounting/reports/dead-stock?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json().catch(() => ({}))) as DeadStockResult & {
        success?: boolean;
        error?: string;
      };
      if (!res.ok || !json.success) {
        setError(json.error || "Failed to load dead stock report");
        return;
      }
      setData(json);
    } catch {
      setError("Unable to reach server");
    } finally {
      setLoading(false);
    }
  }, [asOf, minDays]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const exportCsv = () => {
    if (!data) return;
    const headers = [
      "Item Name",
      "SKU",
      "Shelf/Bin",
      "Stock Qty",
      "Unit",
      "Avg Cost (INR)",
      "Locked Cash Value (INR)",
      "Sale Price (INR)",
      "Last Sold Date",
      "Days Unsold",
    ];
    const csvRows = [
      headers.join(","),
      ...data.rows.map((r) =>
        [
          `"${r.name.replace(/"/g, '""')}"`,
          `"${(r.sku ?? "").replace(/"/g, '""')}"`,
          `"${(r.binLocation ?? "").replace(/"/g, '""')}"`,
          r.stockQty,
          r.unit,
          r.avgCost,
          r.lockedValue,
          r.salePrice,
          r.lastSoldDate ?? "Never sold",
          r.daysUnsold,
        ].join(",")
      ),
    ];
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dead-stock-${data.asof}-${minDays}d.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-main)] flex items-center gap-2">
            <PackageX className="w-4 h-4 text-[#6B5B7B]" />
            <span>Dead Stock &amp; Slow-Moving Inventory</span>
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            {businessName} · Stock on hand with no sales for {minDays}+ days as of {asOf}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[200px]">
            <AccountingSelect
              ariaLabel="Dead stock threshold"
              value={minDays}
              onChange={setMinDays}
              options={THRESHOLD_OPTIONS}
            />
          </div>
          <button
            type="button"
            disabled={!data || data.rows.length === 0}
            onClick={exportCsv}
            className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-8 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Analyzing inventory movement...</span>
        </div>
      ) : error ? (
        <div className="p-4 rounded-[2px] border border-rose-300 bg-rose-500/10 text-rose-700 text-xs">
          {error}
        </div>
      ) : data ? (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Slow-Moving SKUs
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono text-[var(--text-main)]">
                {data.totalItems}
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                Active items with stock &gt; 0
              </p>
            </div>

            <div className="p-4 rounded-[2px] border border-[#F2C14E] bg-[#FEF9EC]/60 dark:bg-[#2C2535]">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Locked Cash Value (at Cost)
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono text-[var(--text-main)]">
                {formatINRStr(data.totalLockedValue)}
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                Cash tied up on shelves
              </p>
            </div>

            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                <span>90+ Days Critical</span>
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono text-rose-600">
                {formatINRStr(data.critical90Value)}
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                {data.critical90Count} {data.critical90Count === 1 ? "item" : "items"} unsold 90+ days
              </p>
            </div>
          </div>

          {/* Table */}
          {data.rows.length === 0 ? (
            <div className="p-8 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-muted)]">
              Great news — no items with stock on hand have been unsold for {minDays}+ days.
            </div>
          ) : (
            <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[920px]">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-4">Item / SKU</th>
                    <th className="py-2.5 px-3">Shelf</th>
                    <th className="py-2.5 px-3 text-right">On Hand</th>
                    <th className="py-2.5 px-3 text-right">Avg Cost</th>
                    <th className="py-2.5 px-3 text-right">Locked Cash</th>
                    <th className="py-2.5 px-3">Last Sold</th>
                    <th className="py-2.5 px-3 text-right">Unsold</th>
                    <th className="py-2.5 px-4 text-right print:hidden">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.rows.map((r) => (
                    <tr key={r.itemId} className="hover:bg-[var(--bg-elevated)]/40">
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-[var(--text-main)]">{r.name}</div>
                        {r.sku && (
                          <div className="text-[11px] font-mono text-[var(--text-muted)]">
                            SKU: {r.sku}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[var(--text-muted)]">
                        {r.binLocation || "—"}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {r.stockQty} {r.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[var(--text-muted)]">
                        {formatINRStr(r.avgCost)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-[var(--text-main)]">
                        {formatINRStr(r.lockedValue)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[var(--text-muted)]">
                        {r.lastSoldDate || "Never sold"}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span
                          className={`px-2 py-0.5 rounded-[2px] font-mono text-[11px] font-semibold ${
                            r.daysUnsold >= 90
                              ? "bg-rose-500/10 text-rose-600"
                              : r.daysUnsold >= 60
                                ? "bg-amber-500/10 text-amber-600"
                                : "bg-[#F4F0F7] text-[#6B5B7B]"
                          }`}
                        >
                          {r.daysUnsold}d
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap print:hidden">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/accounting/items?search=${encodeURIComponent(r.sku || r.name)}`}
                            className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[11px] font-medium"
                          >
                            Clearance / Write-off
                          </Link>
                          <Link
                            href="/accounting/vendor-credits/new"
                            className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[11px] font-medium"
                          >
                            RTV
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
