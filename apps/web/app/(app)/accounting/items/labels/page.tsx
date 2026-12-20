"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Printer } from "lucide-react";

interface LabelItem {
  id: string;
  name: string;
  sale_price: number;
  barcode: string | null;
  is_active: boolean;
}

export default function BarcodeLabelsPage() {
  const [items, setItems] = useState<LabelItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/accounting/items?limit=100", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { items?: LabelItem[] }) => {
        if (!active) return;
        setItems((d.items || []).filter((i) => i.is_active && i.barcode));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl space-y-5">
      <div className="flex items-center justify-between print:hidden">
        <div className="flex items-center gap-3">
          <Link
            href="/accounting/items"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[#6B5B7B]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Items</span>
          </Link>
          <h1 className="text-lg font-semibold text-[var(--text-main)]">Barcode Labels</h1>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print labels</span>
        </button>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading items with barcodes...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-muted)]">
          No active items have barcodes assigned yet. Add or generate a barcode on any item first.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 print:grid-cols-3 print:gap-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="p-3 rounded-[2px] border border-[#28282E]/30 bg-white text-[#28282E] flex flex-col justify-between gap-2 break-inside-avoid"
            >
              <p className="text-xs font-semibold truncate">{item.name}</p>
              <div className="border-y border-dashed border-[#28282E]/30 py-1.5 text-center font-mono text-sm tracking-[0.2em]">
                {item.barcode}
              </div>
              <p className="text-xs font-mono font-semibold text-right">
                ₹{Number(item.sale_price).toFixed(2)}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
