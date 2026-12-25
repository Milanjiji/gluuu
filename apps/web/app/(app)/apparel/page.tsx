"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, BarChart3, Layers, Plus, Scissors, Tag, Trash2 } from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface BrokenSizeRow {
  parentId: string;
  parentName: string;
  totalVariants: number;
  inStockVariants: number;
  outOfStockVariants: number;
  totalStock: number;
  missingVariants: string[];
}

interface SeasonBrandRow {
  season: string;
  brand: string;
  skuCount: number;
  stockUnits: number;
  stockValue: number;
}

interface SalespersonRow {
  salesperson: string;
  billCount: number;
  totalSales: number;
}

interface PromoRow {
  id: string;
  name: string;
  promo_type: "percent_off" | "buy_x_get_y";
  season_filter: string | null;
  brand_filter: string | null;
  discount_percent: number;
  buy_qty: number;
  get_qty: number;
  is_active: boolean;
}

interface ExchangeRow {
  id: string;
  returned_item_name: string;
  replacement_item_name: string;
  qty: number;
  price_difference: number;
  note: string | null;
  created_at: string;
}

interface ComboRow {
  id: string;
  name: string;
  combo_item_id: string;
  sale_price: number;
  sku: string | null;
  components: Array<{ itemId: string; name: string; sku: string | null; qty: number; stockQty: number }>;
}

interface SimpleItemOption {
  id: string;
  name: string;
  sku: string | null;
  sale_price: number;
  stock_qty: number;
  is_variant_parent?: boolean;
}

