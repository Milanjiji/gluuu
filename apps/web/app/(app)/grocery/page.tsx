"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, CalendarClock, PackagePlus, Trash2 } from "lucide-react";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface BatchRow {
  id: string;
  item_id: string;
  item_name: string;
  sku: string | null;
  unit: string;
  batch_number: string;
  expiry_date: string | null;
  qty_remaining: number;
  cost_price: number | null;
}

interface SimpleItem {
  id: string;
  name: string;
  unit: string;
  stock_qty: number;
  is_variant_parent?: boolean;
}

function getDaysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const target = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export default function GroceryHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [filter, setFilter] = useState<"active" | "expiring" | "expired">("active");
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [summary, setSummary] = useState({ expiredCount: 0, expiring7Count: 0, expiring30Count: 0 });
  const [items, setItems] = useState<SimpleItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [itemId, setItemId] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [qty, setQty] = useState("");
  const [addStock, setAddStock] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadBatches = async (currentFilter: "active" | "expiring" | "expired") => {
    const res = await fetch(`/api/accounting/grocery/batches?filter=${currentFilter}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const d = await res.json();
      setBatches(d.batches || []);
      if (d.summary) setSummary(d.summary);
    }
  };

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void Promise.all([
        fetch(`/api/accounting/grocery/batches?filter=${filter}`, { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/accounting/items?type=product&active=true&limit=200", {
          cache: "no-store",
        }).then((r) => (r.ok ? r.json() : null)),
      ])
        .then(([bData, iData]) => {
          if (!active) return;
          if (bData?.batches) setBatches(bData.batches);
          if (bData?.summary) setSummary(bData.summary);
          if (Array.isArray(iData?.items)) {
            setItems(iData.items.filter((i: SimpleItem) => !i.is_variant_parent));
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [filter]);

  if (storeType !== "grocery") {
    return (
      <main className="p-6 max-w-4xl mx-auto">
        <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-muted)]">
          Switch the left sidebar Store Type to <strong>Grocery &amp; Kirana</strong> to access Batch &amp; Expiry (FEFO) tracking.
        </div>
      </main>
    );
  }

  return (
    <main className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[var(--text-main)]">Grocery Hub — Batch &amp; Expiry (FEFO)</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Track batch numbers and expiry dates. Earliest-expiring batches are deducted automatically on Counter Billing.
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-[2px] border border-rose-500/30 bg-rose-500/10 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase text-rose-600">Expired Batches</p>
            <p className="text-xl font-bold font-mono text-rose-700 dark:text-rose-400">
              {summary.expiredCount}
            </p>
          </div>
          <AlertTriangle className="w-5 h-5 text-rose-500" />
        </div>
        <div className="p-3.5 rounded-[2px] border border-amber-500/30 bg-amber-500/10 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase text-amber-700 dark:text-amber-400">
              Expiring ≤ 7 Days
            </p>
            <p className="text-xl font-bold font-mono text-amber-700 dark:text-amber-300">
              {summary.expiring7Count}
            </p>
          </div>
          <CalendarClock className="w-5 h-5 text-amber-500" />
        </div>
        <div className="p-3.5 rounded-[2px] border border-[#F2C14E]/50 bg-[#F2C14E]/15 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase text-[#28282E] dark:text-[#F2C14E]">
              Expiring ≤ 30 Days
            </p>
            <p className="text-xl font-bold font-mono text-[#28282E] dark:text-[#F2C14E]">
              {summary.expiring30Count}
            </p>
          </div>
          <CalendarClock className="w-5 h-5 text-[#6B5B7B]" />
        </div>
      </div>

      {/* Add Batch Form */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!itemId || !batchNumber.trim() || !(Number(qty) > 0)) return;
          setSaving(true);
          try {
            const res = await fetch("/api/accounting/grocery/batches", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                itemId,
                batchNumber: batchNumber.trim(),
                expiryDate: expiryDate || null,
                qty: Number(qty),
                addStock,
              }),
            });
            if (res.ok) {
              setBatchNumber("");
              setExpiryDate("");
              setQty("");
              await loadBatches(filter);
            }
          } finally {
            setSaving(false);
          }
        }}
        className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
      >
        <div className="text-sm font-semibold">Add Batch / Expiry Intake</div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            required
            value={itemId}
            onChange={(e) => setItemId(e.target.value)}
            className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
          >
            <option value="">Select Grocery Item…</option>
            {items.map((it) => (
              <option key={it.id} value={it.id}>
                {it.name} ({it.stock_qty} {it.unit})
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            value={batchNumber}
            onChange={(e) => setBatchNumber(e.target.value)}
            placeholder="Batch # (e.g. B-DEC26)"
            className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
          />
          <input
            type="date"
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
            className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
          />
          <input
            type="number"
            required
            min={0.001}
            step="0.001"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder="Qty"
            className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
            <input
              type="checkbox"
              checked={addStock}
              onChange={(e) => setAddStock(e.target.checked)}
              className="accent-[#6B5B7B]"
            />
            <span>Also add this quantity to item stock</span>
          </label>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <PackagePlus className="w-3.5 h-3.5" />
            <span>{saving ? "Saving…" : "Save Batch"}</span>
          </button>
        </div>
      </form>

      {/* Filter Tabs + Batch Table */}
      <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
        <div className="flex items-center gap-1.5">
          {[
            { id: "active" as const, label: "All Active (FEFO Order)" },
            { id: "expiring" as const, label: "Expiring ≤ 30 Days" },
            { id: "expired" as const, label: "Expired" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-[2px] border cursor-pointer ${
                filter === t.id
                  ? "bg-[#6B5B7B] text-white border-[#6B5B7B]"
                  : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <p className="text-xs text-[var(--text-muted)] py-4">Loading batches…</p>
        ) : batches.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-4">No batches match this filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                  <th className="py-2 text-left">Item</th>
                  <th className="py-2 text-left">Batch #</th>
                  <th className="py-2 text-left">Expiry</th>
                  <th className="py-2 text-right">Qty Left</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => {
                  const days = getDaysUntil(b.expiry_date);
                  return (
                    <tr key={b.id} className="border-b border-[var(--border-subtle)]/50">
                      <td className="py-2.5 font-medium">{b.item_name}</td>
                      <td className="py-2.5 font-mono text-[var(--text-muted)]">{b.batch_number}</td>
                      <td className="py-2.5">
                        {b.expiry_date ? (
                          <span
                            className={`px-2 py-0.5 text-[10px] font-mono rounded-[2px] ${
                              days !== null && days < 0
                                ? "bg-rose-500/15 text-rose-600"
                                : days !== null && days <= 7
                                  ? "bg-amber-500/15 text-amber-700"
                                  : "bg-[var(--bg-elevated)] text-[var(--text-main)]"
                            }`}
                          >
                            {b.expiry_date.slice(0, 10)}
                            {days !== null
                              ? days < 0
                                ? ` (Expired ${Math.abs(days)}d ago)`
                                : ` (${days}d left)`
                              : ""}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold">
                        {b.qty_remaining} {b.unit}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await fetch("/api/accounting/grocery/batches", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ id: b.id, deductStock: true }),
                            });
                            if (res.ok) await loadBatches(filter);
                          }}
                          className="px-2 py-1 text-[10px] rounded-[2px] border border-rose-500/30 text-rose-600 hover:bg-rose-500/10 inline-flex items-center gap-1 cursor-pointer"
                          title="Write off batch and deduct from stock"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Write Off</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
