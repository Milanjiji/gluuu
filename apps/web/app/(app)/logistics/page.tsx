"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FileText, Plus, Printer, Truck } from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface Trip {
  id: string;
  lr_number: string;
  vehicle_number: string;
  driver_name: string | null;
  driver_phone: string | null;
  consignor_name: string;
  consignee_name: string;
  origin_city: string;
  destination_city: string;
  cargo_desc: string;
  weight_kg: number;
  eway_bill_no: string | null;
  freight_amount: number;
  advance_paid: number;
  gst_rate: number;
  dispatch_date: string;
  invoice_id: string | null;
  invoice_number: string | null;
  status: "booked" | "in_transit" | "delivered" | "settled";
}

const NEXT_STATUS: Record<Trip["status"], Trip["status"] | null> = {
  booked: "in_transit",
  in_transit: "delivered",
  delivered: "settled",
  settled: null,
};

export default function LogisticsHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | Trip["status"]>("all");

  // Form
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [driverName, setDriverName] = useState("");
  const [consignorName, setConsignorName] = useState("");
  const [consigneeName, setConsigneeName] = useState("");
  const [originCity, setOriginCity] = useState("");
  const [destinationCity, setDestinationCity] = useState("");
  const [cargoDesc, setCargoDesc] = useState("");
  const [weightKg, setWeightKg] = useState("1500");
  const [ewayBillNo, setEwayBillNo] = useState("");
  const [freightAmount, setFreightAmount] = useState("12500");
  const [advancePaid, setAdvancePaid] = useState("2000");
  const [gstRate, setGstRate] = useState("5");

  const [printTrip, setPrintTrip] = useState<Trip | null>(null);
  const [invoiceTrip, setInvoiceTrip] = useState<Trip | null>(null);
  const [billTo, setBillTo] = useState<"consignor" | "consignee">("consignor");
  const [freightPaid, setFreightPaid] = useState(false);

  async function refreshAll() {
    setError(null);
    const res = await fetch("/api/accounting/logistics/trips");
    const json = await res.json();
    if (json.success) setTrips(json.trips || []);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/accounting/logistics/trips");
        const json = await res.json();
        if (active && json.success) setTrips(json.trips || []);
      } catch {
        if (active) setError("Failed to load logistics trips");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const kpis = useMemo(() => {
    const booked = trips.filter((t) => t.status === "booked").length;
    const inTransit = trips.filter((t) => t.status === "in_transit").length;
    const delivered = trips.filter((t) => t.status === "delivered" || t.status === "settled").length;
    const totalFreight = trips.reduce((s, t) => s + t.freight_amount, 0);
    return { total: trips.length, booked, inTransit, delivered, totalFreight };
  }, [trips]);

  const filteredTrips = useMemo(() => {
    if (filter === "all") return trips;
    return trips.filter((t) => t.status === filter);
  }, [trips, filter]);

  async function handleCreateTrip(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/accounting/logistics/trips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vehicleNumber: vehicleNumber.trim().toUpperCase(),
        driverName: driverName.trim() || null,
        consignorName: consignorName.trim(),
        consigneeName: consigneeName.trim(),
        originCity: originCity.trim(),
        destinationCity: destinationCity.trim(),
        cargoDesc: cargoDesc.trim(),
        weightKg: Number(weightKg) || 0,
        ewayBillNo: ewayBillNo.trim() || null,
        freightAmount: Number(freightAmount) || 0,
        advancePaid: Number(advancePaid) || 0,
        gstRate: Number(gstRate) || 5,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not create LR");
      return;
    }
    setVehicleNumber("");
    setConsignorName("");
    setConsigneeName("");
    setCargoDesc("");
    setEwayBillNo("");
    await refreshAll();
  }

  async function handleAdvanceStatus(t: Trip) {
    const next = NEXT_STATUS[t.status];
    if (!next) return;
    const res = await fetch("/api/accounting/logistics/trips", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_status", id: t.id, status: next }),
    });
    if (res.ok) await refreshAll();
  }

  async function handleCreateInvoice(id: string) {
    setError(null);
    const res = await fetch("/api/accounting/logistics/trips", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_invoice",
        id,
        billTo: "consignor",
        markPaid: false,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not create freight invoice");
      return;
    }
    await refreshAll();
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-main)]">
              Logistics &amp; Transport (LR / Bilty)
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Lorry receipts, fleet trips, E-Way bill tracking &amp; GTA freight billing
              {storeType !== "logistics" ? " (Switch Store Type to Logistics for sidebar shortcut)" : ""}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: "Total LRs", val: String(kpis.total) },
          { label: "Booked", val: String(kpis.booked), tone: "text-[#DFAC37]" },
          { label: "In Transit", val: String(kpis.inTransit), tone: "text-[#6B5B7B]" },
          { label: "Delivered", val: String(kpis.delivered), tone: "text-emerald-600 dark:text-emerald-400" },
          { label: "Total Freight", val: formatINR(kpis.totalFreight), tone: "text-[#F2C14E]" },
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleCreateTrip}
          className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit text-xs"
        >
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#F2C14E]" />
            Create LR / Waybill
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
              placeholder="Truck No (KL-07-AB-1234) *"
              className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <input
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              placeholder="Driver Name"
              className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              value={consignorName}
              onChange={(e) => setConsignorName(e.target.value)}
              placeholder="Consignor (Sender) *"
              className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <input
              required
              value={consigneeName}
              onChange={(e) => setConsigneeName(e.target.value)}
              placeholder="Consignee (Receiver) *"
              className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              value={originCity}
              onChange={(e) => setOriginCity(e.target.value)}
              placeholder="Origin City *"
              className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <input
              required
              value={destinationCity}
              onChange={(e) => setDestinationCity(e.target.value)}
              placeholder="Destination City *"
              className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
          </div>
          <input
            required
            value={cargoDesc}
            onChange={(e) => setCargoDesc(e.target.value)}
            placeholder="Cargo Description *"
            className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="0"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              placeholder="Weight (kg)"
              className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <input
              value={ewayBillNo}
              onChange={(e) => setEwayBillNo(e.target.value)}
              placeholder="E-Way Bill No."
              className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              min="0"
              value={freightAmount}
              onChange={(e) => setFreightAmount(e.target.value)}
              placeholder="Freight ₹"
              className="px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <input
              type="number"
              min="0"
              value={advancePaid}
              onChange={(e) => setAdvancePaid(e.target.value)}
              placeholder="Advance ₹"
              className="px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <input
              type="number"
              min="0"
              max="28"
              value={gstRate}
              onChange={(e) => setGstRate(e.target.value)}
              placeholder="GST %"
              className="px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
          >
            Issue LR / Bilty
          </button>
        </form>

        <div className="lg:col-span-2 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Lorry Receipts &amp; Trips ({filteredTrips.length})</h2>
            <div className="flex gap-1">
              {(["all", "booked", "in_transit", "delivered", "settled"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-2 py-1 text-[11px] rounded-[2px] capitalize border cursor-pointer ${
                    filter === f
                      ? "bg-[#6B5B7B] text-white border-[#6B5B7B]"
                      : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                  }`}
                >
                  {f.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">Loading trips...</p>
          ) : filteredTrips.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">No trips yet.</p>
          ) : (
            <div className="space-y-2.5">
              {filteredTrips.map((t) => {
                const next = NEXT_STATUS[t.status];
                return (
                  <div
                    key={t.id}
                    className="border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] p-3 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[#6B5B7B]">{t.lr_number}</span>
                        <strong className="text-sm">
                          {t.origin_city} → {t.destination_city}
                        </strong>
                        <span className="font-mono text-[var(--text-muted)]">({t.vehicle_number})</span>
                      </div>
                      <span className="uppercase text-[10px] px-2 py-0.5 rounded-[2px] bg-[#F2C14E]/20 text-[#9c6f00] dark:text-[#F2C14E] font-medium">
                        {t.status.replace("_", " ")}
                      </span>
                    </div>
                    <div className="text-[var(--text-muted)] flex flex-wrap gap-4">
                      <span>
                        {t.consignor_name} → {t.consignee_name}
                      </span>
                      <span>
                        {t.cargo_desc} ({t.weight_kg} kg)
                      </span>
                      <span>
                        Freight: <strong className="text-[var(--text-main)]">{formatINR(t.freight_amount)}</strong>
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border-subtle)]">
                      {next && (
                        <button
                          type="button"
                          onClick={() => void handleAdvanceStatus(t)}
                          className="px-2.5 py-1 rounded-[2px] bg-[#6B5B7B] text-white cursor-pointer capitalize"
                        >
                          Mark {next.replace("_", " ")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPrintTrip(t)}
                        className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3 h-3" />
                        Print LR
                      </button>
                      {!t.invoice_id && (
                        <button
                          type="button"
                          onClick={() => {
                            setInvoiceTrip(t);
                            setBillTo("consignor");
                            setFreightPaid(false);
                          }}
                          className="px-2.5 py-1 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
                        >
                          Post Freight Invoice
                        </button>
                      )}
                      {t.invoice_id && (
                        <Link
                          href={`/accounting/invoices/${t.invoice_id}`}
                          className="px-2.5 py-1 rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B] flex items-center gap-1"
                        >
                          <FileText className="w-3 h-3" />
                          {t.invoice_number || "Invoice"}
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {printTrip && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white text-[#28282E] rounded-[2px] p-6 space-y-3 text-xs">
            <div className="flex justify-between items-start border-b border-zinc-200 pb-3">
              <div>
                <div className="font-mono text-[#6B5B7B] font-semibold">
                  LORRY RECEIPT (LR / BILTY) • {printTrip.lr_number}
                </div>
                <h3 className="text-base font-bold mt-0.5">
                  {printTrip.origin_city} → {printTrip.destination_city}
                </h3>
                <p className="text-zinc-600">
                  Vehicle: {printTrip.vehicle_number} • Date: {printTrip.dispatch_date}
                  {printTrip.eway_bill_no ? ` • EWB: ${printTrip.eway_bill_no}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] font-medium flex items-center gap-1 cursor-pointer print:hidden"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <strong>Consignor:</strong> {printTrip.consignor_name}
              </div>
              <div>
                <strong>Consignee:</strong> {printTrip.consignee_name}
              </div>
            </div>
            <div className="border border-zinc-200 rounded-[2px] p-3 bg-zinc-50">
              <strong>Cargo:</strong> {printTrip.cargo_desc} ({printTrip.weight_kg} kg)
            </div>
            <div className="flex justify-between font-semibold pt-2 border-t border-zinc-200">
              <span>Advance Paid: {formatINR(printTrip.advance_paid)}</span>
              <span>
                Freight Total: {formatINR(printTrip.freight_amount)} (+{printTrip.gst_rate}% GST)
              </span>
            </div>
            <div className="flex justify-end print:hidden">
              <button
                type="button"
                onClick={() => setPrintTrip(null)}
                className="px-3 py-1.5 rounded-[2px] border border-zinc-300 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {invoiceTrip && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              const res = await fetch("/api/accounting/logistics/trips", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "create_invoice",
                  id: invoiceTrip.id,
                  billTo,
                  markPaid: freightPaid,
                }),
              });
              const json = await res.json();
              if (!res.ok || !json.success) {
                setError(json.error || "Could not create freight invoice");
                return;
              }
              setInvoiceTrip(null);
              await refreshAll();
            }}
            className="w-full max-w-sm border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold">
              Post Freight Invoice — {invoiceTrip.lr_number}
            </h3>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Bill Freight To</label>
              <select
                value={billTo}
                onChange={(e) => setBillTo(e.target.value as "consignor" | "consignee")}
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              >
                <option value="consignor">Consignor: {invoiceTrip.consignor_name}</option>
                <option value="consignee">Consignee (To-Pay): {invoiceTrip.consignee_name}</option>
              </select>
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={freightPaid}
                onChange={(e) => setFreightPaid(e.target.checked)}
              />
              Mark Freight Paid &amp; Settle LR
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInvoiceTrip(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
              >
                Create Invoice
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
