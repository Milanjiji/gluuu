"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeftRight, Gem, Save } from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface JewelleryOrderRow {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string | null;
  item_description: string;
  target_weight_grams: number | null;
  advance_paid: number;
  due_date: string | null;
  status: "pending" | "making" | "ready" | "delivered";
}

interface OldGoldRow {
  id: string;
  description: string;
  weight_grams: number;
  purity: string | null;
  exchange_value: number;
  invoice_number: string | null;
  created_at: string;
}

export default function JewelleryHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"orders" | "old_gold">("orders");
  const [loading, setLoading] = useState(true);

  const [gold24k, setGold24k] = useState("");
  const [gold22k, setGold22k] = useState("");
  const [gold18k, setGold18k] = useState("");
  const [silverGram, setSilverGram] = useState("");
  const [savingRates, setSavingRates] = useState(false);

  const [orders, setOrders] = useState<JewelleryOrderRow[]>([]);
  const [oldGold, setOldGold] = useState<OldGoldRow[]>([]);

  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [itemDesc, setItemDesc] = useState("");
  const [targetWeight, setTargetWeight] = useState("");
  const [advancePaid, setAdvancePaid] = useState("0");
  const [dueDate, setDueDate] = useState("");
  const [savingOrder, setSavingOrder] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void Promise.all([
        fetch("/api/accounting/jewellery/rates", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/accounting/jewellery/orders", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/accounting/jewellery/old-gold", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
      ])
        .then(([rData, oData, ogData]) => {
          if (!active) return;
          if (rData?.rates) {
            setGold24k(rData.rates.gold24k !== null ? String(rData.rates.gold24k) : "");
            setGold22k(rData.rates.gold22k !== null ? String(rData.rates.gold22k) : "");
            setGold18k(rData.rates.gold18k !== null ? String(rData.rates.gold18k) : "");
            setSilverGram(rData.rates.silverGram !== null ? String(rData.rates.silverGram) : "");
          }
          if (oData?.orders) setOrders(oData.orders);
          if (ogData?.oldGold) setOldGold(ogData.oldGold);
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

  if (storeType !== "jewellery") {
    return (
      <main className="p-6 max-w-4xl mx-auto">
        <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-muted)]">
          Switch the left sidebar Store Type to <strong>Jewellery &amp; Gold</strong> to manage daily metal rates, custom orders, and old gold exchanges.
        </div>
      </main>
    );
  }

  return (
    <main className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-main)]">Jewellery Hub</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Daily gold &amp; silver rates, custom jewellery orders, and old gold exchanges.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {[
            { id: "orders" as const, label: "Custom Orders", icon: Gem },
            { id: "old_gold" as const, label: "Old Gold Log", icon: ArrowLeftRight },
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

      {/* Daily Metal Rates */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSavingRates(true);
          try {
            await fetch("/api/accounting/jewellery/rates", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                gold24k: gold24k.trim() !== "" ? Number(gold24k) : null,
                gold22k: gold22k.trim() !== "" ? Number(gold22k) : null,
                gold18k: gold18k.trim() !== "" ? Number(gold18k) : null,
                silverGram: silverGram.trim() !== "" ? Number(silverGram) : null,
              }),
            });
          } finally {
            setSavingRates(false);
          }
        }}
        className="p-4 rounded-[2px] border border-[#F2C14E]/50 bg-[#F2C14E]/10 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#28282E] dark:text-[#F2C14E]">
            Today&apos;s Metal Rates (₹ per gram)
          </div>
          <button
            type="submit"
            disabled={savingRates}
            className="px-3 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingRates ? "Saving…" : "Save Rates"}</span>
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "24K Gold (₹/g)", val: gold24k, set: setGold24k, ph: "e.g. 7650" },
            { label: "22K Gold (₹/g)", val: gold22k, set: setGold22k, ph: "e.g. 7015" },
            { label: "18K Gold (₹/g)", val: gold18k, set: setGold18k, ph: "e.g. 5740" },
            { label: "Silver (₹/g)", val: silverGram, set: setSilverGram, ph: "e.g. 92" },
          ].map((f) => (
            <div key={f.label} className="space-y-1">
              <label className="block text-[11px] font-medium">{f.label}</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={f.val}
                onChange={(e) => f.set(e.target.value)}
                placeholder={f.ph}
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            </div>
          ))}
        </div>
      </form>

      {loading ? (
        <div className="p-8 text-xs text-[var(--text-muted)]">Loading jewellery workspace…</div>
      ) : tab === "orders" ? (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!custName.trim() || !itemDesc.trim()) return;
              setSavingOrder(true);
              try {
                const res = await fetch("/api/accounting/jewellery/orders", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    customerName: custName.trim(),
                    customerPhone: custPhone.trim() || null,
                    itemDescription: itemDesc.trim(),
                    targetWeightGrams: targetWeight.trim() !== "" ? Number(targetWeight) : null,
                    advancePaid: Number(advancePaid) || 0,
                    dueDate: dueDate || null,
                  }),
                });
                const d = await res.json();
                if (res.ok && d.order) {
                  setOrders((prev) => [d.order, ...prev]);
                  setCustName("");
                  setCustPhone("");
                  setItemDesc("");
                  setTargetWeight("");
                  setAdvancePaid("0");
                  setDueDate("");
                }
              } finally {
                setSavingOrder(false);
              }
            }}
            className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
          >
            <div className="text-sm font-semibold">New Custom Order / Gold Repair</div>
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
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={itemDesc}
                onChange={(e) => setItemDesc(e.target.value)}
                placeholder="Design / Item (e.g. 22K Bridal Necklace) *"
                className="sm:col-span-2 px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="number"
                min={0}
                step="0.001"
                value={targetWeight}
                onChange={(e) => setTargetWeight(e.target.value)}
                placeholder="Est. Weight (g)"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="number"
                min={0}
                value={advancePaid}
                onChange={(e) => setAdvancePaid(e.target.value)}
                placeholder="Advance ₹"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingOrder}
                className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] cursor-pointer"
              >
                {savingOrder ? "Creating…" : "Create Order"}
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {orders.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No custom orders yet.</p>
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
                      {o.item_description}
                      {o.target_weight_grams ? ` · ${o.target_weight_grams}g` : ""}
                      {o.due_date ? ` · Due ${o.due_date.slice(0, 10)}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {(["pending", "making", "ready", "delivered"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={async () => {
                          const res = await fetch("/api/accounting/jewellery/orders", {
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
      ) : (
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
          <h2 className="text-sm font-semibold mb-2">Old Gold Exchange History</h2>
          {oldGold.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No old gold exchanges recorded yet.</p>
          ) : (
            oldGold.map((og) => (
              <div
                key={og.id}
                className="p-3 rounded-[2px] border border-[var(--border-subtle)] flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-semibold">{og.description}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {og.weight_grams}g {og.purity ? `· ${og.purity}` : ""} {og.invoice_number ? `· ${og.invoice_number}` : ""}
                  </div>
                </div>
                <div className="font-mono font-semibold text-[#6B5B7B]">
                  {formatINR(og.exchange_value)}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </main>
  );
}
