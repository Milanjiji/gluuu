"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeftRight, Barcode, Plus, Search, Trash2, Wrench } from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface SerialRow {
  id: string;
  item_id: string;
  item_name: string;
  serial_number: string;
  status: "in_stock" | "sold" | "returned";
  invoice_number: string | null;
  warranty_months: number | null;
  warranty_expires_at: string | null;
  created_at: string;
}

interface RepairRow {
  id: string;
  job_number: string;
  customer_name: string;
  customer_phone: string | null;
  device_name: string;
  serial_or_imei: string | null;
  issue_description: string;
  estimated_cost: number;
  status: "received" | "diagnosing" | "ready" | "delivered";
}

interface TradeInRow {
  id: string;
  device_name: string;
  serial_or_imei: string | null;
  trade_in_value: number;
  invoice_number: string | null;
  created_at: string;
}

interface SimpleItem {
  id: string;
  name: string;
  stock_qty: number;
  is_variant_parent?: boolean;
}

export default function ElectronicsHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"serials" | "repairs" | "trade_ins">("serials");
  const [loading, setLoading] = useState(true);

  const [serials, setSerials] = useState<SerialRow[]>([]);
  const [repairs, setRepairs] = useState<RepairRow[]>([]);
  const [tradeIns, setTradeIns] = useState<TradeInRow[]>([]);
  const [items, setItems] = useState<SimpleItem[]>([]);
  const [serialSearch, setSerialSearch] = useState("");

  // Add serial form
  const [selItemId, setSelItemId] = useState("");
  const [serialsText, setSerialsText] = useState("");
  const [addStock, setAddStock] = useState(true);
  const [savingSerial, setSavingSerial] = useState(false);
  const [serialErr, setSerialErr] = useState<string | null>(null);

  // Add repair form
  const [repCustomer, setRepCustomer] = useState("");
  const [repPhone, setRepPhone] = useState("");
  const [repDevice, setRepDevice] = useState("");
  const [repSerial, setRepSerial] = useState("");
  const [repIssue, setRepIssue] = useState("");
  const [repCost, setRepCost] = useState("0");
  const [savingRepair, setSavingRepair] = useState(false);

  const loadSerials = async (q = "") => {
    const res = await fetch(`/api/accounting/electronics/serials?q=${encodeURIComponent(q)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const d = await res.json();
      if (d?.serials) setSerials(d.serials);
    }
  };

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void Promise.all([
        fetch("/api/accounting/electronics/serials", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/accounting/electronics/repairs", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/accounting/electronics/trade-ins", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/accounting/items?type=product&active=true&limit=200", {
          cache: "no-store",
        }).then((r) => (r.ok ? r.json() : null)),
      ])
        .then(([sData, rData, tData, iData]) => {
          if (!active) return;
          if (sData?.serials) setSerials(sData.serials);
          if (rData?.repairs) setRepairs(rData.repairs);
          if (tData?.tradeIns) setTradeIns(tData.tradeIns);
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

  if (storeType !== "electronics") {
    return (
      <main className="p-6 max-w-4xl mx-auto">
        <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-muted)]">
          Switch the left sidebar Store Type to <strong>Electronics &amp; Mobile</strong> to access IMEI/Serial tracking, Warranty lookup, Repair Jobs, and Trade-Ins.
        </div>
      </main>
    );
  }

  return (
    <main className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-main)]">Electronics Hub</h1>
          <p className="text-xs text-[var(--text-muted)]">
            IMEI / Serial inventory, warranty tracking, repair job sheets, and device trade-ins.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {[
            { id: "serials" as const, label: "IMEI / Serials", icon: Barcode },
            { id: "repairs" as const, label: "Repair Jobs", icon: Wrench },
            { id: "trade_ins" as const, label: "Trade-Ins", icon: ArrowLeftRight },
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
        <div className="p-8 text-xs text-[var(--text-muted)]">Loading electronics workspace…</div>
      ) : tab === "serials" ? (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSerialErr(null);
              const list = serialsText
                .split(/[\n,]+/)
                .map((s) => s.trim())
                .filter(Boolean);
              if (!selItemId || list.length === 0) return;
              setSavingSerial(true);
              try {
                const res = await fetch("/api/accounting/electronics/serials", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ itemId: selItemId, serialNumbers: list, addStock }),
                });
                const d = await res.json();
                if (!res.ok) {
                  setSerialErr(d?.error || "Failed to add serials");
                } else {
                  setSerialsText("");
                  await loadSerials(serialSearch);
                }
              } finally {
                setSavingSerial(false);
              }
            }}
            className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
          >
            <div className="text-sm font-semibold">Add IMEI / Serial Numbers</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                required
                value={selItemId}
                onChange={(e) => setSelItemId(e.target.value)}
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="">Select Device / Product…</option>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({it.stock_qty} in stock)
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={serialsText}
                onChange={(e) => setSerialsText(e.target.value)}
                placeholder="IMEI / Serial # (comma-separated for multiple)"
                className="px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            {serialErr && <p className="text-xs text-rose-600">{serialErr}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={addStock}
                  onChange={(e) => setAddStock(e.target.checked)}
                  className="accent-[#6B5B7B]"
                />
                <span>Also add matching unit count to item stock</span>
              </label>
              <button
                type="submit"
                disabled={savingSerial}
                className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{savingSerial ? "Saving…" : "Add Serials"}</span>
              </button>
            </div>
          </form>

          <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={serialSearch}
                  onChange={(e) => {
                    setSerialSearch(e.target.value);
                    void loadSerials(e.target.value);
                  }}
                  placeholder="Lookup IMEI, Serial #, or Device…"
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
              </div>
            </div>

            {serials.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-4">No IMEI / Serial records found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                      <th className="py-2 text-left">IMEI / Serial #</th>
                      <th className="py-2 text-left">Device</th>
                      <th className="py-2 text-left">Status</th>
                      <th className="py-2 text-left">Invoice / Warranty</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {serials.map((s) => (
                      <tr key={s.id} className="border-b border-[var(--border-subtle)]/50">
                        <td className="py-2.5 font-mono font-semibold">{s.serial_number}</td>
                        <td className="py-2.5">{s.item_name}</td>
                        <td className="py-2.5">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded-[2px] ${
                              s.status === "in_stock"
                                ? "bg-emerald-500/10 text-emerald-600"
                                : "bg-[#6B5B7B]/15 text-[#6B5B7B]"
                            }`}
                          >
                            {s.status.replace("_", " ")}
                          </span>
                        </td>
                        <td className="py-2.5 text-[11px] text-[var(--text-muted)]">
                          {s.invoice_number ? `${s.invoice_number}` : "—"}
                          {s.warranty_expires_at
                            ? ` · Warranty till ${s.warranty_expires_at.slice(0, 10)}`
                            : ""}
                        </td>
                        <td className="py-2.5 text-right">
                          {s.status === "in_stock" && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await fetch(`/api/accounting/electronics/serials?id=${s.id}`, {
                                  method: "DELETE",
                                });
                                if (res.ok) await loadSerials(serialSearch);
                              }}
                              className="p-1 rounded-[2px] border border-[var(--border-subtle)] text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : tab === "repairs" ? (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!repCustomer.trim() || !repDevice.trim() || !repIssue.trim()) return;
              setSavingRepair(true);
              try {
                const res = await fetch("/api/accounting/electronics/repairs", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    customerName: repCustomer.trim(),
                    customerPhone: repPhone.trim() || null,
                    deviceName: repDevice.trim(),
                    serialOrImei: repSerial.trim() || null,
                    issueDescription: repIssue.trim(),
                    estimatedCost: Number(repCost) || 0,
                  }),
                });
                const d = await res.json();
                if (res.ok && d.repair) {
                  setRepairs((prev) => [d.repair, ...prev]);
                  setRepCustomer("");
                  setRepPhone("");
                  setRepDevice("");
                  setRepSerial("");
                  setRepIssue("");
                  setRepCost("0");
                }
              } finally {
                setSavingRepair(false);
              }
            }}
            className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
          >
            <div className="text-sm font-semibold">New Repair / Service Job Sheet</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={repCustomer}
                onChange={(e) => setRepCustomer(e.target.value)}
                placeholder="Customer Name *"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                value={repPhone}
                onChange={(e) => setRepPhone(e.target.value)}
                placeholder="Phone"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                required
                value={repDevice}
                onChange={(e) => setRepDevice(e.target.value)}
                placeholder="Device (e.g. iPhone 15) *"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={repSerial}
                onChange={(e) => setRepSerial(e.target.value)}
                placeholder="IMEI / Serial #"
                className="px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                required
                value={repIssue}
                onChange={(e) => setRepIssue(e.target.value)}
                placeholder="Issue (e.g. Screen cracked) *"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="number"
                min={0}
                value={repCost}
                onChange={(e) => setRepCost(e.target.value)}
                placeholder="Est. Cost (₹)"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingRepair}
                className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] cursor-pointer"
              >
                {savingRepair ? "Creating…" : "Create Repair Job"}
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {repairs.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No repair jobs yet.</p>
            ) : (
              repairs.map((r) => (
                <div
                  key={r.id}
                  className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#6B5B7B]">{r.job_number}</span>
                      <span className="text-xs font-semibold">{r.device_name}</span>
                      <span className="text-xs text-[var(--text-muted)]">· {r.customer_name}</span>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {r.issue_description} {r.serial_or_imei ? `· IMEI: ${r.serial_or_imei}` : ""} · Est: {formatINR(r.estimated_cost)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {(["received", "diagnosing", "ready", "delivered"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={async () => {
                          const res = await fetch("/api/accounting/electronics/repairs", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ id: r.id, status: st }),
                          });
                          if (res.ok) {
                            setRepairs((prev) =>
                              prev.map((row) => (row.id === r.id ? { ...row, status: st } : row))
                            );
                          }
                        }}
                        className={`px-2 py-1 text-[10px] uppercase font-mono rounded-[2px] border cursor-pointer ${
                          r.status === st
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
          <h2 className="text-sm font-semibold mb-2">Old Device Trade-Ins</h2>
          {tradeIns.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No trade-ins recorded yet.</p>
          ) : (
            tradeIns.map((t) => (
              <div
                key={t.id}
                className="p-3 rounded-[2px] border border-[var(--border-subtle)] flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-semibold">{t.device_name}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {t.serial_or_imei ? `IMEI/Serial: ${t.serial_or_imei} · ` : ""}
                    {t.invoice_number || "Direct"}
                  </div>
                </div>
                <div className="font-mono font-semibold text-[#6B5B7B]">
                  {formatINR(t.trade_in_value)}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </main>
  );
}
