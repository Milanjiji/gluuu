"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  FileText,
  Globe,
  Pencil,
  Plus,
  Printer,
  ShieldCheck,
  Ship,
  Trash2,
} from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface EximProfile {
  iec_code: string;
  ad_code: string;
  lut_number: string;
  lut_valid_until: string;
  default_port_code: string;
  default_currency: string;
}

interface ShipmentItem {
  id: string;
  description: string;
  hsn_code: string;
  quantity: number;
  unit: string;
  foreign_unit_price: number;
  foreign_amount: number;
  inr_amount: number;
}

interface Shipment {
  id: string;
  shipment_number: string;
  direction: "export" | "import";
  party_name: string;
  party_country: string;
  incoterm: string;
  currency: string;
  exchange_rate: number;
  port_loading: string | null;
  port_discharge: string | null;
  shipping_bill_no: string | null;
  shipping_bill_date: string | null;
  bl_awb_number: string | null;
  carrier_name: string | null;
  export_scheme: string;
  freight_inr: number;
  insurance_inr: number;
  customs_bcd_inr: number;
  customs_igst_inr: number;
  foreign_total: number;
  inr_total: number;
  invoice_id: string | null;
  invoice_number: string | null;
  status: "draft" | "customs_filed" | "in_transit" | "cleared" | "settled";
  items: ShipmentItem[];
}

const NEXT_STATUS: Record<Shipment["status"], Shipment["status"] | null> = {
  draft: "customs_filed",
  customs_filed: "in_transit",
  in_transit: "cleared",
  cleared: "settled",
  settled: null,
};

