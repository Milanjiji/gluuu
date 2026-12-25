"use client";

import React, { useState } from "react";
import { Plus, Sparkles, Trash2, X } from "lucide-react";

export interface VariantOptionDef {
  name: string;
  valuesText: string;
}

export interface GeneratedVariantRow {
  key: string;
  options: Record<string, string>;
  sku: string;
  sale_price: string;
  stock_qty: string;
  opening_unit_cost: string;
  bin_location: string;
}

function toSkuCode(text: string, maxLen = 4): string {
  return text
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, maxLen);
}

function parseValues(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export function VariantBuilder({
  productName,
  defaultPrice,
  defaultCost,
  options,
  onOptionsChange,
  variants,
  onVariantsChange,
  isApparel = false,
}: {
  productName: string;
  defaultPrice: string;
  defaultCost: string;
  options: VariantOptionDef[];
  onOptionsChange: (next: VariantOptionDef[]) => void;
  variants: GeneratedVariantRow[];
  onVariantsChange: (next: GeneratedVariantRow[]) => void;
  isApparel?: boolean;
}) {
  const [draftValues, setDraftValues] = useState<Record<number, string>>({});
  const [priceAdjustments, setPriceAdjustments] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const commitDraftValue = (idx: number, currentOptions = options): VariantOptionDef[] => {
    const raw = (draftValues[idx] ?? "").trim();
    if (!raw) return currentOptions;
    const existing = parseValues(currentOptions[idx]?.valuesText ?? "");
    const incoming = parseValues(raw); // handles accidental comma-separated paste/entry
    const merged = parseValues([...existing, ...incoming].join(","));
    const next = [...currentOptions];
    next[idx] = { ...next[idx], valuesText: merged.join(", ") };
    onOptionsChange(next);
    setDraftValues((prev) => ({ ...prev, [idx]: "" }));
    return next;
  };

  const removeValue = (idx: number, valueToRemove: string) => {
    const existing = parseValues(options[idx]?.valuesText ?? "");
    const next = [...options];
    next[idx] = {
      ...next[idx],
      valuesText: existing.filter((v) => v !== valueToRemove).join(", "),
    };
    onOptionsChange(next);
  };

  const handleGenerate = () => {
    setError(null);
    // Commit any pending typed value in any option row first
    let workingOptions = [...options];
    for (let i = 0; i < workingOptions.length; i++) {
      if ((draftValues[i] ?? "").trim()) {
        workingOptions = commitDraftValue(i, workingOptions);
      }
    }

    const parsed = workingOptions
      .map((o) => ({
        name: o.name.trim(),
        values: parseValues(o.valuesText),
      }))
      .filter((o) => o.name && o.values.length > 0);

    if (parsed.length === 0) {
      setError("Add at least one option (e.g. Color) with at least one value (e.g. Black).");
      return;
    }

    // Cartesian product
    let combos: Array<Record<string, string>> = [{}];
    for (const opt of parsed) {
      const next: Array<Record<string, string>> = [];
      for (const base of combos) {
        for (const val of opt.values) {
          next.push({ ...base, [opt.name]: val });
        }
      }
      combos = next;
    }

    if (combos.length > 50) {
      setError("At most 50 variant combinations can be created at once.");
      return;
    }

    const basePrice = Number(defaultPrice || "0") || 0;
    const basePrefix = toSkuCode(productName || "ITEM", 4) || "ITEM";
    const generated: GeneratedVariantRow[] = combos.map((combo, idx) => {
      const suffix = Object.values(combo)
        .map((v) => toSkuCode(v, 3))
        .filter(Boolean)
        .join("-");
      const key = Object.values(combo).join(" / ");
      let extraPrice = 0;
      if (isApparel) {
        for (const [optName, optVal] of Object.entries(combo)) {
          const adj = Number(priceAdjustments[`${optName.toLowerCase()}:${optVal.toLowerCase()}`] || "0");
          if (Number.isFinite(adj)) extraPrice += adj;
        }
      }
      const finalPrice = Math.max(0, basePrice + extraPrice);
      return {
        key: `${key}-${idx}`,
        options: combo,
        sku: suffix ? `${basePrefix}-${suffix}` : `${basePrefix}-${idx + 1}`,
        sale_price: String(finalPrice),
        stock_qty: "0",
        opening_unit_cost: defaultCost || "0",
        bin_location: "",
      };
    });

    onVariantsChange(generated);
  };

  return (
    <div className="p-3 rounded-[2px] border border-[#6B5B7B]/35 bg-[#F4F0F7]/40 dark:bg-[#2C2535]/40 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[var(--text-main)]">
            Product Variants (Parent–Child)
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            Type one value at a time (e.g. Black) and press Enter or Add.
          </p>
        </div>
        {options.length < 3 && (
          <button
            type="button"
            onClick={() => onOptionsChange([...options, { name: "", valuesText: "" }])}
            className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add Option</span>
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        {options.map((opt, idx) => {
          const chips = parseValues(opt.valuesText);
          const draft = draftValues[idx] ?? "";
          return (
            <div
              key={idx}
              className="p-2.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={opt.name}
                  onChange={(e) => {
                    const next = [...options];
                    next[idx] = { ...opt, name: e.target.value };
                    onOptionsChange(next);
                  }}
                  placeholder="Option name (e.g. Color, Size)"
                  className="w-40 px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs font-medium outline-none focus:border-[#6B5B7B]"
                />
                <div className="flex-1 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.includes(",")) {
                        // Auto-split if user types or pastes comma-separated values
                        const existing = parseValues(opt.valuesText);
                        const incoming = parseValues(val);
                        const merged = parseValues([...existing, ...incoming].join(","));
                        const next = [...options];
                        next[idx] = { ...opt, valuesText: merged.join(", ") };
                        onOptionsChange(next);
                        setDraftValues((prev) => ({ ...prev, [idx]: "" }));
                        return;
                      }
                      setDraftValues((prev) => ({ ...prev, [idx]: val }));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        commitDraftValue(idx);
                      }
                    }}
                    placeholder="Type one value (e.g. Black) & press Enter"
                    className="flex-1 px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs outline-none focus:border-[#6B5B7B]"
                  />
                  <button
                    type="button"
                    disabled={!draft.trim()}
                    onClick={() => commitDraftValue(idx)}
                    className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[11px] font-medium text-[var(--text-main)] disabled:opacity-40 cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                {options.length > 1 && (
                  <button
                    type="button"
                    title="Remove option"
                    onClick={() => onOptionsChange(options.filter((_, i) => i !== idx))}
                    className="p-1 rounded-[2px] text-[var(--text-muted)] hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {chips.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {chips.map((val) => {
                    const adjKey = `${opt.name.trim().toLowerCase()}:${val.toLowerCase()}`;
                    return (
                      <span
                        key={val}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-[#F4F0F7] dark:bg-[#2C2535] border border-[#6B5B7B]/30 text-xs text-[#6B5B7B] dark:text-[#C5B3D9]"
                      >
                        <span>{val}</span>
                        {isApparel && (
                          <input
                            type="number"
                            value={priceAdjustments[adjKey] ?? ""}
                            onChange={(e) =>
                              setPriceAdjustments((prev) => ({ ...prev, [adjKey]: e.target.value }))
                            }
                            placeholder="+₹"
                            title={`Extra price for ${val} (e.g. 100 for +₹100)`}
                            className="w-12 ml-0.5 px-1 py-0 text-[10px] font-mono rounded-[2px] border border-[#6B5B7B]/30 bg-[var(--bg-surface)] text-[var(--text-main)]"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => removeValue(idx, val)}
                          className="hover:text-rose-600 cursor-pointer"
                          aria-label={`Remove ${val}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleGenerate}
          className="px-3 py-1.5 rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Generate Variant Matrix</span>
        </button>
        {variants.length > 0 && (
          <span className="text-[11px] font-mono text-[var(--text-muted)]">
            {variants.length} {variants.length === 1 ? "variant" : "variants"} ready
          </span>
        )}
      </div>

      {error && <p className="text-[11px] text-rose-600">{error}</p>}

      {variants.length > 0 && (
        <div className="border border-[var(--border-subtle)] rounded-[2px] bg-[var(--bg-surface)] max-h-60 overflow-auto">
          <table className="w-full text-[11px]">
            <thead className="bg-[var(--bg-canvas)] border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
              <tr>
                <th className="text-left px-2 py-1.5 font-medium">Variant</th>
                <th className="text-left px-2 py-1.5 font-medium">SKU</th>
                <th className="text-right px-2 py-1.5 font-medium">Price (₹)</th>
                <th className="text-right px-2 py-1.5 font-medium">Stock</th>
                <th className="text-right px-2 py-1.5 font-medium">Cost (₹)</th>
                <th className="text-left px-2 py-1.5 font-medium">Shelf</th>
                <th className="w-7 px-1" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {variants.map((v, idx) => (
                <tr key={v.key}>
                  <td className="px-2 py-1 font-medium text-[var(--text-main)] whitespace-nowrap">
                    {Object.values(v.options).join(" / ")}
                  </td>
                  <td className="px-2 py-1">
                    <input
                      type="text"
                      value={v.sku}
                      onChange={(e) => {
                        const next = [...variants];
                        next[idx] = { ...v, sku: e.target.value };
                        onVariantsChange(next);
                      }}
                      className="w-28 px-1.5 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-[11px]"
                    />
                  </td>
                  <td className="px-2 py-1 text-right">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={v.sale_price}
                      onChange={(e) => {
                        const next = [...variants];
                        next[idx] = { ...v, sale_price: e.target.value };
                        onVariantsChange(next);
                      }}
                      className="w-20 px-1.5 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-right font-mono text-[11px]"
                    />
                  </td>
                  <td className="px-2 py-1 text-right">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={v.stock_qty}
                      onChange={(e) => {
                        const next = [...variants];
                        next[idx] = { ...v, stock_qty: e.target.value };
                        onVariantsChange(next);
                      }}
                      className="w-16 px-1.5 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-right font-mono text-[11px]"
                    />
                  </td>
                  <td className="px-2 py-1 text-right">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={v.opening_unit_cost}
                      onChange={(e) => {
                        const next = [...variants];
                        next[idx] = { ...v, opening_unit_cost: e.target.value };
                        onVariantsChange(next);
                      }}
                      className="w-20 px-1.5 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-right font-mono text-[11px]"
                    />
                  </td>
                  <td className="px-2 py-1">
                    <input
                      type="text"
                      value={v.bin_location}
                      onChange={(e) => {
                        const next = [...variants];
                        next[idx] = { ...v, bin_location: e.target.value };
                        onVariantsChange(next);
                      }}
                      placeholder="A2-B"
                      className="w-20 px-1.5 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px]"
                    />
                  </td>
                  <td className="px-1 py-1 text-right">
                    <button
                      type="button"
                      onClick={() => onVariantsChange(variants.filter((_, i) => i !== idx))}
                      className="p-1 text-[var(--text-muted)] hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
