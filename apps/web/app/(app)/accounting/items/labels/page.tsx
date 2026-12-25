"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Check, Download, Loader2, Plus, Printer, RefreshCw, Sliders, Trash2, X, Zap } from "lucide-react";
import { encodeCode128B, suggestSkuFromName } from "@/lib/accounting/barcode";
import { buildLabelsPdfBlob } from "@/lib/accounting/labels-pdf";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";
import { qzClient } from "@/lib/accounting/qz-tray";
import { buildTsplLabels, buildZplLabels } from "@/lib/accounting/thermal-print";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { useToast } from "@/components/ui/toast-provider";

interface LabelItem {
  id: string;
  name: string;
  sale_price: number;
  mrp?: number | null;
  barcode: string | null;
  sku?: string | null;
  bin_location?: string | null;
  is_active: boolean;
}

type LabelPresetId =
  | "a4-12"
  | "a4-24"
  | "a4-40"
  | "a4-65"
  | "thermal-50x25"
  | "thermal-38x25"
  | "thermal-38x25-2up"
  | "thermal-100x150"
  | "custom";

interface LabelPreset {
  id: LabelPresetId;
  label: string;
  kind: "a4" | "thermal";
  cols: number;
  rows: number; // for A4 pagination
  widthMm: number;
  heightMm: number;
  marginTopMm?: number;
  marginLeftMm?: number;
  gapXMm?: number;
  gapYMm?: number;
  orientation?: "portrait" | "landscape";
  paperKind?: "a4" | "letter" | "thermal";
  compact?: boolean;
}

const LABEL_PRESETS: Record<LabelPresetId, LabelPreset> = {
  "a4-12": {
    id: "a4-12",
    label: "A4 12-up (2×6 · 99×42mm)",
    kind: "a4",
    cols: 2,
    rows: 6,
    widthMm: 99.1,
    heightMm: 42.3,
  },
  "a4-24": {
    id: "a4-24",
    label: "A4 24-up (3×8 · 64×34mm)",
    kind: "a4",
    cols: 3,
    rows: 8,
    widthMm: 63.5,
    heightMm: 33.9,
  },
  "a4-40": {
    id: "a4-40",
    label: "A4 40-up (4×10 · 52.5×29.7mm)",
    kind: "a4",
    cols: 4,
    rows: 10,
    widthMm: 52.5,
    heightMm: 27.5,
    compact: true,
  },
  "a4-65": {
    id: "a4-65",
    label: "A4 65-up (5×13 · 38.1×21.2mm)",
    kind: "a4",
    cols: 5,
    rows: 13,
    widthMm: 38.1,
    heightMm: 21.2,
    compact: true,
  },
  "thermal-50x25": {
    id: "thermal-50x25",
    label: "Thermal 50×25mm (1-up)",
    kind: "thermal",
    cols: 1,
    rows: 1,
    widthMm: 50,
    heightMm: 25,
    compact: true,
  },
  "thermal-38x25": {
    id: "thermal-38x25",
    label: "Thermal 38×25mm (1-up)",
    kind: "thermal",
    cols: 1,
    rows: 1,
    widthMm: 38,
    heightMm: 25,
    compact: true,
  },
  "thermal-38x25-2up": {
    id: "thermal-38x25-2up",
    label: "Thermal 38×25mm (2-up)",
    kind: "thermal",
    cols: 2,
    rows: 1,
    widthMm: 38,
    heightMm: 25,
    compact: true,
  },
  "thermal-100x150": {
    id: "thermal-100x150",
    label: "Thermal 100×150mm (4×6″)",
    kind: "thermal",
    cols: 1,
    rows: 1,
    widthMm: 100,
    heightMm: 150,
  },
  custom: {
    id: "custom",
    label: "Custom Size (mm)",
    kind: "thermal",
    cols: 1,
    rows: 1,
    widthMm: 50,
    heightMm: 25,
    compact: true,
  },
};

