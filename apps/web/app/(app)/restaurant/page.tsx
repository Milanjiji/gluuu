"use client";

import React, { useEffect, useState } from "react";
import { ChefHat, Plus, Trash2, UtensilsCrossed } from "lucide-react";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface TableRow {
  id: string;
  table_name: string;
  seats: number;
  status: "available" | "occupied";
}

interface KotRow {
  id: string;
  kot_number: string;
  table_name: string | null;
  order_type: "dine_in" | "takeaway" | "delivery";
  items_summary: string;
  notes: string | null;
  status: "queued" | "preparing" | "ready" | "served";
  created_at: string;
}

export default function RestaurantHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"kots" | "tables">("kots");
  const [loading, setLoading] = useState(true);

  const [kots, setKots] = useState<KotRow[]>([]);
  const [tables, setTables] = useState<TableRow[]>([]);

  const [tableName, setTableName] = useState("");
  const [seats, setSeats] = useState("4");
  const [savingTable, setSavingTable] = useState(false);

  const [kotTable, setKotTable] = useState("");
  const [kotOrderType, setKotOrderType] = useState<"dine_in" | "takeaway" | "delivery">("dine_in");
  const [kotItems, setKotItems] = useState("");
  const [kotNotes, setKotNotes] = useState("");
  const [savingKot, setSavingKot] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void Promise.all([
        fetch("/api/accounting/restaurant/kots", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/accounting/restaurant/tables", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
      ])
        .then(([kData, tData]) => {
          if (!active) return;
          if (kData?.kots) setKots(kData.kots);
          if (tData?.tables) setTables(tData.tables);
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

  if (storeType !== "restaurant") {
    return (
      <main className="p-6 max-w-4xl mx-auto">
        <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-muted)]">
          Switch Business Sector to <strong>Food &amp; Hospitality</strong> (<strong>Cafe &amp; Restaurant</strong>) to access Tables and Kitchen Order Tickets (KOT).
        </div>
      </main>
    );
  }

  return (
    <main className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-main)]">Restaurant &amp; Kitchen Hub</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Kitchen Order Tickets (KOT) queue and dining floor table status.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {[
            { id: "kots" as const, label: "Kitchen KOTs", icon: ChefHat },
            { id: "tables" as const, label: "Floor Tables", icon: UtensilsCrossed },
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
        <div className="p-8 text-xs text-[var(--text-muted)]">Loading restaurant workspace…</div>
      ) : tab === "kots" ? (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!kotItems.trim()) return;
              setSavingKot(true);
              try {
                const res = await fetch("/api/accounting/restaurant/kots", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    tableName: kotTable.trim() || null,
                    orderType: kotOrderType,
                    itemsSummary: kotItems.trim(),
                    notes: kotNotes.trim() || null,
                  }),
                });
                const d = await res.json();
                if (res.ok && d.kot) {
                  setKots((prev) => [d.kot, ...prev]);
                  setKotItems("");
                  setKotNotes("");
                }
              } finally {
                setSavingKot(false);
              }
            }}
            className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
          >
            <div className="text-sm font-semibold">Send Kitchen Order Ticket (KOT)</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={kotOrderType}
                onChange={(e) => setKotOrderType(e.target.value as "dine_in" | "takeaway" | "delivery")}
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="dine_in">Dine-In</option>
                <option value="takeaway">Takeaway</option>
                <option value="delivery">Delivery</option>
              </select>
              <input
                type="text"
                value={kotTable}
                onChange={(e) => setKotTable(e.target.value)}
                placeholder="Table # (e.g. Table 4)"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                value={kotNotes}
                onChange={(e) => setKotNotes(e.target.value)}
                placeholder="Modifiers / Chef Note (e.g. Less spicy)"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="flex flex-wrap gap-3 items-center">
              <input
                type="text"
                required
                value={kotItems}
                onChange={(e) => setKotItems(e.target.value)}
                placeholder="Items (e.g. 2× Masala Dosa, 1× Cold Coffee) *"
                className="flex-1 px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <button
                type="submit"
                disabled={savingKot}
                className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] cursor-pointer"
              >
                {savingKot ? "Sending…" : "Send KOT"}
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {kots.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No kitchen tickets yet.</p>
            ) : (
              kots.map((k) => (
                <div
                  key={k.id}
                  className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#6B5B7B]">{k.kot_number}</span>
                      <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-[var(--bg-elevated)]">
                        {k.order_type.replace("_", " ")}
                      </span>
                      {k.table_name && <span className="text-xs font-semibold">{k.table_name}</span>}
                    </div>
                    <div className="text-xs text-[var(--text-main)] mt-0.5">{k.items_summary}</div>
                    {k.notes && <div className="text-[11px] text-amber-600 mt-0.5">Note: {k.notes}</div>}
                  </div>
                  <div className="flex items-center gap-1">
                    {(["queued", "preparing", "ready", "served"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={async () => {
                          const res = await fetch("/api/accounting/restaurant/kots", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ id: k.id, status: st }),
                          });
                          if (res.ok) {
                            setKots((prev) =>
                              prev.map((row) => (row.id === k.id ? { ...row, status: st } : row))
                            );
                          }
                        }}
                        className={`px-2 py-1 text-[10px] uppercase font-mono rounded-[2px] border cursor-pointer ${
                          k.status === st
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
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!tableName.trim()) return;
              setSavingTable(true);
              try {
                const res = await fetch("/api/accounting/restaurant/tables", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    tableName: tableName.trim(),
                    seats: Math.max(1, Number(seats) || 4),
                  }),
                });
                const d = await res.json();
                if (res.ok && d.table) {
                  setTables((prev) => [...prev, d.table]);
                  setTableName("");
                }
              } finally {
                setSavingTable(false);
              }
            }}
            className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap gap-3 items-center"
          >
            <input
              type="text"
              required
              value={tableName}
              onChange={(e) => setTableName(e.target.value)}
              placeholder="Table Name (e.g. Table 1) *"
              className="flex-1 min-w-[180px] px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <input
              type="number"
              min={1}
              max={50}
              value={seats}
              onChange={(e) => setSeats(e.target.value)}
              placeholder="Seats"
              className="w-24 px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
            <button
              type="submit"
              disabled={savingTable}
              className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{savingTable ? "Adding…" : "Add Table"}</span>
            </button>
          </form>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {tables.map((t) => (
              <div
                key={t.id}
                className={`p-3.5 rounded-[2px] border flex flex-col justify-between gap-2 ${
                  t.status === "occupied"
                    ? "border-amber-500/40 bg-amber-500/10"
                    : "border-emerald-500/40 bg-emerald-500/10"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{t.table_name}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch(`/api/accounting/restaurant/tables?id=${t.id}`, {
                        method: "DELETE",
                      });
                      if (res.ok) setTables((prev) => prev.filter((row) => row.id !== t.id));
                    }}
                    className="text-rose-500 hover:opacity-75 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-xs text-[var(--text-muted)]">{t.seats} seats</div>
                <button
                  type="button"
                  onClick={async () => {
                    const nextStatus = t.status === "available" ? "occupied" : "available";
                    const res = await fetch("/api/accounting/restaurant/tables", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ id: t.id, status: nextStatus }),
                    });
                    if (res.ok) {
                      setTables((prev) =>
                        prev.map((row) => (row.id === t.id ? { ...row, status: nextStatus } : row))
                      );
                    }
                  }}
                  className="w-full py-1 text-[10px] font-mono uppercase rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] cursor-pointer"
                >
                  {t.status}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
