"use client";

import React, { useEffect, useState } from "react";
import { CalendarClock, ClipboardList, PackagePlus, Trash2 } from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface RegisterEntry {
  invoiceId: string;
  invoiceNumber: string;
  issueDate: string;
  patientName: string | null;
  doctorName: string | null;
  prescriptionNumber: string | null;
  total: number;
  scheduleHItems: string[];
}

interface BatchRow {
  id: string;
  item_name: string;
  unit: string;
  batch_number: string;
  expiry_date: string | null;
  qty_remaining: number;
}

interface SimpleItem {
  id: string;
  name: string;
  unit: string;
  stock_qty: number;
  is_variant_parent?: boolean;
}

export default function PharmacyHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"register" | "batches">("register");
  const [loading, setLoading] = useState(true);

  const [entries, setEntries] = useState<RegisterEntry[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [items, setItems] = useState<SimpleItem[]>([]);

  const [itemId, setItemId] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [qty, setQty] = useState("");
  const [savingBatch, setSavingBatch] = useState(false);

  const loadBatches = async () => {
    const res = await fetch("/api/accounting/grocery/batches?filter=active", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      if (d?.batches) setBatches(d.batches);
    }
  };

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void Promise.all([
        fetch("/api/accounting/pharmacy/register", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/accounting/grocery/batches?filter=active", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/accounting/items?type=product&active=true&limit=200", {
          cache: "no-store",
        }).then((r) => (r.ok ? r.json() : null)),
      ])
        .then(([rData, bData, iData]) => {
          if (!active) return;
          if (rData?.entries) setEntries(rData.entries);
          if (bData?.batches) setBatches(bData.batches);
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
  }, []);

  if (storeType !== "pharmacy") {
    return (
      <main className="p-6 max-w-4xl mx-auto">
        <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-muted)]">
          Switch Business Sector to <strong>Healthcare &amp; Pharmacy</strong> to access the Schedule H Prescription Register and Medicine Batch/Expiry tracking.
        </div>
      </main>
    );
  }

  return (
    <main className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-main)]">Pharmacy Hub</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Schedule H / Rx prescription register and FEFO medicine batch &amp; expiry tracking.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {[
            { id: "register" as const, label: "Schedule H Register", icon: ClipboardList },
            { id: "batches" as const, label: "Batch & Expiry (FEFO)", icon: CalendarClock },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer ${
                  tab === t.id
                    ? "bg-[#6B5B7B] text-white"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-xs text-[var(--text-muted)]">Loading pharmacy workspace…</div>
      ) : tab === "register" ? (
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          <h2 className="text-sm font-semibold">Schedule H / Prescription Register</h2>
          {entries.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No prescription or Schedule H bills recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                    <th className="py-2 text-left">Date / Bill</th>
                    <th className="py-2 text-left">Patient</th>
                    <th className="py-2 text-left">Doctor / Rx #</th>
                    <th className="py-2 text-left">Schedule H Items</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e.invoiceId} className="border-b border-[var(--border-subtle)]/50">
                      <td className="py-2.5">
                        <div className="font-mono font-semibold text-[#6B5B7B]">{e.invoiceNumber}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">{e.issueDate.slice(0, 10)}</div>
                      </td>
                      <td className="py-2.5">{e.patientName || "—"}</td>
                      <td className="py-2.5">
                        <div>{e.doctorName || "—"}</div>
                        {e.prescriptionNumber && (
                          <div className="text-[11px] font-mono text-[var(--text-muted)]">
                            Rx: {e.prescriptionNumber}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 text-[11px]">
                        {e.scheduleHItems.length > 0 ? e.scheduleHItems.join(", ") : "—"}
                      </td>
                      <td className="py-2.5 text-right font-mono">{formatINR(e.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!itemId || !batchNumber.trim() || !(Number(qty) > 0)) return;
              setSavingBatch(true);
              try {
                const res = await fetch("/api/accounting/grocery/batches", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    itemId,
                    batchNumber: batchNumber.trim(),
                    expiryDate: expiryDate || null,
                    qty: Number(qty),
                    addStock: true,
                  }),
                });
                if (res.ok) {
                  setBatchNumber("");
                  setExpiryDate("");
                  setQty("");
                  await loadBatches();
                }
              } finally {
                setSavingBatch(false);
              }
            }}
            className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
          >
            <div className="text-sm font-semibold">Add Medicine Batch / Expiry</div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select
                required
                value={itemId}
                onChange={(e) => setItemId(e.target.value)}
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="">Select Medicine…</option>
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
                placeholder="Batch # *"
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
                placeholder="Qty *"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingBatch}
                className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PackagePlus className="w-3.5 h-3.5" />
                <span>{savingBatch ? "Saving…" : "Save Batch"}</span>
              </button>
            </div>
          </form>

          <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
            {batches.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No active medicine batches.</p>
            ) : (
              batches.map((b) => (
                <div
                  key={b.id}
                  className="p-2.5 rounded-[2px] border border-[var(--border-subtle)] flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-semibold">{b.item_name}</span>
                    <span className="font-mono text-[var(--text-muted)] ml-2">Batch: {b.batch_number}</span>
                    {b.expiry_date && (
                      <span className="ml-2 text-[11px] font-mono text-[#6B5B7B]">
                        Exp: {b.expiry_date.slice(0, 10)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold">
                      {b.qty_remaining} {b.unit}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch("/api/accounting/grocery/batches", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ id: b.id, deductStock: true }),
                        });
                        if (res.ok) await loadBatches();
                      }}
                      className="text-rose-500 hover:opacity-75 cursor-pointer"
                      title="Write off batch"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </main>
  );
}