function BarcodeSvg({ value, compact }: { value: string; compact?: boolean }) {
  const encoded = useMemo(() => encodeCode128B(value), [value]);
  if (!encoded) {
    return (
      <div className="py-0.5 text-center font-mono text-[10px] tracking-widest text-[#28282E]">
        {value}
      </div>
    );
  }
  const quietZone = 8;
  const viewWidth = encoded.totalWidth + quietZone * 2;
  return (
    <div className="flex flex-col items-center w-full">
      <svg
        viewBox={`0 0 ${viewWidth} 32`}
        className={`w-full ${compact ? "h-5" : "h-8"} max-w-[180px]`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Barcode ${value}`}
      >
        <rect x="0" y="0" width={viewWidth} height="32" fill="#FFFFFF" />
        {encoded.bars.map((bar, idx) => (
          <rect
            key={idx}
            x={quietZone + bar.x}
            y="1"
            width={bar.width}
            height="30"
            fill="#111111"
          />
        ))}
      </svg>
      <span
        className={`font-mono leading-none tracking-[0.12em] text-[#28282E] mt-0.5 truncate max-w-full ${
          compact ? "text-[8px]" : "text-[10px]"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function LabelStickerCard({
  item,
  widthMm,
  heightMm,
  compact,
  showPrice,
  showMrp,
  showSku,
  showBin,
}: {
  item: LabelItem;
  widthMm: number;
  heightMm: number;
  compact?: boolean;
  showPrice: boolean;
  showMrp?: boolean;
  showSku: boolean;
  showBin: boolean;
}) {
  const scanCode = (item.barcode || item.sku || "").trim();
  return (
    <div
      style={{ width: `${widthMm}mm`, height: `${heightMm}mm` }}
      className={`${
        compact ? "p-1" : "p-2"
      } rounded-[2px] border border-[#28282E]/30 bg-white text-[#28282E] flex flex-col justify-between overflow-hidden break-inside-avoid`}
    >
      <p
        className={`${
          compact ? "text-[9px]" : "text-[11px]"
        } font-semibold leading-tight truncate`}
      >
        {item.name}
      </p>
      {scanCode ? (
        <BarcodeSvg value={scanCode} compact={compact} />
      ) : (
        <div className="py-1 text-center font-mono text-[9px] text-[#7A7587] border border-dashed border-[#E3E0E8]">
          No SKU / Barcode
        </div>
      )}
      <div
        className={`flex items-center justify-between gap-1 font-mono text-[#555562] ${
          compact ? "text-[8px]" : "text-[10px]"
        }`}
      >
        <span className="truncate">
          {showSku && item.sku ? item.sku : ""}
          {showSku && item.sku && showBin && item.bin_location ? " · " : ""}
          {showBin && item.bin_location ? item.bin_location : ""}
        </span>
        {showPrice && (
          <span className="font-semibold text-[#28282E] shrink-0">
            {showMrp && item.mrp && Number(item.mrp) > Number(item.sale_price) && (
              <span className="line-through text-[#7A7587] mr-1 font-normal">
                ₹{Number(item.mrp).toFixed(0)}
              </span>
            )}
            ₹{Number(item.sale_price).toFixed(2)}
          </span>
        )}
      </div>
    </div>
  );
}

function LabelsContent() {
  const toast = useToast();
  const { storeType } = useActiveBusinessRole();
  const isApparel = storeType === "apparel";
  const [showMrp, setShowMrp] = useState(true);
  const searchParams = useSearchParams();
  const grnId = searchParams.get("grnId");
  const singleItemId = searchParams.get("itemId");

  const [allItems, setAllItems] = useState<LabelItem[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [edits, setEdits] = useState<Record<string, { sku: string; bin_location: string }>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [addItemId, setAddItemId] = useState("");
  const [presetId, setPresetId] = useState<LabelPresetId>("a4-24");
  const [customOpen, setCustomOpen] = useState(false);
  const [customPaper, setCustomPaper] = useState<"a4" | "letter" | "thermal">("a4");
  const [customOrientation, setCustomOrientation] = useState<"portrait" | "landscape">("portrait");
  const [customWidthMm, setCustomWidthMm] = useState("60");
  const [customHeightMm, setCustomHeightMm] = useState("30");
  const [customCols, setCustomCols] = useState("3");
  const [customRows, setCustomRows] = useState("8");
  const [customMarginTopMm, setCustomMarginTopMm] = useState("6");
  const [customMarginLeftMm, setCustomMarginLeftMm] = useState("6");
  const [customGapXMm, setCustomGapXMm] = useState("2");
  const [customGapYMm, setCustomGapYMm] = useState("2");

  // Direct Thermal Print (QZ Tray) optional mode
  const [directPrint, setDirectPrint] = useState(false);
  const [qzConnected, setQzConnected] = useState(false);
  const [qzPrinters, setQzPrinters] = useState<string[]>([]);
  const [qzPrinter, setQzPrinter] = useState("");
  const [qzLang, setQzLang] = useState<"tspl" | "zpl">("tspl");
  const [qzBusy, setQzBusy] = useState(false);
  const [qzError, setQzError] = useState<string | null>(null);
  const [showPrice, setShowPrice] = useState(false);
  const [showSku, setShowSku] = useState(true);
  const [showBin, setShowBin] = useState(true);
  const [grnLabel, setGrnLabel] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const itemsRes = await fetch("/api/accounting/items?limit=200", { cache: "no-store" });
        const itemsJson = (await itemsRes.json().catch(() => ({}))) as { items?: LabelItem[] };
        const activeItems = (itemsJson.items || []).filter((i) => i.is_active !== false);

        const initialCounts: Record<string, number> = {};
        const initialEdits: Record<string, { sku: string; bin_location: string }> = {};
        for (const it of activeItems) {
          initialEdits[it.id] = {
            sku: it.sku || "",
            bin_location: it.bin_location || "",
          };
        }

        if (grnId) {
          const grnRes = await fetch(`/api/accounting/grns/${grnId}`, { cache: "no-store" });
          const grnJson = (await grnRes.json().catch(() => ({}))) as {
            grn?: { grn_number?: string };
            lines?: Array<{ item_id?: string | null; quantity_received?: string | number }>;
          };
          if (active && grnJson.grn?.grn_number) {
            setGrnLabel(grnJson.grn.grn_number);
          }
          for (const ln of grnJson.lines || []) {
            if (ln.item_id) {
              const qty = Math.max(1, Math.ceil(Number(ln.quantity_received ?? 1)));
              initialCounts[ln.item_id] = (initialCounts[ln.item_id] ?? 0) + qty;
            }
          }
        } else if (singleItemId) {
          if (activeItems.some((i) => i.id === singleItemId)) {
            initialCounts[singleItemId] = 1;
          }
        } else {
          for (const it of activeItems.filter((i) => i.barcode || i.sku)) {
            initialCounts[it.id] = 1;
          }
        }

        if (!active) return;
        setAllItems(activeItems);
        setCounts(initialCounts);
        setEdits(initialEdits);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [grnId, singleItemId]);

  const activePreset = useMemo<LabelPreset>(() => {
    const base = LABEL_PRESETS[presetId];
    if (presetId !== "custom") return base;
    const w = Math.min(280, Math.max(12, Number(customWidthMm) || 50));
    const h = Math.min(280, Math.max(12, Number(customHeightMm) || 25));
    const cols = Math.min(10, Math.max(1, Math.floor(Number(customCols) || 1)));
    const rows =
      customPaper === "thermal"
        ? 1
        : Math.min(25, Math.max(1, Math.floor(Number(customRows) || 8)));
    const marginTopMm = Math.min(50, Math.max(0, Number(customMarginTopMm) || 0));
    const marginLeftMm = Math.min(50, Math.max(0, Number(customMarginLeftMm) || 0));
    const gapXMm = Math.min(30, Math.max(0, Number(customGapXMm) || 0));
    const gapYMm = Math.min(30, Math.max(0, Number(customGapYMm) || 0));
    return {
      ...base,
      kind: customPaper === "thermal" ? "thermal" : "a4",
      paperKind: customPaper,
      orientation: customOrientation,
      widthMm: w,
      heightMm: h,
      cols,
      rows,
      marginTopMm,
      marginLeftMm,
      gapXMm,
      gapYMm,
      compact: w < 55 || h < 30,
    };
  }, [
    presetId,
    customPaper,
    customOrientation,
    customWidthMm,
    customHeightMm,
    customCols,
    customRows,
    customMarginTopMm,
    customMarginLeftMm,
    customGapXMm,
    customGapYMm,
  ]);

  const selectedItems = useMemo(
    () => allItems.filter((it) => (counts[it.id] ?? 0) > 0),
    [allItems, counts]
  );

  const availableToAdd = useMemo(
    () => allItems.filter((it) => (counts[it.id] ?? 0) === 0),
    [allItems, counts]
  );

  const stickers = useMemo(() => {
    const out: Array<{ item: LabelItem; key: string }> = [];
    for (const item of selectedItems) {
      const qty = Math.min(500, Math.max(0, Math.floor(counts[item.id] ?? 0)));
      for (let i = 0; i < qty; i++) {
        out.push({ item, key: `${item.id}-${i}` });
      }
    }
    return out;
  }, [selectedItems, counts]);

  const a4Pages = useMemo(() => {
    if (activePreset.kind !== "a4") return [];
    const perPage = activePreset.cols * activePreset.rows;
    const pages: Array<Array<{ item: LabelItem; key: string }>> = [];
    for (let i = 0; i < stickers.length; i += perPage) {
      pages.push(stickers.slice(i, i + perPage));
    }
    return pages;
  }, [stickers, activePreset]);

  const thermalRows = useMemo(() => {
    if (activePreset.kind !== "thermal") return [];
    const rows: Array<Array<{ item: LabelItem; key: string }>> = [];
    for (let i = 0; i < stickers.length; i += activePreset.cols) {
      rows.push(stickers.slice(i, i + activePreset.cols));
    }
    return rows;
  }, [stickers, activePreset]);

  const handleSaveItemMeta = async (item: LabelItem) => {
    const draft = edits[item.id];
    if (!draft || savingId) return;
    const nextSku = draft.sku.trim() || null;
    const nextBin = draft.bin_location.trim() || null;
    if ((item.sku || null) === nextSku && (item.bin_location || null) === nextBin) {
      return;
    }
    setSavingId(item.id);
    try {
      const res = await fetch(`/api/accounting/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sku: nextSku, bin_location: nextBin }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.show({ title: data.error || "Could not update SKU / shelf", variant: "error" });
        return;
      }
      setAllItems((prev) =>
        prev.map((it) =>
          it.id === item.id ? { ...it, sku: nextSku, bin_location: nextBin } : it
        )
      );
      toast.show({ title: `Updated ${item.name}` });
    } finally {
      setSavingId(null);
    }
  };

  const handleAddItem = () => {
    if (!addItemId) return;
    setCounts((prev) => ({ ...prev, [addItemId]: 1 }));
    setAddItemId("");
  };

  const getPrintLayout = () => {
    const isThermal = activePreset.kind === "thermal";
    const mTop = activePreset.marginTopMm ?? (isThermal ? 1 : 6);
    const mLeft = activePreset.marginLeftMm ?? (isThermal ? 1 : 6);
    const gapX = activePreset.gapXMm ?? 2;
    const gapY = activePreset.gapYMm ?? 2;
    const baseW = activePreset.paperKind === "letter" ? 216 : 210;
    const baseH = activePreset.paperKind === "letter" ? 279 : 297;
    const sheetWidthMm = isThermal
      ? mLeft * 2 + activePreset.cols * activePreset.widthMm + Math.max(0, activePreset.cols - 1) * gapX
      : activePreset.orientation === "landscape"
        ? baseH
        : baseW;
    const sheetHeightMm = isThermal
      ? mTop * 2 + activePreset.heightMm
      : activePreset.orientation === "landscape"
        ? baseW
        : baseH;
    const pages = isThermal
      ? thermalRows.map((r) => r.map((x) => x.item))
      : a4Pages.map((p) => p.map((x) => x.item));
    return {
      pages,
      layout: {
        sheetWidthMm,
        sheetHeightMm,
        cols: activePreset.cols,
        widthMm: activePreset.widthMm,
        heightMm: activePreset.heightMm,
        marginTopMm: mTop,
        marginLeftMm: mLeft,
        gapXMm: gapX,
        gapYMm: gapY,
        showPrice,
        showMrp: isApparel && showMrp,
        showSku,
        showBin,
      },
    };
  };

  const handleDownloadPdf = () => {
    if (stickers.length === 0) return;
    const { pages, layout } = getPrintLayout();
    const blob = buildLabelsPdfBlob(pages, layout);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = grnLabel ? `labels-${grnLabel}.pdf` : "gluuu-labels.pdf";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const refreshQzPrinters = async () => {
    setQzBusy(true);
    setQzError(null);
    try {
      const printers = await qzClient.listPrinters();
      setQzConnected(true);
      setQzPrinters(printers);
      if (printers.length > 0) {
        setQzPrinter((prev) => (prev && printers.includes(prev) ? prev : printers[0]));
      } else {
        setQzError("No printers found on this computer.");
      }
    } catch (err) {
      setQzConnected(false);
      setQzError(
        err instanceof Error
          ? err.message
          : "QZ Tray is not running. Start QZ Tray or turn off Direct Print."
      );
    } finally {
      setQzBusy(false);
    }
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        const savedEnabled = localStorage.getItem("gluuu_qz_enabled") === "1";
        const savedPrinter = localStorage.getItem("gluuu_qz_printer") || "";
        const savedLang = localStorage.getItem("gluuu_qz_lang");
        if (savedPrinter) setQzPrinter(savedPrinter);
        if (savedLang === "tspl" || savedLang === "zpl") setQzLang(savedLang);
        if (savedEnabled) {
          setDirectPrint(true);
          void refreshQzPrinters();
        }
      } catch {}
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const handleToggleDirectPrint = () => {
    const next = !directPrint;
    setDirectPrint(next);
    try {
      localStorage.setItem("gluuu_qz_enabled", next ? "1" : "0");
    } catch {}
    if (next) {
      void refreshQzPrinters();
    } else {
      setQzError(null);
    }
  };

  const handlePrint = async () => {
    if (stickers.length === 0) return;
    if (directPrint) {
      if (!qzPrinter) {
        toast.show({ title: "Select a thermal printer first", variant: "error" });
        return;
      }
      setQzBusy(true);
      setQzError(null);
      try {
        const rows =
          activePreset.kind === "thermal"
            ? thermalRows.map((r) => r.map((x) => x.item))
            : (() => {
                const chunked: LabelItem[][] = [];
                for (let i = 0; i < stickers.length; i += activePreset.cols) {
                  chunked.push(stickers.slice(i, i + activePreset.cols).map((x) => x.item));
                }
                return chunked;
              })();
        const tLayout = {
          cols: activePreset.cols,
          widthMm: activePreset.widthMm,
          heightMm: activePreset.heightMm,
          gapXMm: activePreset.gapXMm ?? 2,
          gapYMm: activePreset.gapYMm ?? 2,
          showPrice,
          showSku,
          showBin,
        };
        const raw =
          qzLang === "zpl" ? buildZplLabels(rows, tLayout) : buildTsplLabels(rows, tLayout);
        await qzClient.printRaw(qzPrinter, raw);
        toast.show({
          title: `Sent ${stickers.length} ${stickers.length === 1 ? "label" : "labels"} directly to ${qzPrinter}`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Direct print failed";
        setQzError(msg);
        toast.show({ title: msg, variant: "error" });
      } finally {
        setQzBusy(false);
      }
      return;
    }
    window.print();
  };

  const dynamicPrintLayout = getPrintLayout().layout;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl space-y-5 print:p-0 print:m-0 print:max-w-none print:space-y-0">
      <style>{`@media print { @page { size: ${dynamicPrintLayout.sheetWidthMm}mm ${dynamicPrintLayout.sheetHeightMm}mm; margin: 0; } .label-sheet-page { min-height: 0 !important; height: auto !important; } }`}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <Link
            href={grnId ? `/accounting/grns/${grnId}` : "/accounting/items"}
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[#6B5B7B]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{grnId ? "Back to GRN" : "Back to Items"}</span>
          </Link>
          <h1 className="text-lg font-semibold text-[var(--text-main)]">
            Barcode &amp; SKU Labels {grnLabel ? `— ${grnLabel}` : ""}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={stickers.length === 0}
            onClick={handleDownloadPdf}
            className="px-3.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-main)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            disabled={stickers.length === 0 || qzBusy}
            onClick={() => void handlePrint()}
            className="px-3.5 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {qzBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
            <span>
              {directPrint ? "Direct Print" : "Print"} {stickers.length}{" "}
              {stickers.length === 1 ? "Label" : "Labels"}
              {!directPrint && activePreset.kind === "a4" && a4Pages.length > 0
                ? ` (${a4Pages.length} A4)`
                : ""}
            </span>
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md">
            <select
              value={addItemId}
              onChange={(e) => setAddItemId(e.target.value)}
              className="flex-1 px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
            >
              <option value="">
                {availableToAdd.length === 0
                  ? "All active items added"
                  : "Add another item to print..."}
              </option>
              {availableToAdd.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.name} {it.sku ? `(${it.sku})` : it.barcode ? `(${it.barcode})` : ""}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!addItemId}
              onClick={handleAddItem}
              className="px-3 py-1.5 rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="min-w-[240px]">
              <AccountingSelect
                ariaLabel="Sticker paper size"
                value={presetId}
                onChange={(v) => {
                  const next = v as LabelPresetId;
                  setPresetId(next);
                  if (next === "custom") setCustomOpen(true);
                }}
                options={Object.values(LABEL_PRESETS).map((p) => ({
                  value: p.id,
                  label: p.label,
                }))}
              />
            </div>

            {presetId === "custom" && (
              <button
                type="button"
                onClick={() => setCustomOpen(true)}
                className="px-2.5 py-1.5 rounded-[2px] border border-[#6B5B7B] text-[#6B5B7B] hover:bg-[#6B5B7B]/10 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>
                  {customPaper.toUpperCase()} · {activePreset.cols}
                  {customPaper === "thermal" ? "-up" : `×${activePreset.rows}`} ·{" "}
                  {activePreset.widthMm}×{activePreset.heightMm}mm
                </span>
              </button>
            )}

            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showPrice}
                onChange={(e) => setShowPrice(e.target.checked)}
                className="accent-[#6B5B7B]"
              />
              <span>Show Price</span>
            </label>
            {isApparel && showPrice && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showMrp}
                  onChange={(e) => setShowMrp(e.target.checked)}
                  className="accent-[#6B5B7B]"
                />
                <span>Hangtag MRP</span>
              </label>
            )}
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showSku}
                onChange={(e) => setShowSku(e.target.checked)}
                className="accent-[#6B5B7B]"
              />
              <span>SKU</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showBin}
                onChange={(e) => setShowBin(e.target.checked)}
                className="accent-[#6B5B7B]"
              />
              <span>Shelf</span>
            </label>
          </div>
        </div>

        {activePreset.kind === "a4" && (
          <p className="text-[11px] text-[var(--text-muted)]">
            Print tip: in your browser print dialog, set <strong>Scale = 100%</strong> and{" "}
            <strong>Margins = None / Minimum</strong> so stickers align with pre-cut A4 sheets.
          </p>
        )}

        {/* Direct Thermal Print (QZ Tray) Toggle */}
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={directPrint}
                onClick={handleToggleDirectPrint}
                className={`relative inline-flex h-5 w-9 items-center rounded-[2px] border transition-colors cursor-pointer ${
                  directPrint
                    ? "bg-[#F2C14E] border-[#DFAC37]"
                    : "bg-[var(--bg-canvas)] border-[var(--border-subtle)]"
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-[2px] transition-transform ${
                    directPrint
                      ? "translate-x-4 bg-[#28282E]"
                      : "translate-x-0.5 bg-[var(--text-muted)]"
                  }`}
                />
              </button>
              <div className="flex items-center gap-1.5 text-xs">
                <Zap className={`w-3.5 h-3.5 ${directPrint ? "text-[#B8891B]" : "text-[var(--text-muted)]"}`} />
                <span className="font-medium text-[var(--text-main)]">
                  Direct Thermal Print (1-Click, No Dialog)
                </span>
                <span className="text-[11px] text-[var(--text-muted)] hidden sm:inline">
                  via QZ Tray
                </span>
              </div>
            </div>

            {directPrint && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`px-2 py-0.5 rounded-[2px] text-[10px] font-mono uppercase ${
                    qzConnected
                      ? "bg-emerald-500/10 text-emerald-700 border border-emerald-500/30"
                      : "bg-rose-500/10 text-rose-700 border border-rose-500/30"
                  }`}
                >
                  {qzConnected ? "QZ Connected" : "Not Connected"}
                </span>
                <div className="min-w-[180px]">
                  <AccountingSelect
                    ariaLabel="Thermal printer"
                    value={qzPrinter}
                    onChange={(v) => {
                      setQzPrinter(v);
                      try {
                        localStorage.setItem("gluuu_qz_printer", v);
                      } catch {}
                    }}
                    options={
                      qzPrinters.length > 0
                        ? qzPrinters.map((p) => ({ value: p, label: p }))
                        : [{ value: "", label: "No printer detected" }]
                    }
                  />
                </div>
                <div className="min-w-[140px]">
                  <AccountingSelect
                    ariaLabel="Printer command language"
                    value={qzLang}
                    onChange={(v) => {
                      const nextLang = v as "tspl" | "zpl";
                      setQzLang(nextLang);
                      try {
                        localStorage.setItem("gluuu_qz_lang", nextLang);
                      } catch {}
                    }}
                    options={[
                      { value: "tspl", label: "TSPL (TSC / Rugtek)" },
                      { value: "zpl", label: "ZPL (Zebra)" },
                    ]}
                  />
                </div>
                <button
                  type="button"
                  disabled={qzBusy}
                  onClick={() => void refreshQzPrinters()}
                  className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${qzBusy ? "animate-spin" : ""}`} />
                  <span>Refresh</span>
                </button>
              </div>
            )}
          </div>

          {directPrint && qzError && (
            <div className="p-2.5 rounded-[2px] border border-[#F2C14E] bg-[#FEF9EC] text-[#28282E] text-[11px] flex flex-wrap items-center justify-between gap-2">
              <span>{qzError}</span>
              <a
                href="https://qz.io/download/"
                target="_blank"
                rel="noreferrer"
                className="underline font-semibold text-[#6B5B7B]"
              >
                Download QZ Tray
              </a>
            </div>
          )}
        </div>

        {!loading && selectedItems.length > 0 && (
          <div className="border border-[var(--border-subtle)] rounded-[2px] max-h-64 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-canvas)] border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <tr>
                  <th className="text-left px-3 py-2 font-medium">Item</th>
                  <th className="text-left px-3 py-2 font-medium">SKU (editable)</th>
                  <th className="text-left px-3 py-2 font-medium">Shelf / Bin</th>
                  <th className="text-right px-3 py-2 font-medium w-24">Copies</th>
                  <th className="w-20 px-2 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {selectedItems.map((item) => {
                  const draft = edits[item.id] ?? {
                    sku: item.sku || "",
                    bin_location: item.bin_location || "",
                  };
                  const dirty =
                    (item.sku || "") !== draft.sku.trim() ||
                    (item.bin_location || "") !== draft.bin_location.trim();
                  return (
                    <tr key={item.id}>
                      <td className="px-3 py-1.5 font-medium text-[var(--text-main)]">
                        <div>{item.name}</div>
                        {item.barcode && (
                          <div className="text-[10px] font-mono text-[var(--text-muted)]">
                            Barcode: {item.barcode}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-1.5">
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={draft.sku}
                            onChange={(e) =>
                              setEdits((prev) => ({
                                ...prev,
                                [item.id]: { ...draft, sku: e.target.value },
                              }))
                            }
                            placeholder="e.g. TSH-BLU-M"
                            className="w-36 px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-xs outline-none focus:border-[#6B5B7B]"
                          />
                          <button
                            type="button"
                            title="Generate SKU"
                            onClick={() =>
                              setEdits((prev) => ({
                                ...prev,
                                [item.id]: { ...draft, sku: suggestSkuFromName(item.name) },
                              }))
                            }
                            className="px-1.5 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[10px] text-[#6B5B7B] cursor-pointer"
                          >
                            Gen
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="text"
                          value={draft.bin_location}
                          onChange={(e) =>
                            setEdits((prev) => ({
                              ...prev,
                              [item.id]: { ...draft, bin_location: e.target.value },
                            }))
                          }
                          placeholder="e.g. Aisle 2, Rack B"
                          className="w-36 px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs outline-none focus:border-[#6B5B7B]"
                        />
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <input
                          type="number"
                          min="1"
                          max="500"
                          value={counts[item.id] ?? 1}
                          onChange={(e) =>
                            setCounts((prev) => ({
                              ...prev,
                              [item.id]: Math.max(1, Math.min(500, Number(e.target.value) || 1)),
                            }))
                          }
                          className="w-20 px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-right font-mono text-xs outline-none focus:border-[#6B5B7B]"
                        />
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {dirty && (
                            <button
                              type="button"
                              disabled={savingId === item.id}
                              onClick={() => void handleSaveItemMeta(item)}
                              title="Save SKU & Shelf"
                              className="px-2 py-1 rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white text-[10px] font-medium inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3 h-3" />
                              <span>Save</span>
                            </button>
                          )}
                          <button
                            type="button"
                            title="Remove from print list"
                            onClick={() =>
                              setCounts((prev) => {
                                const next = { ...prev };
                                delete next[item.id];
                                return next;
                              })
                            }
                            className="p-1 rounded-[2px] text-[var(--text-muted)] hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading items...</span>
        </div>
      ) : selectedItems.length === 0 ? (
        <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-muted)]">
          No items selected. Use the <strong>Add another item to print</strong> dropdown above to pick items.
        </div>
      ) : activePreset.kind === "a4" ? (
        /* A4 Sheet visualization & print */
        <div className="space-y-6 print:space-y-0">
          {a4Pages.map((pageStickers, pageIdx) => (
            <div key={pageIdx} className="space-y-1.5 print:space-y-0">
              <div className="text-[11px] font-mono text-[var(--text-muted)] print:hidden">
                A4 Sheet {pageIdx + 1} of {a4Pages.length} ({pageStickers.length} labels ·{" "}
                {activePreset.cols}×{activePreset.rows})
              </div>
              <div
                className="label-sheet-page mx-auto rounded-[2px] border border-[var(--border-subtle)] bg-white shadow-sm print:shadow-none print:border-0 print:mx-0 grid content-start"
                style={{
                  width: `${
                    activePreset.paperKind === "letter"
                      ? activePreset.orientation === "landscape"
                        ? 279
                        : 216
                      : activePreset.orientation === "landscape"
                        ? 297
                        : 210
                  }mm`,
                  minHeight: `${
                    activePreset.paperKind === "letter"
                      ? activePreset.orientation === "landscape"
                        ? 216
                        : 279
                      : activePreset.orientation === "landscape"
                        ? 210
                        : 297
                  }mm`,
                  paddingTop: `${activePreset.marginTopMm ?? 6}mm`,
                  paddingBottom: `${activePreset.marginTopMm ?? 6}mm`,
                  paddingLeft: `${activePreset.marginLeftMm ?? 6}mm`,
                  paddingRight: `${activePreset.marginLeftMm ?? 6}mm`,
                  columnGap: `${activePreset.gapXMm ?? 2}mm`,
                  rowGap: `${activePreset.gapYMm ?? 2}mm`,
                  gridTemplateColumns: `repeat(${activePreset.cols}, ${activePreset.widthMm}mm)`,
                  breakAfter: pageIdx < a4Pages.length - 1 ? "page" : "auto",
                }}
              >
                {pageStickers.map(({ item, key }) => (
                  <LabelStickerCard
                    key={key}
                    item={item}
                    widthMm={activePreset.widthMm}
                    heightMm={activePreset.heightMm}
                    compact={activePreset.compact}
                    showPrice={showPrice}
                    showMrp={isApparel && showMrp}
                    showSku={showSku}
                    showBin={showBin}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Thermal roll (1-up, 2-up, or custom columns per row) */
        <div
          className="flex flex-wrap gap-2 print:block print:space-y-1"
          style={{ rowGap: `${activePreset.gapYMm ?? 2}mm` }}
        >
          {thermalRows.map((row, idx) => (
            <div
              key={idx}
              style={{
                columnGap: `${activePreset.gapXMm ?? 2}mm`,
                paddingLeft: `${activePreset.marginLeftMm ?? 2}mm`,
                paddingRight: `${activePreset.marginLeftMm ?? 2}mm`,
              }}
              className="inline-flex items-stretch py-1 rounded-[2px] border border-dashed border-[var(--border-subtle)] print:border-0 print:py-0 break-inside-avoid"
            >
              {row.map(({ item, key }) => (
                <LabelStickerCard
                  key={key}
                  item={item}
                  widthMm={activePreset.widthMm}
                  heightMm={activePreset.heightMm}
                  compact={activePreset.compact}
                  showPrice={showPrice}
                  showMrp={isApparel && showMrp}
                  showSku={showSku}
                  showBin={showBin}
                />
              ))}
            </div>
          ))}
        </div>
      )}

      {customOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
          <div className="w-full max-w-5xl rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] shrink-0">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-main)]">
                  Custom Paper &amp; Label Layout
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Accurate 1:1 scaled sheet preview (in mm) — verify exact fit before printing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomOpen(false)}
                className="p-1 rounded-[2px] text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-5 overflow-y-auto">
              {/* Left: Controls */}
              <div className="space-y-3.5 text-xs">
                <div className="space-y-1.5">
                  <label className="block font-medium text-[var(--text-main)]">Paper Type</label>
                  <AccountingSelect
                    ariaLabel="Custom paper type"
                    value={customPaper}
                    onChange={(v) => setCustomPaper(v as "a4" | "letter" | "thermal")}
                    options={[
                      { value: "a4", label: "A4 Sheet (210 × 297 mm)" },
                      { value: "letter", label: "Letter Sheet (216 × 279 mm)" },
                      { value: "thermal", label: "Thermal Roll (continuous)" },
                    ]}
                  />
                </div>

                {customPaper !== "thermal" && (
                  <div className="space-y-1.5">
                    <label className="block font-medium text-[var(--text-main)]">Orientation</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(["portrait", "landscape"] as const).map((orient) => (
                        <button
                          key={orient}
                          type="button"
                          onClick={() => setCustomOrientation(orient)}
                          className={`py-1.5 rounded-[2px] border text-xs font-medium capitalize cursor-pointer ${
                            customOrientation === orient
                              ? "border-[#6B5B7B] bg-[#6B5B7B] text-white"
                              : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-main)]"
                          }`}
                        >
                          {orient}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block font-medium text-[var(--text-main)]">
                      Labels per row
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      value={customCols}
                      onChange={(e) => setCustomCols(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-xs outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                  {customPaper !== "thermal" && (
                    <div className="space-y-1">
                      <label className="block font-medium text-[var(--text-main)]">
                        Rows per sheet
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="25"
                        value={customRows}
                        onChange={(e) => setCustomRows(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-xs outline-none focus:border-[#6B5B7B]"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block font-medium text-[var(--text-main)]">
                      Label Width (mm)
                    </label>
                    <input
                      type="number"
                      min="12"
                      max="280"
                      value={customWidthMm}
                      onChange={(e) => setCustomWidthMm(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-xs outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-medium text-[var(--text-main)]">
                      Label Height (mm)
                    </label>
                    <input
                      type="number"
                      min="12"
                      max="280"
                      value={customHeightMm}
                      onChange={(e) => setCustomHeightMm(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-xs outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block font-medium text-[var(--text-main)]">
                      Top / Bottom Margin (mm)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="50"
                      step="0.5"
                      value={customMarginTopMm}
                      onChange={(e) => setCustomMarginTopMm(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-xs outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-medium text-[var(--text-main)]">
                      Left / Right Margin (mm)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="50"
                      step="0.5"
                      value={customMarginLeftMm}
                      onChange={(e) => setCustomMarginLeftMm(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-xs outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block font-medium text-[var(--text-main)]">
                      Horizontal Gap (mm)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="30"
                      step="0.5"
                      value={customGapXMm}
                      onChange={(e) => setCustomGapXMm(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-xs outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-medium text-[var(--text-main)]">
                      Vertical Gap (mm)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="30"
                      step="0.5"
                      value={customGapYMm}
                      onChange={(e) => setCustomGapYMm(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-xs outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                </div>

                {customPaper !== "thermal" &&
                  (() => {
                    const baseW = customPaper === "a4" ? 210 : 216;
                    const baseH = customPaper === "a4" ? 297 : 279;
                    const sheetW = customOrientation === "landscape" ? baseH : baseW;
                    const sheetH = customOrientation === "landscape" ? baseW : baseH;
                    const mTop = activePreset.marginTopMm ?? 6;
                    const mLeft = activePreset.marginLeftMm ?? 6;
                    const gapX = activePreset.gapXMm ?? 2;
                    const gapY = activePreset.gapYMm ?? 2;
                    const usedW =
                      mLeft * 2 +
                      activePreset.cols * activePreset.widthMm +
                      Math.max(0, activePreset.cols - 1) * gapX;
                    const usedH =
                      mTop * 2 +
                      activePreset.rows * activePreset.heightMm +
                      Math.max(0, activePreset.rows - 1) * gapY;
                    if (usedW > sheetW || usedH > sheetH) {
                      return (
                        <div className="p-2.5 rounded-[2px] border border-[#F2C14E] bg-[#FEF9EC] text-[#28282E] text-[11px]">
                          Grid + margins ({Math.round(usedW)}×{Math.round(usedH)}mm) exceeds{" "}
                          {customPaper.toUpperCase()} ({sheetW}×{sheetH}mm). Reduce columns, rows,
                          margins, gaps, or label size.
                        </div>
                      );
                    }
                    return (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Fits {activePreset.cols * activePreset.rows} labels per{" "}
                        {customPaper.toUpperCase()} sheet ({Math.round(usedW)}×{Math.round(usedH)}
                        mm used of {sheetW}×{sheetH}mm).
                      </p>
                    );
                  })()}
              </div>

              {/* Right: Accurate Mm-Scaled Sheet Preview */}
              <div className="flex flex-col items-center justify-start p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-auto">
                {(() => {
                  const SCALE = customOrientation === "landscape" ? 1.3 : 1.5;
                  const baseW = customPaper === "a4" ? 210 : 216;
                  const baseH = customPaper === "a4" ? 297 : 279;
                  const mTop = activePreset.marginTopMm ?? 6;
                  const mLeft = activePreset.marginLeftMm ?? 6;
                  const gapX = activePreset.gapXMm ?? 2;
                  const gapY = activePreset.gapYMm ?? 2;
                  const sheetWMm =
                    customPaper === "thermal"
                      ? mLeft * 2 +
                        activePreset.cols * activePreset.widthMm +
                        Math.max(0, activePreset.cols - 1) * gapX
                      : customOrientation === "landscape"
                        ? baseH
                        : baseW;
                  const sheetHMm =
                    customPaper === "thermal"
                      ? mTop * 2 + activePreset.heightMm * 3 + gapY * 2
                      : customOrientation === "landscape"
                        ? baseW
                        : baseH;
                  const totalPreviewCount =
                    customPaper === "thermal"
                      ? activePreset.cols * 3
                      : activePreset.cols * activePreset.rows;

                  return (
                    <>
                      <div className="flex items-center justify-between w-full max-w-[380px] mb-2 text-[10px] font-mono text-[var(--text-muted)]">
                        <span>
                          {customPaper === "thermal"
                            ? `THERMAL ROLL (${Math.round(sheetWMm)}mm wide)`
                            : `${customPaper.toUpperCase()} ${customOrientation.toUpperCase()} (${sheetWMm}×${sheetHMm}mm)`}
                        </span>
                        <span>
                          {activePreset.widthMm}×{activePreset.heightMm}mm · {activePreset.cols}
                          {customPaper === "thermal" ? "-up" : `×${activePreset.rows}`}
                        </span>
                      </div>
                      <div
                        className="bg-white border border-[#28282E]/35 rounded-[2px] shadow-sm overflow-hidden shrink-0"
                        style={{
                          width: `${sheetWMm * SCALE}px`,
                          height: `${sheetHMm * SCALE}px`,
                          paddingTop: `${mTop * SCALE}px`,
                          paddingBottom: `${mTop * SCALE}px`,
                          paddingLeft: `${mLeft * SCALE}px`,
                          paddingRight: `${mLeft * SCALE}px`,
                        }}
                      >
                        <div
                          className="grid content-start"
                          style={{
                            gridTemplateColumns: `repeat(${activePreset.cols}, ${activePreset.widthMm * SCALE}px)`,
                            columnGap: `${gapX * SCALE}px`,
                            rowGap: `${gapY * SCALE}px`,
                          }}
                        >
                          {Array.from({ length: totalPreviewCount }).map((_, idx) => (
                            <div
                              key={idx}
                              style={{
                                width: `${activePreset.widthMm * SCALE}px`,
                                height: `${activePreset.heightMm * SCALE}px`,
                              }}
                              className="border border-[#28282E]/30 rounded-[1px] px-1 py-0.5 flex flex-col justify-between bg-white overflow-hidden"
                            >
                              <span className="block text-[7px] font-semibold text-[#28282E] truncate leading-tight">
                                Sample Product
                              </span>
                              <div className="my-0.5 flex-1 min-h-[6px] max-h-[16px] w-full bg-[repeating-linear-gradient(90deg,#111_0px,#111_1px,transparent_1px,transparent_2.5px)] opacity-85" />
                              <span className="block text-[6px] font-mono text-[#555562] truncate leading-none">
                                SKU-{String(idx + 1).padStart(3, "0")}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] shrink-0">
              <button
                type="button"
                onClick={() => setCustomOpen(false)}
                className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold cursor-pointer"
              >
                Apply Custom Layout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BarcodeLabelsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading labels...</span>
        </div>
      }
    >
      <LabelsContent />
    </Suspense>
  );
}
