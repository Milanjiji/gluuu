"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Factory,
  Layers,
  Play,
  Plus,
  Printer,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface SimpleItem {
  id: string;
  name: string;
  unit: string;
  stock_quantity: number;
  purchase_price: number;
  type?: string;
  is_variant_parent?: boolean;
}

interface BomLine {
  id: string;
  raw_item_id: string;
  raw_item_name: string;
  raw_item_unit: string;
  raw_stock_qty: number;
  raw_purchase_price: number;
  qty_required: number;
  wastage_pct: number;
}

interface Bom {
  id: string;
  bom_code: string;
  finished_item_id: string;
  finished_item_name: string;
  finished_item_unit: string;
  finished_stock_qty: number;
  output_qty: number;
  overhead_cost: number;
  estimated_raw_cost: number;
  estimated_unit_cost: number;
  notes: string | null;
  items: BomLine[];
}

interface MfgOrder {
  id: string;
  batch_number: string;
  bom_id: string;
  bom_code: string;
  finished_item_id: string;
  finished_item_name: string;
  finished_item_unit: string;
  batches_count: number;
  target_qty: number;
  actual_qty: number | null;
  scrap_qty: number;
  overhead_cost: number;
  raw_cost_total: number;
  unit_cost: number;
  planned_date: string;
  status: "planned" | "in_progress" | "completed" | "cancelled";
  notes: string | null;
}

