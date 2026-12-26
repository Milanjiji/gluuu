"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, BookOpen, CalendarClock, PackagePlus, Trash2 } from "lucide-react";
import { formatINR } from "@/components/accounting/format";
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

interface KhataCustomerRow {
  id: string;
  name: string;
  phone: string | null;
  khata_credit_limit: number | null;
  unpaid_amount: number;
  unpaid_bills_count: number;
  last_bill_date: string | null;
}

export default function GroceryHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [hubTab, setHubTab] = useState<"batches" | "khata">("batches");
  const [filter, setFilter] = useState<"active" | "expiring" | "expired">("active");
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [summary, setSummary] = useState({ expiredCount: 0, expiring7Count: 0, expiring30Count: 0 });
  const [items, setItems] = useState<SimpleItem[]>([]);
  const [khataCustomers, setKhataCustomers] = useState<KhataCustomerRow[]>([]);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [editingLimitId, setEditingLimitId] = useState<string | null>(null);
  const [limitInput, setLimitInput] = useState("");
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

  const loadKhata = async () => {
    const res = await fetch("/api/accounting/grocery/khata", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      if (d?.customers) setKhataCustomers(d.customers);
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
        fetch("/api/accounting/grocery/khata", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
      ])
        .then(([bData, iData, kData]) => {
          if (!active) return;
          if (bData?.batches) setBatches(bData.batches);
          if (bData?.summary) setSummary(bData.summary);
          if (Array.isArray(iData?.items)) {
            setItems(iData.items.filter((i: SimpleItem) => !i.is_variant_parent));
          }
          if (kData?.customers) setKhataCustomers(kData.customers);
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-main)]">Grocery Hub</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Batch &amp; Expiry (FEFO) tracking and Kirana Monthly Khata credit ledger.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <button
            type="button"
            onClick={() => setHubTab("batches")}
            className={`px-3 py-1.5 text-xs font-medium rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer ${
              hubTab === "batches"
                ? "bg-[#6B5B7B] text-white"
                : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Batch &amp; Expiry</span>
          </button>
          <button
            type="button"
            onClick={() => setHubTab("khata")}
            className={`px-3 py-1.5 text-xs font-medium rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer ${
              hubTab === "khata"
                ? "bg-[#6B5B7B] text-white"
                : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Kirana Khata</span>
          </button>
        </div>
      </div>

      {hubTab === "khata" ? (
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Kirana Monthly Khata (Customer Credit Book)</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Set monthly credit limits and settle unpaid customer Khata bills in 1 click.
              </p>
            </div>
            <div className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E]/20 text-xs font-mono font-semibold text-[#28282E] dark:text-[#F2C14E]">
              Total Due: {formatINR(khataCustomers.reduce((s, c) => s + c.unpaid_amount, 0))}
            </div>
          </div>

          {khataCustomers.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-4">No customers found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                    <th className="py-2 text-left">Customer</th>
                    <th className="py-2 text-right">Unpaid Bills</th>
                    <th className="py-2 text-right">Credit Limit</th>
                    <th className="py-2 text-right">Khata Due</th>
                    <th className="py-2 text-right">Settle</th>
                  </tr>
                </thead>
                <tbody>
                  {khataCustomers.map((c) => (
                    <tr key={c.id} className="border-b border-[var(--border-subtle)]/50">
                      <td className="py-2.5">
                        <div className="font-medium">{c.name}</div>
                        {c.phone && <div className="text-[11px] text-[var(--text-muted)]">{c.phone}</div>}
                      </td>
                      <td className="py-2.5 text-right font-mono">{c.unpaid_bills_count}</td>
                      <td className="py-2.5 text-right font-mono">
                        {editingLimitId === c.id ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              value={limitInput}
                              onChange={(e) => setLimitInput(e.target.value)}
                              placeholder="No limit"
                              className="w-20 px-1.5 py-0.5 text-xs rounded-[2px] border border-[#6B5B7B] bg-[var(--bg-canvas)] text-right"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const val = limitInput.trim() === "" ? null : Number(limitInput);
                                const res = await fetch("/api/accounting/grocery/khata", {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ customerId: c.id, creditLimit: val }),
                                });
                                if (res.ok) {
                                  setEditingLimitId(null);
                                  await loadKhata();
                                }
                              }}
                              className="px-1.5 py-0.5 text-[10px] rounded-[2px] bg-[#6B5B7B] text-white cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLimitId(c.id);
                              setLimitInput(c.khata_credit_limit !== null ? String(c.khata_credit_limit) : "");
                            }}
                            className="hover:underline text-[#6B5B7B] cursor-pointer"
                          >
                            {c.khata_credit_limit !== null ? formatINR(c.khata_credit_limit) : "Set limit"}
                          </button>
                        )}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold">
                        <span className={c.unpaid_amount > 0 ? "text-rose-600" : "text-emerald-600"}>
                          {formatINR(c.unpaid_amount)}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        {c.unpaid_amount > 0 ? (
                          <div className="inline-flex items-center gap-1">
                            {(["cash", "upi"] as const).map((m) => (
                              <button
                                key={m}
                                type="button"
                                disabled={settlingId === c.id}
                                onClick={async () => {
                                  setSettlingId(c.id);
                                  try {
                                    const res = await fetch("/api/accounting/grocery/khata", {
                                      method: "POST",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ customerId: c.id, method: m }),
                                    });
                                    if (res.ok) await loadKhata();
                                  } finally {
                                    setSettlingId(null);
                                  }
                                }}
                                className="px-2 py-1 text-[10px] uppercase font-mono rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {m}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[11px] text-[var(--text-muted)]">Settled</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <>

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
        </>
      )}
    </main>
  );
}