export default function ApparelHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"reports" | "promos" | "exchanges" | "combos">("reports");
  const [loading, setLoading] = useState(true);

  const [brokenSizes, setBrokenSizes] = useState<BrokenSizeRow[]>([]);
  const [seasonBrand, setSeasonBrand] = useState<SeasonBrandRow[]>([]);
  const [salespersons, setSalespersons] = useState<SalespersonRow[]>([]);
  const [promos, setPromos] = useState<PromoRow[]>([]);
  const [exchanges, setExchanges] = useState<ExchangeRow[]>([]);
  const [combos, setCombos] = useState<ComboRow[]>([]);
  const [catalogItems, setCatalogItems] = useState<SimpleItemOption[]>([]);

  const [comboName, setComboName] = useState("");
  const [comboPrice, setComboPrice] = useState("");
  const [comboSku, setComboSku] = useState("");
  const [comboComp1, setComboComp1] = useState("");
  const [comboComp2, setComboComp2] = useState("");
  const [savingCombo, setSavingCombo] = useState(false);

  const [promoName, setPromoName] = useState("");
  const [promoType, setPromoType] = useState<"percent_off" | "buy_x_get_y">("percent_off");
  const [discountPct, setDiscountPct] = useState("20");
  const [buyQty, setBuyQty] = useState("2");
  const [getQty, setGetQty] = useState("1");
  const [seasonFilter, setSeasonFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [savingPromo, setSavingPromo] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void Promise.all([
        fetch("/api/accounting/apparel/reports", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/accounting/apparel/promos", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/accounting/apparel/exchanges", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/accounting/apparel/combos", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/accounting/items?type=product&active=true&limit=200", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      ])
        .then(([rep, pr, ex, cb, itRes]) => {
          if (!active) return;
          if (rep?.success) {
            setBrokenSizes(rep.brokenSizes || []);
            setSeasonBrand(rep.seasonBrandSummary || []);
            setSalespersons(rep.salespersonSummary || []);
          }
          if (pr?.promos) setPromos(pr.promos);
          if (ex?.exchanges) setExchanges(ex.exchanges);
          if (cb?.combos) setCombos(cb.combos);
          if (Array.isArray(itRes?.items)) {
            setCatalogItems(itRes.items.filter((i: SimpleItemOption) => !i.is_variant_parent));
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

  if (storeType !== "apparel") {
    return (
      <main className="p-6 max-w-4xl mx-auto">
        <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-muted)]">
          Switch the left sidebar Store Type to <strong>Apparel &amp; Footwear</strong> to access Apparel Reports, Promos, and Exchanges.
        </div>
      </main>
    );
  }

  return (
    <main className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-main)]">Apparel Hub</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Broken-size alerts, season &amp; brand stock, promotions, and size exchange history.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {[
            { id: "reports" as const, label: "Reports", icon: BarChart3 },
            { id: "promos" as const, label: "Promos", icon: Tag },
            { id: "combos" as const, label: "Combo Sets", icon: Layers },
            { id: "exchanges" as const, label: "Size Exchanges", icon: Scissors },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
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
        <div className="p-8 text-xs text-[var(--text-muted)]">Loading apparel data…</div>
      ) : tab === "reports" ? (
        <div className="space-y-5">
          {/* Broken Sizes */}
          <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#F2C14E]" />
              <h2 className="text-sm font-semibold">Broken Size Sets (Partial Stock-Out)</h2>
            </div>
            {brokenSizes.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No broken size sets right now.</p>
            ) : (
              <div className="space-y-2">
                {brokenSizes.map((b) => (
                  <div
                    key={b.parentId}
                    className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[var(--text-main)]">{b.parentName}</div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        Out of stock: {b.missingVariants.join(", ")}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 text-[10px] font-mono rounded-[2px] bg-[#F2C14E]/25 text-[#28282E] dark:text-[#F2C14E]">
                      {b.inStockVariants}/{b.totalVariants} sizes left
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Season & Brand */}
            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
              <h2 className="text-sm font-semibold">Season &amp; Brand Stock</h2>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                    <th className="py-1.5 text-left">Season</th>
                    <th className="py-1.5 text-left">Brand</th>
                    <th className="py-1.5 text-right">Units</th>
                    <th className="py-1.5 text-right">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {seasonBrand.map((row, idx) => (
                    <tr key={idx} className="border-b border-[var(--border-subtle)]/50">
                      <td className="py-2">{row.season}</td>
                      <td className="py-2">{row.brand}</td>
                      <td className="py-2 text-right font-mono">{row.stockUnits}</td>
                      <td className="py-2 text-right font-mono">{formatINR(row.stockValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Floor Salesperson */}
            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
              <h2 className="text-sm font-semibold">Floor Salesperson Sales</h2>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                    <th className="py-1.5 text-left">Salesperson</th>
                    <th className="py-1.5 text-right">Bills</th>
                    <th className="py-1.5 text-right">Total Sales</th>
                  </tr>
                </thead>
                <tbody>
                  {salespersons.map((sp, idx) => (
                    <tr key={idx} className="border-b border-[var(--border-subtle)]/50">
                      <td className="py-2 font-medium">{sp.salesperson}</td>
                      <td className="py-2 text-right font-mono">{sp.billCount}</td>
                      <td className="py-2 text-right font-mono">{formatINR(sp.totalSales)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : tab === "promos" ? (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!promoName.trim()) return;
              setSavingPromo(true);
              try {
                const res = await fetch("/api/accounting/apparel/promos", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    name: promoName.trim(),
                    promoType,
                    discountPercent: promoType === "percent_off" ? Number(discountPct) || 0 : 0,
                    buyQty: promoType === "buy_x_get_y" ? Number(buyQty) || 2 : 2,
                    getQty: promoType === "buy_x_get_y" ? Number(getQty) || 1 : 1,
                    seasonFilter: seasonFilter.trim() || null,
                    brandFilter: brandFilter.trim() || null,
                  }),
                });
                const d = await res.json();
                if (res.ok && d.promo) {
                  setPromos((prev) => [d.promo, ...prev]);
                  setPromoName("");
                }
              } finally {
                setSavingPromo(false);
              }
            }}
            className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
          >
            <div className="text-sm font-semibold">Create Apparel Promo</div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={promoName}
                onChange={(e) => setPromoName(e.target.value)}
                placeholder="Promo Name (e.g. Winter 20% Off)"
                className="sm:col-span-2 px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <select
                value={promoType}
                onChange={(e) => setPromoType(e.target.value as "percent_off" | "buy_x_get_y")}
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="percent_off">Percentage Off (%)</option>
                <option value="buy_x_get_y">Buy X Get Y Free</option>
              </select>
              {promoType === "percent_off" ? (
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={discountPct}
                  onChange={(e) => setDiscountPct(e.target.value)}
                  placeholder="Discount %"
                  className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
              ) : (
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={buyQty}
                    onChange={(e) => setBuyQty(e.target.value)}
                    placeholder="Buy"
                    className="w-1/2 px-2.5 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                  <input
                    type="number"
                    min={1}
                    value={getQty}
                    onChange={(e) => setGetQty(e.target.value)}
                    placeholder="Get"
                    className="w-1/2 px-2.5 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <input
                type="text"
                value={seasonFilter}
                onChange={(e) => setSeasonFilter(e.target.value)}
                placeholder="Season tag (optional)"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                placeholder="Brand tag (optional)"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingPromo}
                  className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{savingPromo ? "Saving…" : "Add Promo"}</span>
                </button>
              </div>
            </div>
          </form>

          <div className="space-y-2">
            {promos.map((p) => (
              <div
                key={p.id}
                className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-semibold">{p.name}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {p.promo_type === "percent_off"
                      ? `${p.discount_percent}% off`
                      : `Buy ${p.buy_qty} Get ${p.get_qty} Free`}
                    {p.season_filter ? ` · Season: ${p.season_filter}` : ""}
                    {p.brand_filter ? ` · Brand: ${p.brand_filter}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch("/api/accounting/apparel/promos", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ id: p.id, isActive: !p.is_active }),
                      });
                      if (res.ok) {
                        setPromos((prev) =>
                          prev.map((row) => (row.id === p.id ? { ...row, is_active: !row.is_active } : row))
                        );
                      }
                    }}
                    className={`px-2.5 py-1 text-[10px] font-mono uppercase rounded-[2px] border cursor-pointer ${
                      p.is_active
                        ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30"
                        : "text-[var(--text-muted)] border-[var(--border-subtle)]"
                    }`}
                  >
                    {p.is_active ? "Active" : "Paused"}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch(`/api/accounting/apparel/promos?id=${p.id}`, {
                        method: "DELETE",
                      });
                      if (res.ok) {
                        setPromos((prev) => prev.filter((row) => row.id !== p.id));
                      }
                    }}
                    className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : tab === "combos" ? (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!comboName.trim() || !comboComp1 || !comboComp2 || comboComp1 === comboComp2) return;
              setSavingCombo(true);
              try {
                const res = await fetch("/api/accounting/apparel/combos", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    name: comboName.trim(),
                    salePrice: Number(comboPrice) || 0,
                    sku: comboSku.trim() || null,
                    components: [
                      { itemId: comboComp1, qty: 1 },
                      { itemId: comboComp2, qty: 1 },
                    ],
                  }),
                });
                if (res.ok) {
                  const listRes = await fetch("/api/accounting/apparel/combos", { cache: "no-store" });
                  const listData = await listRes.json();
                  if (listData?.combos) setCombos(listData.combos);
                  setComboName("");
                  setComboPrice("");
                  setComboSku("");
                  setComboComp1("");
                  setComboComp2("");
                }
              } finally {
                setSavingCombo(false);
              }
            }}
            className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
          >
            <div className="text-sm font-semibold">Create Combo / Lookbook Set</div>
            <p className="text-xs text-[var(--text-muted)]">
              Sell a 2-piece set (e.g. Kurta + Dupatta) at Counter Billing; stock is deducted from each piece automatically.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={comboName}
                onChange={(e) => setComboName(e.target.value)}
                placeholder="Set Name (e.g. Festive Kurta Set)"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="number"
                required
                min={0}
                step="0.01"
                value={comboPrice}
                onChange={(e) => setComboPrice(e.target.value)}
                placeholder="Set Sale Price (₹)"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                value={comboSku}
                onChange={(e) => setComboSku(e.target.value)}
                placeholder="Set SKU (optional)"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                required
                value={comboComp1}
                onChange={(e) => setComboComp1(e.target.value)}
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="">Select Piece 1…</option>
                {catalogItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({it.stock_qty} left)
                  </option>
                ))}
              </select>
              <select
                required
                value={comboComp2}
                onChange={(e) => setComboComp2(e.target.value)}
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="">Select Piece 2…</option>
                {catalogItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({it.stock_qty} left)
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingCombo}
                className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{savingCombo ? "Creating…" : "Create Combo Set"}</span>
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {combos.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No combo sets created yet.</p>
            ) : (
              combos.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-semibold">
                      {c.name} <span className="font-mono text-[#6B5B7B] ml-1">{formatINR(c.sale_price)}</span>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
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
                    className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
          <h2 className="text-sm font-semibold mb-2">Recent Size Exchanges</h2>
          {exchanges.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No size exchanges recorded yet.</p>
          ) : (
            exchanges.map((ex) => (
              <div
                key={ex.id}
                className="p-3 rounded-[2px] border border-[var(--border-subtle)] flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-medium">
                    {ex.qty} × {ex.returned_item_name} → {ex.replacement_item_name}
                  </div>
                  {ex.note && <div className="text-[11px] text-[var(--text-muted)]">{ex.note}</div>}
                </div>
                <div className="text-right font-mono">
                  <div>{ex.price_difference === 0 ? "₹0 diff" : formatINR(ex.price_difference)}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {new Date(ex.created_at).toLocaleDateString()}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </main>
  );
}
