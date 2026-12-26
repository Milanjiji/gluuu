"use client";

import React, { useEffect, useState } from "react";
import { Truck, Users } from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface DispatchRow {
  id: string;
  challan_number: string;
  customer_name: string;
  site_address: string;
  vehicle_info: string | null;
  items_summary: string;
  invoice_number: string | null;
  status: "pending" | "dispatched" | "delivered";
}

interface ContractorRow {
  contractorName: string;
  billCount: number;
  totalSales: number;
  totalCommission: number;
}

export default function HardwareHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"dispatches" | "contractors">("dispatches");
  const [loading, setLoading] = useState(true);

  const [dispatches, setDispatches] = useState<DispatchRow[]>([]);
  const [contractors, setContractors] = useState<ContractorRow[]>([]);

  const [custName, setCustName] = useState("");
  const [siteAddr, setSiteAddr] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [itemsSummary, setItemsSummary] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void Promise.all([
        fetch("/api/accounting/hardware/dispatches", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/accounting/hardware/contractors", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
      ])
        .then(([dData, cData]) => {
          if (!active) return;
          if (dData?.dispatches) setDispatches(dData.dispatches);
          if (cData?.contractors) setContractors(cData.contractors);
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

  if (storeType !== "hardware") {
    return (
      <main className="p-6 max-w-4xl mx-auto">
        <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-muted)]">
          Switch the left sidebar Store Type to <strong>Hardware &amp; Building</strong> to access Site Dispatches and Contractor Commissions.
        </div>
      </main>
    );
  }

  return (
    <main className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-main)]">Hardware Hub</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Construction site delivery challans and mason/contractor referral commissions.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {[
            { id: "dispatches" as const, label: "Site Dispatches", icon: Truck },
            { id: "contractors" as const, label: "Contractors", icon: Users },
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
        <div className="p-8 text-xs text-[var(--text-muted)]">Loading hardware workspace…</div>
      ) : tab === "dispatches" ? (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!custName.trim() || !siteAddr.trim() || !itemsSummary.trim()) return;
              setSaving(true);
              try {
                const res = await fetch("/api/accounting/hardware/dispatches", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    customerName: custName.trim(),
                    siteAddress: siteAddr.trim(),
                    vehicleInfo: vehicle.trim() || null,
                    itemsSummary: itemsSummary.trim(),
                  }),
                });
                const d = await res.json();
                if (res.ok && d.dispatch) {
                  setDispatches((prev) => [d.dispatch, ...prev]);
                  setCustName("");
                  setSiteAddr("");
                  setVehicle("");
                  setItemsSummary("");
                }
              } finally {
                setSaving(false);
              }
            }}
            className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
          >
            <div className="text-sm font-semibold">New Site Delivery Challan</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                placeholder="Customer / Builder Name *"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                required
                value={siteAddr}
                onChange={(e) => setSiteAddr(e.target.value)}
                placeholder="Construction Site Address *"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                value={vehicle}
                onChange={(e) => setVehicle(e.target.value)}
                placeholder="Vehicle / Driver (optional)"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="flex flex-wrap gap-3 items-center">
              <input
                type="text"
                required
                value={itemsSummary}
                onChange={(e) => setItemsSummary(e.target.value)}
                placeholder="Items to dispatch (e.g. 50 Bags Cement, 10 Pipes) *"
                className="flex-1 px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] cursor-pointer"
              >
                {saving ? "Creating…" : "Create Challan"}
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {dispatches.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No site dispatches yet.</p>
            ) : (
              dispatches.map((d) => (
                <div
                  key={d.id}
                  className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#6B5B7B]">{d.challan_number}</span>
                      <span className="text-xs font-semibold">{d.customer_name}</span>
                      {d.invoice_number && (
                        <span className="text-[11px] font-mono text-[var(--text-muted)]">
                          ({d.invoice_number})
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      Site: {d.site_address} {d.vehicle_info ? `· Vehicle: ${d.vehicle_info}` : ""}
                    </div>
                    <div className="text-xs text-[var(--text-main)] mt-0.5">{d.items_summary}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    {(["pending", "dispatched", "delivered"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={async () => {
                          const res = await fetch("/api/accounting/hardware/dispatches", {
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
          <h2 className="text-sm font-semibold">Contractor / Mason Referral Summary</h2>
          {contractors.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Tag a Contractor on Counter Bills to track referral sales and commissions here.
            </p>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                  <th className="py-2 text-left">Contractor / Mason</th>
                  <th className="py-2 text-right">Bills</th>
                  <th className="py-2 text-right">Total Sales</th>
                  <th className="py-2 text-right">Est. Commission</th>
                </tr>
              </thead>
              <tbody>
                {contractors.map((c, idx) => (
                  <tr key={idx} className="border-b border-[var(--border-subtle)]/50">
                    <td className="py-2.5 font-medium">{c.contractorName}</td>
                    <td className="py-2.5 text-right font-mono">{c.billCount}</td>
                    <td className="py-2.5 text-right font-mono">{formatINR(c.totalSales)}</td>
                    <td className="py-2.5 text-right font-mono font-semibold text-[#6B5B7B]">
                      {formatINR(c.totalCommission)}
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