export default function EximHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"shipments" | "compliance">("shipments");
  const [dirFilter, setDirFilter] = useState<"all" | "export" | "import">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [profile, setProfile] = useState<EximProfile>({
    iec_code: "",
    ad_code: "",
    lut_number: "",
    lut_valid_until: "",
    default_port_code: "INNSA1",
    default_currency: "USD",
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Create shipment form
  const [direction, setDirection] = useState<"export" | "import">("export");
  const [partyName, setPartyName] = useState("");
  const [partyCountry, setPartyCountry] = useState("United States");
  const [incoterm, setIncoterm] = useState<"FOB" | "CIF" | "EXW" | "CFR" | "DDP">("FOB");
  const [currency, setCurrency] = useState("USD");
  const [exchangeRate, setExchangeRate] = useState("84.50");
  const [portLoading, setPortLoading] = useState("INNSA1 (Nhava Sheva)");
  const [portDischarge, setPortDischarge] = useState("USNYC (New York)");
  const [shippingBillNo, setShippingBillNo] = useState("");
  const [blAwbNumber, setBlAwbNumber] = useState("");
  const [exportScheme, setExportScheme] = useState<"LUT_ZERO_GST" | "IGST_PAID">("LUT_ZERO_GST");
  const [customsBcd, setCustomsBcd] = useState("0");
  const [customsIgst, setCustomsIgst] = useState("0");
  const [freightInr, setFreightInr] = useState("0");
  const [lines, setLines] = useState([
    { description: "", hsnCode: "62052000", quantity: "100", unit: "pcs", foreignUnitPrice: "12" },
  ]);

  // Commercial Invoice print preview
  const [printShipment, setPrintShipment] = useState<Shipment | null>(null);

  // Edit Customs / BL modal
  const [editShipment, setEditShipment] = useState<Shipment | null>(null);
  const [editSbNo, setEditSbNo] = useState("");
  const [editBlNo, setEditBlNo] = useState("");
  const [editBcd, setEditBcd] = useState("0");
  const [editIgst, setEditIgst] = useState("0");

  async function refreshAll() {
    setError(null);
    const [pRes, sRes] = await Promise.all([
      fetch("/api/accounting/exim/profile"),
      fetch("/api/accounting/exim/shipments"),
    ]);
    const pJson = await pRes.json();
    const sJson = await sRes.json();
    if (pJson.success && pJson.profile) {
      setProfile({
        iec_code: pJson.profile.iec_code || "",
        ad_code: pJson.profile.ad_code || "",
        lut_number: pJson.profile.lut_number || "",
        lut_valid_until: pJson.profile.lut_valid_until || "",
        default_port_code: pJson.profile.default_port_code || "INNSA1",
        default_currency: pJson.profile.default_currency || "USD",
      });
    }
    if (sJson.success) setShipments(sJson.shipments || []);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [pRes, sRes] = await Promise.all([
          fetch("/api/accounting/exim/profile"),
          fetch("/api/accounting/exim/shipments"),
        ]);
        const pJson = await pRes.json();
        const sJson = await sRes.json();
        if (!active) return;
        if (pJson.success && pJson.profile) {
          setProfile({
            iec_code: pJson.profile.iec_code || "",
            ad_code: pJson.profile.ad_code || "",
            lut_number: pJson.profile.lut_number || "",
            lut_valid_until: pJson.profile.lut_valid_until || "",
            default_port_code: pJson.profile.default_port_code || "INNSA1",
            default_currency: pJson.profile.default_currency || "USD",
          });
        }
        if (sJson.success) setShipments(sJson.shipments || []);
      } catch {
        if (active) setError("Failed to load EXIM data");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const kpis = useMemo(() => {
    const exportsInr = shipments
      .filter((s) => s.direction === "export")
      .reduce((sum, s) => sum + s.inr_total, 0);
    const importsInr = shipments
      .filter((s) => s.direction === "import")
      .reduce((sum, s) => sum + s.inr_total, 0);
    const customsPaid = shipments.reduce(
      (sum, s) => sum + s.customs_bcd_inr + s.customs_igst_inr,
      0
    );
    const inTransit = shipments.filter((s) => s.status === "in_transit").length;
    const settled = shipments.filter((s) => s.status === "settled").length;
    return { exportsInr, importsInr, customsPaid, inTransit, settled };
  }, [shipments]);

  const filteredShipments = useMemo(() => {
    if (dirFilter === "all") return shipments;
    return shipments.filter((s) => s.direction === dirFilter);
  }, [shipments, dirFilter]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setError(null);
    try {
      const res = await fetch("/api/accounting/exim/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          iecCode: profile.iec_code || null,
          adCode: profile.ad_code || null,
          lutNumber: profile.lut_number || null,
          lutValidUntil: profile.lut_valid_until || null,
          defaultPortCode: profile.default_port_code || "INNSA1",
          defaultCurrency: profile.default_currency || "USD",
        }),
      });
      if (!res.ok) {
        setError("Failed to save compliance profile");
        return;
      }
      await refreshAll();
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleCreateShipment(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const validItems = lines
      .filter((l) => l.description.trim() && l.hsnCode.trim())
      .map((l) => ({
        description: l.description.trim(),
        hsnCode: l.hsnCode.trim(),
        quantity: Number(l.quantity) || 1,
        unit: l.unit.trim() || "pcs",
        foreignUnitPrice: Number(l.foreignUnitPrice) || 0,
      }));
    if (!partyName.trim() || validItems.length === 0) {
      setError("Enter party name and at least one item with HSN code");
      return;
    }

    const res = await fetch("/api/accounting/exim/shipments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        direction,
        partyName: partyName.trim(),
        partyCountry: partyCountry.trim() || "United States",
        incoterm,
        currency,
        exchangeRate: Number(exchangeRate) || 84,
        portLoading: portLoading.trim() || null,
        portDischarge: portDischarge.trim() || null,
        shippingBillNo: shippingBillNo.trim() || null,
        blAwbNumber: blAwbNumber.trim() || null,
        exportScheme: direction === "import" ? "IMPORT_CUSTOMS" : exportScheme,
        freightInr: Number(freightInr) || 0,
        customsBcdInr: direction === "import" ? Number(customsBcd) || 0 : 0,
        customsIgstInr: direction === "import" ? Number(customsIgst) || 0 : 0,
        items: validItems,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not create shipment");
      return;
    }
    setPartyName("");
    setShippingBillNo("");
    setBlAwbNumber("");
    await refreshAll();
  }

  async function handleAdvanceStatus(sh: Shipment) {
    const next = NEXT_STATUS[sh.status];
    if (!next) return;
    const res = await fetch("/api/accounting/exim/shipments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_status", id: sh.id, status: next }),
    });
    if (res.ok) await refreshAll();
  }

  async function handleCreateExportInvoice(id: string) {
    setError(null);
    const res = await fetch("/api/accounting/exim/shipments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_export_invoice", id }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not generate export invoice");
      return;
    }
    await refreshAll();
  }

  async function handleDeleteDraft(id: string) {
    const res = await fetch(`/api/accounting/exim/shipments?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) await refreshAll();
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-main)]">
              Import / Export (EXIM) Hub
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Multi-currency shipments, IEC/LUT compliance, customs duty, shipping bills &amp; export invoices
              {storeType !== "exim" ? " (Switch Store Type to Import/Export for sidebar shortcut)" : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1 rounded-[2px]">
          <button
            type="button"
            onClick={() => setTab("shipments")}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[2px] cursor-pointer ${
              tab === "shipments"
                ? "bg-[#6B5B7B] text-white"
                : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
            }`}
          >
            <Ship className="w-3.5 h-3.5" />
            Shipments
          </button>
          <button
            type="button"
            onClick={() => setTab("compliance")}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[2px] cursor-pointer ${
              tab === "compliance"
                ? "bg-[#6B5B7B] text-white"
                : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            IEC / LUT Profile
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: "Total Exports", val: formatINR(kpis.exportsInr), tone: "text-emerald-600 dark:text-emerald-400" },
          { label: "Total Imports", val: formatINR(kpis.importsInr), tone: "text-[#6B5B7B]" },
          { label: "Customs Duty / IGST", val: formatINR(kpis.customsPaid) },
          { label: "In Transit", val: String(kpis.inTransit), tone: "text-[#DFAC37]" },
          { label: "Settled", val: String(kpis.settled), tone: "text-[#F2C14E]" },
        ].map((k) => (
          <div
            key={k.label}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-3"
          >
            <div className="text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
              {k.label}
            </div>
            <div className={`text-lg font-semibold mt-0.5 ${k.tone || "text-[var(--text-main)]"}`}>
              {k.val}
            </div>
          </div>
        ))}
      </div>

      {error && (
        <div className="border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs px-3 py-2 rounded-[2px]">
          {error}
        </div>
      )}

      {/* TAB 1: SHIPMENTS */}
      {tab === "shipments" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateShipment}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit text-xs"
          >
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#F2C14E]" />
              New Export / Import Shipment
            </h2>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDirection("export")}
                className={`py-1.5 rounded-[2px] font-medium border cursor-pointer ${
                  direction === "export"
                    ? "bg-[#6B5B7B] text-white border-[#6B5B7B]"
                    : "border-[var(--border-subtle)]"
                }`}
              >
                Export
              </button>
              <button
                type="button"
                onClick={() => setDirection("import")}
                className={`py-1.5 rounded-[2px] font-medium border cursor-pointer ${
                  direction === "import"
                    ? "bg-[#6B5B7B] text-white border-[#6B5B7B]"
                    : "border-[var(--border-subtle)]"
                }`}
              >
                Import
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder={direction === "export" ? "Foreign Buyer *" : "Overseas Supplier *"}
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <input
                value={partyCountry}
                onChange={(e) => setPartyCountry(e.target.value)}
                placeholder="Country"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <select
                value={incoterm}
                onChange={(e) => setIncoterm(e.target.value as typeof incoterm)}
                className="px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              >
                {["FOB", "CIF", "EXW", "CFR", "DDP"].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              >
                {["USD", "EUR", "GBP", "AED", "SGD", "JPY"].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.01"
                value={exchangeRate}
                onChange={(e) => setExchangeRate(e.target.value)}
                placeholder="FX Rate ₹"
                className="px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                value={portLoading}
                onChange={(e) => setPortLoading(e.target.value)}
                placeholder="Port of Loading"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <input
                value={portDischarge}
                onChange={(e) => setPortDischarge(e.target.value)}
                placeholder="Port of Discharge"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                value={shippingBillNo}
                onChange={(e) => setShippingBillNo(e.target.value)}
                placeholder={direction === "export" ? "Shipping Bill No." : "Bill of Entry No."}
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <input
                value={blAwbNumber}
                onChange={(e) => setBlAwbNumber(e.target.value)}
                placeholder="BL / AWB No."
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>

            {direction === "export" ? (
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={exportScheme}
                  onChange={(e) => setExportScheme(e.target.value as typeof exportScheme)}
                  className="px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                >
                  <option value="LUT_ZERO_GST">LUT (0% IGST)</option>
                  <option value="IGST_PAID">With IGST (18%)</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={freightInr}
                  onChange={(e) => setFreightInr(e.target.value)}
                  placeholder="Freight INR"
                  className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={0}
                  value={customsBcd}
                  onChange={(e) => setCustomsBcd(e.target.value)}
                  placeholder="BCD ₹"
                  className="px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
                <input
                  type="number"
                  min={0}
                  value={customsIgst}
                  onChange={(e) => setCustomsIgst(e.target.value)}
                  placeholder="IGST ₹"
                  className="px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
                <input
                  type="number"
                  min={0}
                  value={freightInr}
                  onChange={(e) => setFreightInr(e.target.value)}
                  placeholder="Freight ₹"
                  className="px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
            )}

            <div className="space-y-1.5 pt-1 border-t border-[var(--border-subtle)]">
              <div className="flex justify-between items-center">
                <span className="text-[var(--text-muted)] font-medium">Cargo Items &amp; HSN</span>
                <button
                  type="button"
                  onClick={() =>
                    setLines((prev) => [
                      ...prev,
                      { description: "", hsnCode: "62052000", quantity: "1", unit: "pcs", foreignUnitPrice: "10" },
                    ])
                  }
                  className="text-[#6B5B7B] hover:underline cursor-pointer"
                >
                  + Add Line
                </button>
              </div>
              {lines.map((l, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1">
                  <input
                    value={l.description}
                    onChange={(e) =>
                      setLines((p) => p.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))
                    }
                    placeholder="Item"
                    className="col-span-5 px-2 py-1.5 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                  <input
                    value={l.hsnCode}
                    onChange={(e) =>
                      setLines((p) => p.map((x, i) => (i === idx ? { ...x, hsnCode: e.target.value } : x)))
                    }
                    placeholder="HSN"
                    className="col-span-3 px-1.5 py-1.5 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                  <input
                    type="number"
                    min="0.01"
                    value={l.quantity}
                    onChange={(e) =>
                      setLines((p) => p.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))
                    }
                    placeholder="Qty"
                    className="col-span-2 px-1.5 py-1.5 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={l.foreignUnitPrice}
                    onChange={(e) =>
                      setLines((p) =>
                        p.map((x, i) => (i === idx ? { ...x, foreignUnitPrice: e.target.value } : x))
                      )
                    }
                    placeholder={currency}
                    className="col-span-2 px-1.5 py-1.5 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                </div>
              ))}
            </div>

            <button
              type="submit"
              className="w-full py-2 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium cursor-pointer"
            >
              Create Shipment
            </button>
          </form>

          <div className="lg:col-span-2 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Shipments ({filteredShipments.length})</h2>
              <div className="flex gap-1">
                {(["all", "export", "import"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setDirFilter(f)}
                    className={`px-2.5 py-1 text-xs rounded-[2px] capitalize border cursor-pointer ${
                      dirFilter === f
                        ? "bg-[#6B5B7B] text-white border-[#6B5B7B]"
                        : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">Loading shipments...</p>
            ) : filteredShipments.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">No shipments yet.</p>
            ) : (
              <div className="space-y-2.5">
                {filteredShipments.map((sh) => {
                  const nextStatus = NEXT_STATUS[sh.status];
                  return (
                    <div
                      key={sh.id}
                      className="border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] p-3 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-[#6B5B7B]">
                            {sh.shipment_number}
                          </span>
                          <span className="uppercase text-[10px] px-1.5 py-0.5 rounded-[2px] border border-[var(--border-subtle)]">
                            {sh.direction} • {sh.incoterm}
                          </span>
                          <strong className="text-sm">{sh.party_name}</strong>
                          <span className="text-[var(--text-muted)]">({sh.party_country})</span>
                        </div>
                        <span className="uppercase text-[10px] px-2 py-0.5 rounded-[2px] bg-[#F2C14E]/20 text-[#9c6f00] dark:text-[#F2C14E] font-medium">
                          {sh.status.replace("_", " ")}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[var(--text-muted)]">
                        <div>
                          <span className="block text-[10px] uppercase">Foreign Value</span>
                          <strong className="text-[var(--text-main)]">
                            {sh.currency} {sh.foreign_total.toFixed(2)} (@ ₹{sh.exchange_rate})
                          </strong>
                        </div>
                        <div>
                          <span className="block text-[10px] uppercase">Landed / INR Total</span>
                          <strong className="text-[var(--text-main)]">{formatINR(sh.inr_total)}</strong>
                        </div>
                        <div>
                          <span className="block text-[10px] uppercase">Ports</span>
                          <span className="text-[var(--text-main)]">
                            {sh.port_loading || "—"} → {sh.port_discharge || "—"}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] uppercase">SB / BOE / BL</span>
                          <span className="text-[var(--text-main)]">
                            {sh.shipping_bill_no || sh.bl_awb_number || "Pending"}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border-subtle)]">
                        {nextStatus && (
                          <button
                            type="button"
                            onClick={() => void handleAdvanceStatus(sh)}
                            className="px-2.5 py-1 rounded-[2px] bg-[#6B5B7B] text-white cursor-pointer capitalize"
                          >
                            Mark {nextStatus.replace("_", " ")}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditShipment(sh);
                            setEditSbNo(sh.shipping_bill_no || "");
                            setEditBlNo(sh.bl_awb_number || "");
                            setEditBcd(String(sh.customs_bcd_inr));
                            setEditIgst(String(sh.customs_igst_inr));
                          }}
                          className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          Customs / BL
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintShipment(sh)}
                          className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          Commercial Invoice
                        </button>
                        {sh.direction === "import" && (
                          <Link
                            href="/accounting/bills/new"
                            className="px-2.5 py-1 rounded-[2px] bg-[#28282E] text-white flex items-center gap-1"
                          >
                            <FileText className="w-3 h-3" />
                            Record Bill
                          </Link>
                        )}
                        {sh.direction === "export" && !sh.invoice_id && (
                          <button
                            type="button"
                            onClick={() => void handleCreateExportInvoice(sh.id)}
                            className="px-2.5 py-1 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
                          >
                            Post INR Invoice
                          </button>
                        )}
                        {sh.invoice_id && (
                          <Link
                            href={`/accounting/invoices/${sh.invoice_id}`}
                            className="px-2.5 py-1 rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B] flex items-center gap-1"
                          >
                            <FileText className="w-3 h-3" />
                            {sh.invoice_number || "Invoice"}
                          </Link>
                        )}
                        {sh.status === "draft" && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteDraft(sh.id)}
                            className="text-rose-500 p-1 cursor-pointer ml-auto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: IEC / LUT COMPLIANCE */}
      {tab === "compliance" && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-4 text-xs"
        >
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#F2C14E]" />
            EXIM Compliance Profile (IEC, AD Code &amp; LUT)
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[var(--text-muted)] mb-1">IEC Code (10-digit)</label>
              <input
                value={profile.iec_code}
                onChange={(e) => setProfile({ ...profile, iec_code: e.target.value.toUpperCase() })}
                placeholder="AAACH1234K"
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Bank AD Code</label>
              <input
                value={profile.ad_code}
                onChange={(e) => setProfile({ ...profile, ad_code: e.target.value })}
                placeholder="0001234-5600001"
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">LUT ARN Number</label>
              <input
                value={profile.lut_number}
                onChange={(e) => setProfile({ ...profile, lut_number: e.target.value })}
                placeholder="AD290325000123A"
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">LUT Valid Until</label>
              <input
                type="date"
                value={profile.lut_valid_until}
                onChange={(e) => setProfile({ ...profile, lut_valid_until: e.target.value })}
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Default Port Code</label>
              <input
                value={profile.default_port_code}
                onChange={(e) => setProfile({ ...profile, default_port_code: e.target.value })}
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Default Currency</label>
              <select
                value={profile.default_currency}
                onChange={(e) => setProfile({ ...profile, default_currency: e.target.value })}
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              >
                {["USD", "EUR", "GBP", "AED", "SGD"].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="px-4 py-2 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
          >
            Save EXIM Profile
          </button>
        </form>
      )}

      {/* COMMERCIAL INVOICE & PACKING LIST PRINT MODAL */}
      {printShipment && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl border border-[var(--border-subtle)] bg-white text-[#28282E] rounded-[2px] p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-start justify-between border-b border-zinc-200 pb-3">
              <div>
                <div className="text-[11px] font-mono text-[#6B5B7B] font-semibold">
                  COMMERCIAL INVOICE &amp; PACKING LIST • {printShipment.shipment_number}
                </div>
                <h3 className="text-base font-bold mt-0.5">
                  {printShipment.party_name} ({printShipment.party_country})
                </h3>
                <p className="text-zinc-600">
                  IEC: {profile.iec_code || "—"} • AD Code: {profile.ad_code || "—"}
                  {profile.lut_number ? ` • LUT: ${profile.lut_number}` : ""}
                </p>
                <p className="text-zinc-600">
                  Incoterm: {printShipment.incoterm} • Ports: {printShipment.port_loading || "—"} →{" "}
                  {printShipment.port_discharge || "—"}
                  {printShipment.shipping_bill_no
                    ? ` • SB/BOE: ${printShipment.shipping_bill_no}`
                    : ""}
                  {printShipment.bl_awb_number ? ` • BL/AWB: ${printShipment.bl_awb_number}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium flex items-center gap-1 cursor-pointer print:hidden"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-zinc-500">
                  <th className="py-1.5">Description</th>
                  <th className="py-1.5">HSN</th>
                  <th className="py-1.5 text-right">Qty</th>
                  <th className="py-1.5 text-right">Unit ({printShipment.currency})</th>
                  <th className="py-1.5 text-right">Total ({printShipment.currency})</th>
                  <th className="py-1.5 text-right">INR Eq.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {printShipment.items.map((it) => (
                  <tr key={it.id}>
                    <td className="py-2 font-medium">{it.description}</td>
                    <td className="py-2 font-mono">{it.hsn_code}</td>
                    <td className="py-2 text-right">
                      {it.quantity} {it.unit}
                    </td>
                    <td className="py-2 text-right">{it.foreign_unit_price.toFixed(2)}</td>
                    <td className="py-2 text-right">{it.foreign_amount.toFixed(2)}</td>
                    <td className="py-2 text-right">{formatINR(it.inr_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-between items-center pt-3 border-t border-zinc-200 font-semibold">
              <span>FX Rate: 1 {printShipment.currency} = ₹{printShipment.exchange_rate}</span>
              <span>
                Total: {printShipment.currency} {printShipment.foreign_total.toFixed(2)} (
                {formatINR(printShipment.inr_total)})
              </span>
            </div>
            <div className="flex justify-end print:hidden">
              <button
                type="button"
                onClick={() => setPrintShipment(null)}
                className="px-3 py-1.5 rounded-[2px] border border-zinc-300 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT CUSTOMS / BL MODAL */}
      {editShipment && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              const res = await fetch("/api/accounting/exim/shipments", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "update_status",
                  id: editShipment.id,
                  status: editShipment.status,
                  shippingBillNo: editSbNo.trim() || null,
                  blAwbNumber: editBlNo.trim() || null,
                  customsBcdInr: Number(editBcd) || 0,
                  customsIgstInr: Number(editIgst) || 0,
                }),
              });
              if (!res.ok) {
                setError("Could not update customs details");
                return;
              }
              setEditShipment(null);
              await refreshAll();
            }}
            className="w-full max-w-sm border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold">
              Update Customs &amp; BL — {editShipment.shipment_number}
            </h3>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">
                {editShipment.direction === "export" ? "Shipping Bill No." : "Bill of Entry No."}
              </label>
              <input
                value={editSbNo}
                onChange={(e) => setEditSbNo(e.target.value)}
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">BL / AWB Number</label>
              <input
                value={editBlNo}
                onChange={(e) => setEditBlNo(e.target.value)}
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            {editShipment.direction === "import" && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">BCD (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={editBcd}
                    onChange={(e) => setEditBcd(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">IGST (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={editIgst}
                    onChange={(e) => setEditIgst(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditShipment(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
              >
                Save Customs
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
