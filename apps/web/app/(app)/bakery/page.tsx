"use client";

import React, { useEffect, useState } from "react";
import { CakeSlice, CalendarClock, Layers, PackagePlus, Plus, Trash2 } from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface CakeOrderRow {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string | null;
  cake_details: string;
  weight_kg: number | null;
  cake_message: string | null;
  pickup_at: string | null;
  advance_paid: number;
  status: "booked" | "baking" | "ready" | "delivered";
}

interface BatchRow {
  id: string;
  item_name: string;
  unit: string;
  batch_number: string;
  expiry_date: string | null;
  qty_remaining: number;
}

interface ComboRow {
  id: string;
  name: string;
  sale_price: number;
  components: Array<{ name: string; qty: number }>;
}

interface SimpleItem {
  id: string;
  name: string;
  unit: string;
  stock_qty: number;
  is_variant_parent?: boolean;
}

export default function BakeryHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"orders" | "batches" | "boxes">("orders");
  const [loading, setLoading] = useState(true);

  const [orders, setOrders] = useState<CakeOrderRow[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [combos, setCombos] = useState<ComboRow[]>([]);
  const [items, setItems] = useState<SimpleItem[]>([]);

  // Cake pre-order state
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [cakeDetails, setCakeDetails] = useState("");
  const [weightKg, setWeightKg] = useState("1");
  const [cakeMsg, setCakeMsg] = useState("");
  const [pickupAt, setPickupAt] = useState("");
  const [advance, setAdvance] = useState("0");
  const [savingOrder, setSavingOrder] = useState(false);

  // Batch state
  const [batchItemId, setBatchItemId] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [batchQty, setBatchQty] = useState("");
  const [savingBatch, setSavingBatch] = useState(false);

  // Sweet box state
  const [boxName, setBoxName] = useState("");
  const [boxPrice, setBoxPrice] = useState("");
  const [comp1, setComp1] = useState("");
  const [comp2, setComp2] = useState("");
  const [savingBox, setSavingBox] = useState(false);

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
        fetch("/api/accounting/bakery/orders", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/accounting/grocery/batches?filter=active", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/accounting/apparel/combos", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/accounting/items?type=product&active=true&limit=200", {
          cache: "no-store",
        }).then((r) => (r.ok ? r.json() : null)),
      ])
        .then(([oData, bData, cData, iData]) => {
          if (!active) return;
          if (oData?.orders) setOrders(oData.orders);
          if (bData?.batches) setBatches(bData.batches);
          if (cData?.combos) setCombos(cData.combos);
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

  if (storeType !== "bakery") {
    return (
      <main className="p-6 max-w-4xl mx-auto">
        <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-muted)]">
          Switch Business Sector to <strong>Food &amp; Hospitality → Bakeries &amp; Sweet Shops</strong> to access Cake Pre-Orders, Fresh Batches, and Assorted Sweet Boxes.
        </div>
      </main>
    );
  }

  return (
    <main className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-main)]">Bakery &amp; Sweet Shop Hub</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Custom cake pre-orders, daily fresh batch shelf-life (FEFO), and assorted sweet boxes.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {[
            { id: "orders" as const, label: "Cake Pre-Orders", icon: CakeSlice },
            { id: "batches" as const, label: "Fresh Batches", icon: CalendarClock },
            { id: "boxes" as const, label: "Sweet Boxes", icon: Layers },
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
        <div className="p-8 text-xs text-[var(--text-muted)]">Loading bakery workspace…</div>
      ) : tab === "orders" ? (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!custName.trim() || !cakeDetails.trim()) return;
              setSavingOrder(true);
              try {
                const res = await fetch("/api/accounting/bakery/orders", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    customerName: custName.trim(),
                    customerPhone: custPhone.trim() || null,
                    cakeDetails: cakeDetails.trim(),
                    weightKg: weightKg.trim() !== "" ? Number(weightKg) : null,
                    cakeMessage: cakeMsg.trim() || null,
                    pickupAt: pickupAt.trim() || null,
                    advancePaid: Number(advance) || 0,
                  }),
                });
                const d = await res.json();
                if (res.ok && d.order) {
                  setOrders((prev) => [d.order, ...prev]);
                  setCustName("");
                  setCustPhone("");
                  setCakeDetails("");
                  setCakeMsg("");
                  setPickupAt("");
                  setAdvance("0");
                }
              } finally {
                setSavingOrder(false);
              }
            }}
            className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
          >
            <div className="text-sm font-semibold">New Custom Cake / Mithai Pre-Order</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                placeholder="Customer Name *"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                placeholder="Phone"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                value={pickupAt}
                onChange={(e) => setPickupAt(e.target.value)}
                placeholder="Pickup Date & Time (e.g. Tomorrow 6 PM)"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
              <input
                type="text"
                required
                value={cakeDetails}
                onChange={(e) => setCakeDetails(e.target.value)}
                placeholder="Flavor / Item (e.g. Dutch Truffle) *"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="number"
                min={0.25}
                step="0.25"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="Weight (kg)"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                value={cakeMsg}
                onChange={(e) => setCakeMsg(e.target.value)}
                placeholder="Message on Cake"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  value={advance}
                  onChange={(e) => setAdvance(e.target.value)}
                  placeholder="Adv ₹"
                  className="w-24 px-2.5 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
                <button
                  type="submit"
                  disabled={savingOrder}
                  className="flex-1 px-3 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] cursor-pointer"
                >
                  {savingOrder ? "Saving…" : "Book"}
                </button>
              </div>
            </div>
          </form>

          <div className="space-y-2">
            {orders.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No cake pre-orders yet.</p>
            ) : (
              orders.map((o) => (
                <div
                  key={o.id}
                  className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#6B5B7B]">{o.order_number}</span>
                      <span className="text-xs font-semibold">{o.customer_name}</span>
                      {o.advance_paid > 0 && (
                        <span className="text-[11px] font-mono text-emerald-600">
                          Adv: {formatINR(o.advance_paid)}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-main)] mt-0.5">
                      {o.cake_details}
                      {o.weight_kg ? ` (${o.weight_kg} kg)` : ""}
                      {o.cake_message ? ` · "${o.cake_message}"` : ""}
                      {o.pickup_at ? ` · Pickup: ${o.pickup_at}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {(["booked", "baking", "ready", "delivered"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={async () => {
                          const res = await fetch("/api/accounting/bakery/orders", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ id: o.id, status: st }),
                          });
                          if (res.ok) {
                            setOrders((prev) =>
                              prev.map((row) => (row.id === o.id ? { ...row, status: st } : row))
                            );
                          }
                        }}
                        className={`px-2 py-1 text-[10px] uppercase font-mono rounded-[2px] border cursor-pointer ${
                          o.status === st
                            ? "bg-[#6B5B7B] text-white border-[#6B5B7B]"
                            : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : tab === "batches" ? (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!batchItemId || !batchNumber.trim() || !(Number(batchQty) > 0)) return;
              setSavingBatch(true);
              try {
                const res = await fetch("/api/accounting/grocery/batches", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    itemId: batchItemId,
                    batchNumber: batchNumber.trim(),
                    expiryDate: expiryDate || null,
                    qty: Number(batchQty),
                    addStock: true,
                  }),
                });
                if (res.ok) {
                  setBatchNumber("");
                  setExpiryDate("");
                  setBatchQty("");
                  await loadBatches();
                }
              } finally {
                setSavingBatch(false);
              }
            }}
            className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
          >
            <div className="text-sm font-semibold">Add Daily Fresh Batch</div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select
                required
                value={batchItemId}
                onChange={(e) => setBatchItemId(e.target.value)}
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="">Select Bakery Item…</option>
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
                placeholder="Batch # (e.g. AM-26) *"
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
                value={batchQty}
                onChange={(e) => setBatchQty(e.target.value)}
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
              <p className="text-xs text-[var(--text-muted)]">No active fresh batches.</p>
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
                        Best before: {b.expiry_date.slice(0, 10)}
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
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!boxName.trim() || !comp1 || !comp2 || comp1 === comp2) return;
              setSavingBox(true);
              try {
                const res = await fetch("/api/accounting/apparel/combos", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    name: boxName.trim(),
                    salePrice: Number(boxPrice) || 0,
                    components: [
                      { itemId: comp1, qty: 1 },
                      { itemId: comp2, qty: 1 },
                    ],
                  }),
                });
                if (res.ok) {
                  const listRes = await fetch("/api/accounting/apparel/combos", { cache: "no-store" });
                  const listData = await listRes.json();
                  if (listData?.combos) setCombos(listData.combos);
                  setBoxName("");
                  setBoxPrice("");
                  setComp1("");
                  setComp2("");
                }
              } finally {
                setSavingBox(false);
              }
            }}
            className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
          >
            <div className="text-sm font-semibold">Create Assorted Sweet / Pastry Box</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={boxName}
                onChange={(e) => setBoxName(e.target.value)}
                placeholder="Box Name (e.g. Festive Mithai Box) *"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="number"
                required
                min={0}
                value={boxPrice}
                onChange={(e) => setBoxPrice(e.target.value)}
                placeholder="Box Price (₹) *"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                required
                value={comp1}
                onChange={(e) => setComp1(e.target.value)}
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="">Select Sweet / Pastry 1…</option>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name}
                  </option>
                ))}
              </select>
              <select
                required
                value={comp2}
                onChange={(e) => setComp2(e.target.value)}
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="">Select Sweet / Pastry 2…</option>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingBox}
                className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{savingBox ? "Creating…" : "Create Box"}</span>
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {combos.map((c) => (
              <div
                key={c.id}
                className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-semibold">
                    {c.name} <span className="font-mono text-[#6B5B7B] ml-1">{formatINR(c.sale_price)}</span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Includes: {c.components.map((cp) => `${cp.qty}× ${cp.name}`).join(" + ")}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch(`/api/accounting/apparel/combos?id=${c.id}`, {
                      method: "DELETE",
                    });
                    if (res.ok) setCombos((prev) => prev.filter((row) => row.id !== c.id));
                  }}
                  className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] text-rose-500 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
