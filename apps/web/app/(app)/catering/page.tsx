"use client";

import React, { useEffect, useState } from "react";
import { ChefHat, ClipboardList, Plus, Trash2 } from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface EventRow {
  id: string;
  event_number: string;
  client_name: string;
  client_phone: string | null;
  event_date: string | null;
  guest_count: number;
  price_per_plate: number;
  menu_summary: string;
  advance_paid: number;
  status: "quoted" | "confirmed" | "prepping" | "completed";
}

interface RecipeRow {
  id: string;
  dish_item_id: string;
  dish_name: string;
  ingredient_item_id: string;
  ingredient_name: string;
  ingredient_unit: string;
  qty_per_unit: number;
}

interface SimpleItem {
  id: string;
  name: string;
  unit: string;
  is_variant_parent?: boolean;
}

export default function CateringHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"events" | "recipes">("events");
  const [loading, setLoading] = useState(true);

  const [events, setEvents] = useState<EventRow[]>([]);
  const [recipes, setRecipes] = useState<RecipeRow[]>([]);
  const [items, setItems] = useState<SimpleItem[]>([]);

  // Event form
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [guestCount, setGuestCount] = useState("100");
  const [pricePerPlate, setPricePerPlate] = useState("450");
  const [menuSummary, setMenuSummary] = useState("");
  const [advancePaid, setAdvancePaid] = useState("0");
  const [savingEvent, setSavingEvent] = useState(false);

  // Recipe BOM form
  const [dishId, setDishId] = useState("");
  const [ingId, setIngId] = useState("");
  const [qtyPerUnit, setQtyPerUnit] = useState("0.2");
  const [savingRecipe, setSavingRecipe] = useState(false);

  const loadRecipes = async () => {
    const res = await fetch("/api/accounting/catering/recipes", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      if (d?.recipes) setRecipes(d.recipes);
    }
  };

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void Promise.all([
        fetch("/api/accounting/catering/events", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/accounting/catering/recipes", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/accounting/items?type=product&active=true&limit=200", {
          cache: "no-store",
        }).then((r) => (r.ok ? r.json() : null)),
      ])
        .then(([eData, rData, iData]) => {
          if (!active) return;
          if (eData?.events) setEvents(eData.events);
          if (rData?.recipes) setRecipes(rData.recipes);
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

  if (storeType !== "catering") {
    return (
      <main className="p-6 max-w-4xl mx-auto">
        <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-muted)]">
          Switch Business Sector to <strong>Food &amp; Hospitality → Cloud Kitchens &amp; Catering</strong> to access Event Quotes and Recipe BOMs.
        </div>
      </main>
    );
  }

  return (
    <main className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-main)]">Cloud Kitchen &amp; Catering Hub</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Bulk event catering quotes (guest count × plate rate) and dish-to-ingredient Recipe BOM auto-deduction.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {[
            { id: "events" as const, label: "Event Quotes", icon: ClipboardList },
            { id: "recipes" as const, label: "Recipe BOM", icon: ChefHat },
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
        <div className="p-8 text-xs text-[var(--text-muted)]">Loading catering workspace…</div>
      ) : tab === "events" ? (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!clientName.trim() || !menuSummary.trim()) return;
              setSavingEvent(true);
              try {
                const res = await fetch("/api/accounting/catering/events", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    clientName: clientName.trim(),
                    clientPhone: clientPhone.trim() || null,
                    eventDate: eventDate || null,
                    guestCount: Math.max(1, Number(guestCount) || 50),
                    pricePerPlate: Math.max(0, Number(pricePerPlate) || 0),
                    menuSummary: menuSummary.trim(),
                    advancePaid: Math.max(0, Number(advancePaid) || 0),
                  }),
                });
                const d = await res.json();
                if (res.ok && d.event) {
                  setEvents((prev) => [d.event, ...prev]);
                  setClientName("");
                  setClientPhone("");
                  setEventDate("");
                  setMenuSummary("");
                  setAdvancePaid("0");
                }
              } finally {
                setSavingEvent(false);
              }
            }}
            className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">New Event Catering Quote</span>
              <span className="text-xs font-mono font-semibold text-[#6B5B7B]">
                Est. Total: {formatINR((Number(guestCount) || 0) * (Number(pricePerPlate) || 0))}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Client / Event Name *"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="Phone"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
              <input
                type="number"
                min={1}
                value={guestCount}
                onChange={(e) => setGuestCount(e.target.value)}
                placeholder="Guests"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="number"
                min={0}
                value={pricePerPlate}
                onChange={(e) => setPricePerPlate(e.target.value)}
                placeholder="Rate / Plate (₹)"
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
              <button
                type="submit"
                disabled={savingEvent}
                className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] cursor-pointer"
              >
                {savingEvent ? "Saving…" : "Create Quote"}
              </button>
            </div>
            <input
              type="text"
              required
              value={menuSummary}
              onChange={(e) => setMenuSummary(e.target.value)}
              placeholder="Menu Summary (e.g. Veg Biryani, Paneer Tikka, Gulab Jamun) *"
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
            />
          </form>

          <div className="space-y-2">
            {events.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No catering quotes yet.</p>
            ) : (
              events.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#6B5B7B]">{ev.event_number}</span>
                      <span className="text-xs font-semibold">{ev.client_name}</span>
                      <span className="text-[11px] font-mono text-[var(--text-muted)]">
                        {ev.guest_count} plates × {formatINR(ev.price_per_plate)} ={" "}
                        {formatINR(ev.guest_count * ev.price_per_plate)}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--text-main)] mt-0.5">{ev.menu_summary}</div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {ev.event_date ? `Event: ${ev.event_date.slice(0, 10)} · ` : ""}
                      Adv: {formatINR(ev.advance_paid)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {(["quoted", "confirmed", "prepping", "completed"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={async () => {
                          const res = await fetch("/api/accounting/catering/events", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ id: ev.id, status: st }),
                          });
                          if (res.ok) {
                            setEvents((prev) =>
                              prev.map((row) => (row.id === ev.id ? { ...row, status: st } : row))
                            );
                          }
                        }}
                        className={`px-2 py-1 text-[10px] uppercase font-mono rounded-[2px] border cursor-pointer ${
                          ev.status === st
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
              if (!dishId || !ingId || dishId === ingId || !(Number(qtyPerUnit) > 0)) return;
              setSavingRecipe(true);
              try {
                const res = await fetch("/api/accounting/catering/recipes", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    dishItemId: dishId,
                    ingredientItemId: ingId,
                    qtyPerUnit: Number(qtyPerUnit),
                  }),
                });
                if (res.ok) await loadRecipes();
              } finally {
                setSavingRecipe(false);
              }
            }}
            className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
          >
            <div className="text-sm font-semibold">Link Dish → Raw Ingredient (Recipe BOM)</div>
            <p className="text-xs text-[var(--text-muted)]">
              Selling 1 serving of the dish in Counter Billing automatically deducts this ingredient quantity.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
              <select
                required
                value={dishId}
                onChange={(e) => setDishId(e.target.value)}
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="">Select Menu Dish…</option>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name}
                  </option>
                ))}
              </select>
              <select
                required
                value={ingId}
                onChange={(e) => setIngId(e.target.value)}
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="">Select Raw Ingredient…</option>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({it.unit})
                  </option>
                ))}
              </select>
              <input
                type="number"
                required
                min={0.001}
                step="0.001"
                value={qtyPerUnit}
                onChange={(e) => setQtyPerUnit(e.target.value)}
                placeholder="Qty per serving"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <button
                type="submit"
                disabled={savingRecipe}
                className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{savingRecipe ? "Linking…" : "Add Ingredient"}</span>
              </button>
            </div>
          </form>

          <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
            {recipes.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No recipe BOM links yet.</p>
            ) : (
              recipes.map((r) => (
                <div
                  key={r.id}
                  className="p-2.5 rounded-[2px] border border-[var(--border-subtle)] flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-semibold">{r.dish_name}</span>
                    <span className="text-[var(--text-muted)] mx-2">uses</span>
                    <span className="font-mono text-[#6B5B7B]">
                      {r.qty_per_unit} {r.ingredient_unit}
                    </span>{" "}
                    <span>{r.ingredient_name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch(`/api/accounting/catering/recipes?id=${r.id}`, {
                        method: "DELETE",
                      });
                      if (res.ok) await loadRecipes();
                    }}
                    className="text-rose-500 hover:opacity-75 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </main>
  );
}