export default function ManufacturingHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"orders" | "boms" | "mrp">("orders");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [items, setItems] = useState<SimpleItem[]>([]);
  const [boms, setBoms] = useState<Bom[]>([]);
  const [orders, setOrders] = useState<MfgOrder[]>([]);

  // BOM form
  const [finishedItemId, setFinishedItemId] = useState("");
  const [outputQty, setOutputQty] = useState("1");
  const [bomOverhead, setBomOverhead] = useState("0");
  const [bomNotes, setBomNotes] = useState("");
  const [bomLines, setBomLines] = useState<
    Array<{ rawItemId: string; qtyRequired: string; wastagePct: string }>
  >([{ rawItemId: "", qtyRequired: "1", wastagePct: "0" }]);

  // Production Order form
  const [orderBomId, setOrderBomId] = useState("");
  const [batchesCount, setBatchesCount] = useState("1");
  const [plannedDate, setPlannedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [orderNotes, setOrderNotes] = useState("");

  // Complete modal
  const [completeTarget, setCompleteTarget] = useState<MfgOrder | null>(null);
  const [actualQty, setActualQty] = useState("");
  const [scrapQty, setScrapQty] = useState("0");
  const [finalOverhead, setFinalOverhead] = useState("0");
  const [updateItemCost, setUpdateItemCost] = useState(true);
  const [allowShortStock, setAllowShortStock] = useState(false);
  const [jobCardOrder, setJobCardOrder] = useState<MfgOrder | null>(null);

  async function refreshAll() {
    setError(null);
    const [iRes, bRes, oRes] = await Promise.all([
      fetch("/api/accounting/items?limit=500"),
      fetch("/api/accounting/manufacturing/boms"),
      fetch("/api/accounting/manufacturing/orders"),
    ]);
    const iJson = await iRes.json();
    const bJson = await bRes.json();
    const oJson = await oRes.json();

    if (iJson.success) {
      const list = ((iJson.items || []) as SimpleItem[]).filter(
        (x) => !x.is_variant_parent && x.type !== "service"
      );
      setItems(list);
      if (list.length) {
        setFinishedItemId((prev) => prev || list[0].id);
        setBomLines((prev) =>
          prev.map((l, idx) =>
            idx === 0 && !l.rawItemId ? { ...l, rawItemId: (list[1] ?? list[0]).id } : l
          )
        );
      }
    }
    if (bJson.success) {
      const bList = (bJson.boms || []) as Bom[];
      setBoms(bList);
      if (bList.length) {
        setOrderBomId((prev) => prev || bList[0].id);
      }
    }
    if (oJson.success) setOrders(oJson.orders || []);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [iRes, bRes, oRes] = await Promise.all([
          fetch("/api/accounting/items?limit=500"),
          fetch("/api/accounting/manufacturing/boms"),
          fetch("/api/accounting/manufacturing/orders"),
        ]);
        const iJson = await iRes.json();
        const bJson = await bRes.json();
        const oJson = await oRes.json();
        if (!active) return;

        if (iJson.success) {
          const list = ((iJson.items || []) as SimpleItem[]).filter(
            (x) => !x.is_variant_parent && x.type !== "service"
          );
          setItems(list);
          if (list.length) {
            setFinishedItemId((prev) => prev || list[0].id);
            setBomLines((prev) =>
              prev.map((l, idx) =>
                idx === 0 && !l.rawItemId ? { ...l, rawItemId: (list[1] ?? list[0]).id } : l
              )
            );
          }
        }
        if (bJson.success) {
          const bList = (bJson.boms || []) as Bom[];
          setBoms(bList);
          if (bList.length) {
            setOrderBomId((prev) => prev || bList[0].id);
          }
        }
        if (oJson.success) setOrders(oJson.orders || []);
      } catch {
        if (active) setError("Failed to load manufacturing data");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const kpis = useMemo(() => {
    const planned = orders.filter((o) => o.status === "planned").length;
    const inProgress = orders.filter((o) => o.status === "in_progress").length;
    const completed = orders.filter((o) => o.status === "completed");
    const totalProduced = completed.reduce((s, o) => s + (o.actual_qty ?? 0), 0);
    return {
      boms: boms.length,
      planned,
      inProgress,
      completed: completed.length,
      totalProduced,
    };
  }, [boms, orders]);

  const mrpRows = useMemo(() => {
    const plannedOrders = orders.filter((o) => o.status === "planned");
    const reqMap = new Map<
      string,
      { rawItemId: string; name: string; unit: string; inStock: number; totalNeeded: number }
    >();

    for (const ord of plannedOrders) {
      const bom = boms.find((b) => b.id === ord.bom_id);
      if (!bom) continue;
      for (const line of bom.items) {
        const need = line.qty_required * (1 + line.wastage_pct / 100) * ord.batches_count;
        const existing = reqMap.get(line.raw_item_id);
        if (existing) {
          existing.totalNeeded += need;
        } else {
          reqMap.set(line.raw_item_id, {
            rawItemId: line.raw_item_id,
            name: line.raw_item_name,
            unit: line.raw_item_unit,
            inStock: line.raw_stock_qty,
            totalNeeded: need,
          });
        }
      }
    }
    return Array.from(reqMap.values()).map((r) => ({
      ...r,
      totalNeeded: Number(r.totalNeeded.toFixed(3)),
      shortage: Number(Math.max(0, r.totalNeeded - r.inStock).toFixed(3)),
    }));
  }, [orders, boms]);

  async function handleCreateBom(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const validLines = bomLines
      .filter((l) => l.rawItemId && Number(l.qtyRequired) > 0)
      .map((l) => ({
        rawItemId: l.rawItemId,
        qtyRequired: Number(l.qtyRequired),
        wastagePct: Number(l.wastagePct) || 0,
      }));
    if (!finishedItemId || validLines.length === 0) {
      setError("Select a finished good and at least one raw material");
      return;
    }
    const res = await fetch("/api/accounting/manufacturing/boms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        finishedItemId,
        outputQty: Number(outputQty) || 1,
        overheadCost: Number(bomOverhead) || 0,
        notes: bomNotes.trim() || null,
        items: validLines,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not create BOM");
      return;
    }
    setBomNotes("");
    await refreshAll();
  }

  async function handleDeleteBom(id: string) {
    setError(null);
    const res = await fetch(`/api/accounting/manufacturing/boms?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not delete BOM");
      return;
    }
    await refreshAll();
  }

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!orderBomId) return;
    setError(null);
    const res = await fetch("/api/accounting/manufacturing/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bomId: orderBomId,
        batchesCount: Number(batchesCount) || 1,
        plannedDate,
        notes: orderNotes.trim() || null,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not plan batch");
      return;
    }
    setOrderNotes("");
    await refreshAll();
  }

  async function handleStartOrder(id: string, allowShortStock = false) {
    setError(null);
    const res = await fetch("/api/accounting/manufacturing/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "start", id, allowShortStock }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not start production");
      return;
    }
    await refreshAll();
  }

  async function handleCancelOrder(id: string) {
    setError(null);
    const res = await fetch("/api/accounting/manufacturing/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", id }),
    });
    if (res.ok) await refreshAll();
  }

  async function handleCompleteOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!completeTarget) return;
    setError(null);
    const res = await fetch("/api/accounting/manufacturing/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "complete",
        id: completeTarget.id,
        actualQty: Number(actualQty) || completeTarget.target_qty,
        scrapQty: Number(scrapQty) || 0,
        overheadCost: Number(finalOverhead) || 0,
        updateItemCost,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not complete production");
      return;
    }
    setCompleteTarget(null);
    await refreshAll();
  }

  const badgeClass = (st: string) => {
    if (st === "completed")
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    if (st === "in_progress")
      return "bg-[#6B5B7B]/15 text-[#6B5B7B] border-[#6B5B7B]/30";
    if (st === "planned")
      return "bg-[#F2C14E]/20 text-[#9c6f00] dark:text-[#F2C14E] border-[#F2C14E]/40";
    return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center">
            <Factory className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-main)]">
              Small Manufacturing &amp; Assembly
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Bill of Materials (BOM), raw material consumption, production batches &amp; unit costing
              {storeType !== "manufacturing"
                ? " (Switch Store Type to Manufacturing for sidebar shortcut)"
                : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1 rounded-[2px]">
          {(
            [
              { id: "orders", label: "Production Batches", icon: ClipboardList },
              { id: "boms", label: "Bill of Materials", icon: Layers },
              { id: "mrp", label: "Material Readiness", icon: AlertTriangle },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[2px] cursor-pointer ${
                  tab === t.id
                    ? "bg-[#6B5B7B] text-white"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: "Active BOMs", val: String(kpis.boms) },
          { label: "Planned Batches", val: String(kpis.planned), tone: "text-[#DFAC37]" },
          { label: "In Progress", val: String(kpis.inProgress), tone: "text-[#6B5B7B]" },
          { label: "Completed Batches", val: String(kpis.completed), tone: "text-emerald-600 dark:text-emerald-400" },
          { label: "Units Produced", val: String(kpis.totalProduced), tone: "text-[#F2C14E]" },
        ].map((k) => (
          <div
            key={k.label}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-3"
          >
            <div className="text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
              {k.label}
            </div>
            <div className={`text-lg font-semibold mt-0.5 ${k.tone || "text-[var(--text-main)]"}`}>
              {k.val}
            </div>
          </div>
        ))}
      </div>

      {error && (
        <div className="border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs px-3 py-2 rounded-[2px]">
          {error}
        </div>
      )}

      {/* TAB 1: PRODUCTION BATCHES */}
      {tab === "orders" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateOrder}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit text-xs"
          >
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#F2C14E]" />
              Plan Production Batch
            </h2>
            {boms.length === 0 ? (
              <div className="text-[var(--text-muted)] space-y-2">
                <p>Create a Bill of Materials (BOM) first.</p>
                <button
                  type="button"
                  onClick={() => setTab("boms")}
                  className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
                >
                  Create BOM
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">BOM / Recipe *</label>
                  <select
                    value={orderBomId}
                    onChange={(e) => setOrderBomId(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  >
                    {boms.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bom_code} — {b.finished_item_name} ({b.output_qty} {b.finished_item_unit}/batch)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Batches Count</label>
                    <input
                      type="number"
                      min="0.1"
                      step="0.5"
                      value={batchesCount}
                      onChange={(e) => setBatchesCount(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Planned Date</label>
                    <input
                      type="date"
                      value={plannedDate}
                      onChange={(e) => setPlannedDate(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Notes</label>
                  <input
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder="Shift A, customer order..."
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium cursor-pointer"
                >
                  Create Production Batch
                </button>
              </>
            )}
          </form>

          <div className="lg:col-span-2 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Production Orders ({orders.length})</h2>
              <label className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowShortStock}
                  onChange={(e) => setAllowShortStock(e.target.checked)}
                />
                Allow starting with short raw stock
              </label>
            </div>
            {loading ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">Loading batches...</p>
            ) : orders.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">No production batches yet.</p>
            ) : (
              <div className="space-y-2.5">
                {orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-semibold text-[#6B5B7B]">
                          {ord.batch_number}
                        </span>
                        <span className="text-sm font-medium">{ord.finished_item_name}</span>
                        <span className="text-xs text-[var(--text-muted)]">({ord.bom_code})</span>
                      </div>
                      <span
                        className={`text-[10px] px-2 py-0.5 border rounded-[2px] uppercase font-medium ${badgeClass(
                          ord.status
                        )}`}
                      >
                        {ord.status.replace("_", " ")}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-[var(--text-muted)]">
                      <div>
                        <span className="block text-[10px] uppercase">Target</span>
                        <span className="text-[var(--text-main)] font-medium">
                          {ord.target_qty} {ord.finished_item_unit} ({ord.batches_count}x)
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase">Planned</span>
                        <span className="text-[var(--text-main)]">{ord.planned_date}</span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase">Produced / Scrap</span>
                        <span className="text-[var(--text-main)] font-medium">
                          {ord.actual_qty !== null ? `${ord.actual_qty} (${ord.scrap_qty} scrap)` : "—"}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase">Unit Cost</span>
                        <span className="text-[var(--text-main)] font-semibold">
                          {ord.unit_cost > 0 ? formatINR(ord.unit_cost) : "—"}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border-subtle)]">
                      {ord.status === "planned" && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleStartOrder(ord.id, allowShortStock)}
                            className="px-2.5 py-1 text-xs rounded-[2px] bg-[#6B5B7B] text-white flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            Start &amp; Deduct Raw Stock
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCancelOrder(ord.id)}
                            className="px-2.5 py-1 text-xs rounded-[2px] border border-rose-500/30 text-rose-500 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                      {(ord.status === "planned" || ord.status === "in_progress") && (
                        <button
                          type="button"
                          onClick={() => setJobCardOrder(ord)}
                          className="px-2.5 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          Print Job Card
                        </button>
                      )}
                      {ord.status === "in_progress" && (
                        <button
                          type="button"
                          onClick={() => {
                            setCompleteTarget(ord);
                            setActualQty(String(ord.target_qty));
                            setScrapQty("0");
                            setFinalOverhead(String(ord.overhead_cost));
                            setUpdateItemCost(true);
                          }}
                          className="px-2.5 py-1 text-xs rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          Complete &amp; Add Finished Stock
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: BILL OF MATERIALS */}
      {tab === "boms" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateBom}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit text-xs"
          >
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#F2C14E]" />
              New Bill of Materials (BOM)
            </h2>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Finished Good *</label>
              <select
                value={finishedItemId}
                onChange={(e) => setFinishedItemId(e.target.value)}
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              >
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({it.unit})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Output Qty / Batch</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={outputQty}
                  onChange={(e) => setOutputQty(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Overhead / Batch (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={bomOverhead}
                  onChange={(e) => setBomOverhead(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[var(--text-muted)] font-medium">Raw Materials *</label>
                <button
                  type="button"
                  onClick={() =>
                    setBomLines((prev) => [
                      ...prev,
                      { rawItemId: items[0]?.id || "", qtyRequired: "1", wastagePct: "0" },
                    ])
                  }
                  className="text-[#6B5B7B] hover:underline cursor-pointer"
                >
                  + Add Material
                </button>
              </div>
              {bomLines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                  <select
                    value={line.rawItemId}
                    onChange={(e) =>
                      setBomLines((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, rawItemId: e.target.value } : x))
                      )
                    }
                    className="col-span-6 px-2 py-1.5 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  >
                    {items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name} ({it.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={line.qtyRequired}
                    onChange={(e) =>
                      setBomLines((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, qtyRequired: e.target.value } : x))
                      )
                    }
                    placeholder="Qty"
                    className="col-span-3 px-2 py-1.5 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                  <input
                    type="number"
                    min="0"
                    max="99"
                    value={line.wastagePct}
                    onChange={(e) =>
                      setBomLines((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, wastagePct: e.target.value } : x))
                      )
                    }
                    placeholder="Waste%"
                    className="col-span-2 px-1.5 py-1.5 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                  {bomLines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setBomLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 text-rose-500 cursor-pointer flex justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <input
              value={bomNotes}
              onChange={(e) => setBomNotes(e.target.value)}
              placeholder="Process notes (optional)"
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />

            <button
              type="submit"
              className="w-full py-2 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium cursor-pointer"
            >
              Save BOM
            </button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            {boms.map((b) => (
              <div
                key={b.id}
                className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-mono text-[#6B5B7B] font-semibold mr-2">{b.bom_code}</span>
                    <strong className="text-sm">{b.finished_item_name}</strong>
                    <span className="text-[var(--text-muted)] ml-2">
                      Output: {b.output_qty} {b.finished_item_unit} • Est. Unit Cost:{" "}
                      <strong className="text-[#F2C14E]">{formatINR(b.estimated_unit_cost)}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteBom(b.id)}
                    className="text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {b.items.map((l) => (
                    <div key={l.id} className="py-1.5 flex justify-between text-[var(--text-muted)]">
                      <span>
                        {l.raw_item_name} — {l.qty_required} {l.raw_item_unit}
                        {l.wastage_pct > 0 ? ` (+${l.wastage_pct}% waste)` : ""}
                      </span>
                      <span>In Stock: {l.raw_stock_qty} {l.raw_item_unit}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: MATERIAL READINESS (MRP) */}
      {tab === "mrp" && (
        <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
          <h2 className="text-sm font-semibold">
            Raw Material Readiness for Planned Batches
          </h2>
          {mrpRows.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">
              No planned batches waiting for raw materials.
            </p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-left text-[var(--text-muted)]">
                  <th className="py-2">Raw Material</th>
                  <th className="py-2 text-right">Needed</th>
                  <th className="py-2 text-right">In Stock</th>
                  <th className="py-2 text-right">Status / Shortage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {mrpRows.map((r) => (
                  <tr key={r.rawItemId}>
                    <td className="py-2 font-medium">{r.name}</td>
                    <td className="py-2 text-right">
                      {r.totalNeeded} {r.unit}
                    </td>
                    <td className="py-2 text-right">
                      {r.inStock} {r.unit}
                    </td>
                    <td className="py-2 text-right">
                      {r.shortage > 0 ? (
                        <div className="inline-flex items-center gap-2">
                          <span className="text-rose-500 font-semibold">
                            Short by {r.shortage} {r.unit}
                          </span>
                          <Link
                            href="/accounting/purchase-orders/new"
                            className="px-2 py-0.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium inline-flex items-center gap-1"
                          >
                            <ShoppingCart className="w-3 h-3" />
                            Order PO
                          </Link>
                        </div>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          Ready
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* COMPLETE BATCH MODAL */}
      {completeTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCompleteOrder}
            className="w-full max-w-sm border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold">
              Complete Batch {completeTarget.batch_number}
            </h3>
            <p className="text-[var(--text-muted)]">
              {completeTarget.finished_item_name} (Target: {completeTarget.target_qty}{" "}
              {completeTarget.finished_item_unit})
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Actual Output Qty</label>
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  required
                  value={actualQty}
                  onChange={(e) => setActualQty(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Scrap / Wastage Qty</label>
                <input
                  type="number"
                  min="0"
                  step="0.001"
                  value={scrapQty}
                  onChange={(e) => setScrapQty(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Final Labour &amp; Overhead (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={finalOverhead}
                onChange={(e) => setFinalOverhead(e.target.value)}
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={updateItemCost}
                onChange={(e) => setUpdateItemCost(e.target.checked)}
              />
              Update item cost price with calculated unit cost
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCompleteTarget(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
              >
                Complete &amp; Add Stock
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PRINTABLE BATCH JOB CARD MODAL */}
      {jobCardOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg border border-[var(--border-subtle)] bg-white text-[#28282E] rounded-[2px] p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-start justify-between border-b border-zinc-200 pb-3">
              <div>
                <div className="text-[11px] font-mono text-[#6B5B7B] font-semibold">
                  PRODUCTION JOB CARD • {jobCardOrder.batch_number}
                </div>
                <h3 className="text-base font-bold mt-0.5">{jobCardOrder.finished_item_name}</h3>
                <p className="text-zinc-600">
                  BOM: {jobCardOrder.bom_code} • Target: {jobCardOrder.target_qty}{" "}
                  {jobCardOrder.finished_item_unit} ({jobCardOrder.batches_count}x) • Date:{" "}
                  {jobCardOrder.planned_date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium flex items-center gap-1 cursor-pointer print:hidden"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-zinc-500">
                  <th className="py-1.5">Raw Material to Issue</th>
                  <th className="py-1.5 text-right">Qty Needed (incl. waste)</th>
                  <th className="py-1.5 text-right">Issued Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {(boms.find((b) => b.id === jobCardOrder.bom_id)?.items || []).map((l) => {
                  const need = Number(
                    (l.qty_required * (1 + l.wastage_pct / 100) * jobCardOrder.batches_count).toFixed(3)
                  );
                  return (
                    <tr key={l.id}>
                      <td className="py-2 font-medium">{l.raw_item_name}</td>
                      <td className="py-2 text-right">
                        {need} {l.raw_item_unit}
                      </td>
                      <td className="py-2 text-right font-mono">[   ]</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-zinc-200 text-[11px] text-zinc-600">
              <div>Actual Produced: ________________</div>
              <div>Scrap / Wastage: ________________</div>
            </div>
            <div className="flex justify-end print:hidden">
              <button
                type="button"
                onClick={() => setJobCardOrder(null)}
                className="px-3 py-1.5 rounded-[2px] border border-zinc-300 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
