"use client";

import React, { useEffect, useState } from "react";
import { Package, Truck, Users } from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface RouteDispatchRow {
  id: string;
  dispatch_number: string;
  route_name: string;
  driver_or_rep: string | null;
  dealer_name: string;
  items_summary: string;
  status: "pending" | "dispatched" | "delivered";
}

interface DealerBalanceRow {
  id: string;
  name: string;
  phone: string | null;
  unpaidAmount: number;
  unpaidBills: number;
  oldestDueDate: string | null;
}

export default function WholesaleHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"routes" | "dealers">("routes");
  const [loading, setLoading] = useState(true);

  const [dispatches, setDispatches] = useState<RouteDispatchRow[]>([]);
  const [dealers, setDealers] = useState<DealerBalanceRow[]>([]);

  const [routeName, setRouteName] = useState("");
  const [driverOrRep, setDriverOrRep] = useState("");
  const [dealerName, setDealerName] = useState("");
  const [itemsSummary, setItemsSummary] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void fetch("/api/accounting/wholesale/hub", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!active || !d?.success) return;
          if (d.dispatches) setDispatches(d.dispatches);
          if (d.dealerBalances) setDealers(d.dealerBalances);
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

  if (storeType !== "wholesale") {
    return (
      <main className="p-6 max-w-4xl mx-auto">
        <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-muted)]">
          Switch Business Sector to <strong>Wholesale &amp; Distribution</strong> to access Route / Beat Dispatches and Dealer Credit Collections.
        </div>
      </main>
    );
  }

  return (
    <main className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-main)]">Wholesale Hub</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Delivery route / beat dispatches and B2B dealer credit collections.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {[
            { id: "routes" as const, label: "Route Dispatches", icon: Truck },
            { id: "dealers" as const, label: "Dealer Credit", icon: Users },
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
        <div className="p-8 text-xs text-[var(--text-muted)]">Loading wholesale workspace…</div>
      ) : tab === "routes" ? (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!routeName.trim() || !dealerName.trim() || !itemsSummary.trim()) return;
              setSaving(true);
              try {
                const res = await fetch("/api/accounting/wholesale/hub", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    routeName: routeName.trim(),
                    driverOrRep: driverOrRep.trim() || null,
                    dealerName: dealerName.trim(),
                    itemsSummary: itemsSummary.trim(),
                  }),
                });
                const d = await res.json();
                if (res.ok && d.dispatch) {
                  setDispatches((prev) => [d.dispatch, ...prev]);
                  setRouteName("");
                  setDriverOrRep("");
                  setDealerName("");
                  setItemsSummary("");
                }
              } finally {
                setSaving(false);
              }
            }}
            className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Package className="w-4 h-4 text-[#6B5B7B]" />
              <span>New Route / Beat Dispatch</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={routeName}
                onChange={(e) => setRouteName(e.target.value)}
                placeholder="Route / Beat (e.g. North Zone) *"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                required
                value={dealerName}
                onChange={(e) => setDealerName(e.target.value)}
                placeholder="Dealer / Shop Name *"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                value={driverOrRep}
                onChange={(e) => setDriverOrRep(e.target.value)}
                placeholder="Sales Rep / Van Driver"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="flex flex-wrap gap-3 items-center">
              <input
                type="text"
                required
                value={itemsSummary}
                onChange={(e) => setItemsSummary(e.target.value)}
                placeholder="Order Summary (e.g. 20 Cartons Biscuits, 10 Sacks Rice) *"
                className="flex-1 px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] cursor-pointer"
              >
                {saving ? "Creating…" : "Create Dispatch"}
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {dispatches.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No route dispatches yet.</p>
            ) : (
              dispatches.map((d) => (
                <div
                  key={d.id}
                  className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#6B5B7B]">{d.dispatch_number}</span>
                      <span className="px-1.5 py-0.5 text-[10px] rounded-[2px] bg-[var(--bg-elevated)] font-medium">
                        {d.route_name}
                      </span>
                      <span className="text-xs font-semibold">{d.dealer_name}</span>
                    </div>
                    <div className="text-xs text-[var(--text-main)] mt-0.5">{d.items_summary}</div>
                    {d.driver_or_rep && (
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        Rep / Driver: {d.driver_or_rep}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {(["pending", "dispatched", "delivered"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={async () => {
                          const res = await fetch("/api/accounting/wholesale/hub", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ id: d.id, status: st }),
                          });
                          if (res.ok) {
                            setDispatches((prev) =>
                              prev.map((row) => (row.id === d.id ? { ...row, status: st } : row))
                            );
                          }
                        }}
                        className={`px-2 py-1 text-[10px] uppercase font-mono rounded-[2px] border cursor-pointer ${
                          d.status === st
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
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          <h2 className="text-sm font-semibold">B2B Dealer Credit &amp; Collections</h2>
          {dealers.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No unpaid dealer invoices right now.</p>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                  <th className="py-2 text-left">Dealer</th>
                  <th className="py-2 text-right">Unpaid Bills</th>
                  <th className="py-2 text-left pl-4">Oldest Due Date</th>
                  <th className="py-2 text-right">Balance Due</th>
                </tr>
              </thead>
              <tbody>
                {dealers.map((dl) => (
                  <tr key={dl.id} className="border-b border-[var(--border-subtle)]/50">
                    <td className="py-2.5">
                      <div className="font-medium">{dl.name}</div>
                      {dl.phone && <div className="text-[11px] text-[var(--text-muted)]">{dl.phone}</div>}
                    </td>
                    <td className="py-2.5 text-right font-mono">{dl.unpaidBills}</td>
                    <td className="py-2.5 pl-4 font-mono text-[11px] text-[var(--text-muted)]">
                      {dl.oldestDueDate ? dl.oldestDueDate.slice(0, 10) : "—"}
                    </td>
                    <td className="py-2.5 text-right font-mono font-semibold text-rose-600">
                      {formatINR(dl.unpaidAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </main>
  );
}
