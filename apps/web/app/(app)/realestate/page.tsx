"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Building2, FileText, KeyRound, Pencil, Plus, Receipt } from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface RentalUnit {
  id: string;
  unit_code: string;
  property_name: string;
  unit_type: string;
  monthly_rent: number;
  maintenance_charge: number;
  security_deposit: number;
  gst_rate: number;
  status: "vacant" | "occupied";
}

interface RentalLease {
  id: string;
  lease_number: string;
  unit_id: string;
  unit_code: string;
  property_name: string;
  unit_type: string;
  tenant_name: string;
  tenant_phone: string | null;
  tenant_gstin: string | null;
  start_date: string;
  end_date: string | null;
  monthly_rent: number;
  maintenance_charge: number;
  deposit_held: number;
  gst_rate: number;
  last_billed_month: string | null;
  last_invoice_id: string | null;
  last_invoice_number: string | null;
  status: "active" | "ended";
}

export default function RealEstateHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"leases" | "units">("leases");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [units, setUnits] = useState<RentalUnit[]>([]);
  const [leases, setLeases] = useState<RentalLease[]>([]);

  // Unit form
  const [unitCode, setUnitCode] = useState("");
  const [propertyName, setPropertyName] = useState("");
  const [unitType, setUnitType] = useState<"Commercial" | "Residential" | "Warehouse" | "Co-Working">(
    "Commercial"
  );
  const [unitRent, setUnitRent] = useState("25000");
  const [unitMaint, setUnitMaint] = useState("2500");
  const [unitDeposit, setUnitDeposit] = useState("100000");
  const [unitGst, setUnitGst] = useState("18");

  // Lease form
  const [leaseUnitId, setLeaseUnitId] = useState("");
  const [tenantName, setTenantName] = useState("");
  const [tenantPhone, setTenantPhone] = useState("");
  const [tenantGstin, setTenantGstin] = useState("");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [depositHeld, setDepositHeld] = useState("100000");

  // Bill month modal
  const [billLease, setBillLease] = useState<RentalLease | null>(null);
  const [billingMonth, setBillingMonth] = useState(() =>
    new Date().toLocaleDateString("en-IN", { month: "short", year: "numeric" })
  );
  const [markPaid, setMarkPaid] = useState(true);

  // Edit unit modal
  const [editUnit, setEditUnit] = useState<RentalUnit | null>(null);
  const [editRent, setEditRent] = useState("0");
  const [editMaint, setEditMaint] = useState("0");
  const [editGst, setEditGst] = useState("18");

  async function refreshAll() {
    setError(null);
    const [uRes, lRes] = await Promise.all([
      fetch("/api/accounting/realestate/units"),
      fetch("/api/accounting/realestate/leases"),
    ]);
    const uJson = await uRes.json();
    const lJson = await lRes.json();
    if (uJson.success) {
      const uList = (uJson.units || []) as RentalUnit[];
      setUnits(uList);
      const vacant = uList.find((u) => u.status === "vacant");
      if (vacant) setLeaseUnitId((prev) => prev || vacant.id);
    }
    if (lJson.success) setLeases(lJson.leases || []);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [uRes, lRes] = await Promise.all([
          fetch("/api/accounting/realestate/units"),
          fetch("/api/accounting/realestate/leases"),
        ]);
        const uJson = await uRes.json();
        const lJson = await lRes.json();
        if (!active) return;
        if (uJson.success) {
          const uList = (uJson.units || []) as RentalUnit[];
          setUnits(uList);
          const vacant = uList.find((u) => u.status === "vacant");
          if (vacant) setLeaseUnitId((prev) => prev || vacant.id);
        }
        if (lJson.success) setLeases(lJson.leases || []);
      } catch {
        if (active) setError("Failed to load real estate data");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const kpis = useMemo(() => {
    const occupied = units.filter((u) => u.status === "occupied").length;
    const vacant = units.filter((u) => u.status === "vacant").length;
    const activeLeases = leases.filter((l) => l.status === "active");
    const rentRoll = activeLeases.reduce(
      (s, l) => s + l.monthly_rent + l.maintenance_charge,
      0
    );
    const deposits = activeLeases.reduce((s, l) => s + l.deposit_held, 0);
    return { total: units.length, occupied, vacant, rentRoll, deposits };
  }, [units, leases]);

  async function handleCreateUnit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/accounting/realestate/units", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        unitCode: unitCode.trim().toUpperCase(),
        propertyName: propertyName.trim(),
        unitType,
        monthlyRent: Number(unitRent) || 0,
        maintenanceCharge: Number(unitMaint) || 0,
        securityDeposit: Number(unitDeposit) || 0,
        gstRate: Number(unitGst) || 0,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not add unit");
      return;
    }
    setUnitCode("");
    setPropertyName("");
    await refreshAll();
  }

  async function handleCreateLease(e: React.FormEvent) {
    e.preventDefault();
    if (!leaseUnitId) {
      setError("Add or select a vacant unit first");
      return;
    }
    setError(null);
    const res = await fetch("/api/accounting/realestate/leases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        unitId: leaseUnitId,
        tenantName: tenantName.trim(),
        tenantPhone: tenantPhone.trim() || null,
        tenantGstin: tenantGstin.trim().toUpperCase() || null,
        startDate,
        depositHeld: Number(depositHeld) || 0,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not create lease");
      return;
    }
    setTenantName("");
    setTenantPhone("");
    setTenantGstin("");
    setLeaseUnitId("");
    await refreshAll();
  }

  async function handleBillMonth(e: React.FormEvent) {
    e.preventDefault();
    if (!billLease) return;
    setError(null);
    const res = await fetch("/api/accounting/realestate/leases", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "bill_month",
        id: billLease.id,
        billingMonth: billingMonth.trim(),
        markPaid,
        paymentMode: "Bank Transfer",
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not generate rent invoice");
      return;
    }
    setBillLease(null);
    await refreshAll();
  }

  async function handleEndLease(id: string) {
    const res = await fetch("/api/accounting/realestate/leases", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "end_lease", id }),
    });
    if (res.ok) await refreshAll();
  }

  const vacantUnits = useMemo(() => units.filter((u) => u.status === "vacant"), [units]);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-main)]">
              Real Estate &amp; Property Rentals
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Units, tenant leases, security deposits &amp; monthly rent GST invoicing
              {storeType !== "realestate" ? " (Switch Store Type to Real Estate for sidebar shortcut)" : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1 rounded-[2px]">
          <button
            type="button"
            onClick={() => setTab("leases")}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[2px] cursor-pointer ${
              tab === "leases"
                ? "bg-[#6B5B7B] text-white"
                : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Leases &amp; Rent Billing
          </button>
          <button
            type="button"
            onClick={() => setTab("units")}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[2px] cursor-pointer ${
              tab === "units"
                ? "bg-[#6B5B7B] text-white"
                : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            Properties &amp; Units
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: "Total Units", val: String(kpis.total) },
          { label: "Occupied", val: String(kpis.occupied), tone: "text-[#6B5B7B]" },
          { label: "Vacant", val: String(kpis.vacant), tone: "text-emerald-600 dark:text-emerald-400" },
          { label: "Monthly Rent Roll", val: formatINR(kpis.rentRoll), tone: "text-[#F2C14E]" },
          { label: "Deposits Held", val: formatINR(kpis.deposits) },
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

      {tab === "leases" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateLease}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit text-xs"
          >
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#F2C14E]" />
              New Tenant Lease
            </h2>
            {vacantUnits.length === 0 ? (
              <div className="text-[var(--text-muted)] space-y-2">
                <p>No vacant units available.</p>
                <button
                  type="button"
                  onClick={() => setTab("units")}
                  className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
                >
                  Add Property Unit
                </button>
              </div>
            ) : (
              <>
                <select
                  value={leaseUnitId}
                  onChange={(e) => {
                    setLeaseUnitId(e.target.value);
                    const u = vacantUnits.find((x) => x.id === e.target.value);
                    if (u) setDepositHeld(String(u.security_deposit));
                  }}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                >
                  {vacantUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.unit_code} — {u.property_name} ({formatINR(u.monthly_rent)}/mo)
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={tenantName}
                  onChange={(e) => setTenantName(e.target.value)}
                  placeholder="Tenant / Company Name *"
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={tenantPhone}
                    onChange={(e) => setTenantPhone(e.target.value)}
                    placeholder="Phone"
                    className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                  <input
                    value={tenantGstin}
                    onChange={(e) => setTenantGstin(e.target.value.toUpperCase())}
                    placeholder="Tenant GSTIN"
                    className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Start Date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Deposit (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={depositHeld}
                      onChange={(e) => setDepositHeld(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
                >
                  Activate Lease
                </button>
              </>
            )}
          </form>

          <div className="lg:col-span-2 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
            <h2 className="text-sm font-semibold">Tenant Leases ({leases.length})</h2>
            {loading ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">Loading leases...</p>
            ) : leases.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">No leases yet.</p>
            ) : (
              <div className="space-y-2.5">
                {leases.map((l) => (
                  <div
                    key={l.id}
                    className="border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] p-3 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[#6B5B7B]">{l.lease_number}</span>
                        <strong className="text-sm">{l.tenant_name}</strong>
                        <span className="text-[var(--text-muted)]">
                          • {l.property_name} / {l.unit_code}
                        </span>
                      </div>
                      <span className="uppercase text-[10px] px-2 py-0.5 rounded-[2px] bg-[#F2C14E]/20 text-[#9c6f00] dark:text-[#F2C14E] font-medium">
                        {l.status}
                      </span>
                    </div>
                    <div className="text-[var(--text-muted)] flex flex-wrap gap-4">
                      <span>
                        Rent: <strong className="text-[var(--text-main)]">{formatINR(l.monthly_rent)}</strong>
                        {l.maintenance_charge > 0 ? ` + ${formatINR(l.maintenance_charge)} maint.` : ""}
                        {` (+${l.gst_rate}% GST)`}
                      </span>
                      <span>Deposit: {formatINR(l.deposit_held)}</span>
                      {l.last_billed_month && <span>Last Billed: {l.last_billed_month}</span>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border-subtle)]">
                      {l.status === "active" && (
                        <>
                          <button
                            type="button"
                            onClick={() => setBillLease(l)}
                            className="px-2.5 py-1 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium flex items-center gap-1 cursor-pointer"
                          >
                            <Receipt className="w-3 h-3" />
                            Bill Monthly Rent
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleEndLease(l.id)}
                            className="px-2.5 py-1 rounded-[2px] border border-rose-500/30 text-rose-500 cursor-pointer"
                          >
                            End Lease
                          </button>
                        </>
                      )}
                      {l.last_invoice_id && (
                        <Link
                          href={`/accounting/invoices/${l.last_invoice_id}`}
                          className="px-2.5 py-1 rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B] flex items-center gap-1"
                        >
                          <FileText className="w-3 h-3" />
                          {l.last_invoice_number || "Latest Invoice"}
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "units" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateUnit}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit text-xs"
          >
            <h2 className="text-sm font-semibold">Add Rental Unit</h2>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={unitCode}
                onChange={(e) => setUnitCode(e.target.value.toUpperCase())}
                placeholder="Unit Code (SHOP-101) *"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <select
                value={unitType}
                onChange={(e) => {
                  const val = e.target.value as typeof unitType;
                  setUnitType(val);
                  setUnitGst(val === "Residential" ? "0" : "18");
                }}
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              >
                <option value="Commercial">Commercial</option>
                <option value="Residential">Residential</option>
                <option value="Warehouse">Warehouse</option>
                <option value="Co-Working">Co-Working</option>
              </select>
            </div>
            <input
              required
              value={propertyName}
              onChange={(e) => setPropertyName(e.target.value)}
              placeholder="Property / Building Name *"
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                value={unitRent}
                onChange={(e) => setUnitRent(e.target.value)}
                placeholder="Rent ₹"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <input
                type="number"
                min="0"
                value={unitMaint}
                onChange={(e) => setUnitMaint(e.target.value)}
                placeholder="Maint ₹"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                value={unitDeposit}
                onChange={(e) => setUnitDeposit(e.target.value)}
                placeholder="Deposit ₹"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <input
                type="number"
                min="0"
                max="28"
                value={unitGst}
                onChange={(e) => setUnitGst(e.target.value)}
                placeholder="GST %"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
            >
              Add Unit
            </button>
          </form>

          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 h-fit">
            {units.map((u) => (
              <div
                key={u.id}
                className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-3.5 space-y-1.5 text-xs"
              >
                <div className="flex justify-between items-center">
                  <strong className="text-sm">
                    {u.unit_code} — {u.property_name}
                  </strong>
                  <span
                    className={`uppercase text-[10px] px-2 py-0.5 rounded-[2px] ${
                      u.status === "vacant"
                        ? "bg-emerald-500/15 text-emerald-600"
                        : "bg-[#6B5B7B]/15 text-[#6B5B7B]"
                    }`}
                  >
                    {u.status}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[var(--text-muted)]">
                  <span>
                    {u.unit_type} • Rent: <strong>{formatINR(u.monthly_rent)}</strong>/mo (+{u.gst_rate}% GST)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditUnit(u);
                      setEditRent(String(u.monthly_rent));
                      setEditMaint(String(u.maintenance_charge));
                      setEditGst(String(u.gst_rate));
                    }}
                    className="hover:text-[#6B5B7B] p-1 cursor-pointer"
                    title="Edit unit rent"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {billLease && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleBillMonth}
            className="w-full max-w-sm border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold">
              Bill Monthly Rent — {billLease.unit_code} ({billLease.tenant_name})
            </h3>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Billing Month</label>
              <input
                required
                value={billingMonth}
                onChange={(e) => setBillingMonth(e.target.value)}
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={markPaid}
                onChange={(e) => setMarkPaid(e.target.checked)}
              />
              Mark Rent Paid Now (Bank Transfer)
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBillLease(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
              >
                Generate Rent Invoice
              </button>
            </div>
          </form>
        </div>
      )}

      {editUnit && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              const res = await fetch("/api/accounting/realestate/units", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  id: editUnit.id,
                  monthlyRent: Number(editRent) || 0,
                  maintenanceCharge: Number(editMaint) || 0,
                  gstRate: Number(editGst) || 0,
                }),
              });
              if (!res.ok) {
                setError("Could not update unit");
                return;
              }
              setEditUnit(null);
              await refreshAll();
            }}
            className="w-full max-w-sm border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold">Edit Unit — {editUnit.unit_code}</h3>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Rent (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={editRent}
                  onChange={(e) => setEditRent(e.target.value)}
                  className="w-full px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Maint (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={editMaint}
                  onChange={(e) => setEditMaint(e.target.value)}
                  className="w-full px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-muted)] mb-1">GST %</label>
                <input
                  type="number"
                  min="0"
                  max="28"
                  value={editGst}
                  onChange={(e) => setEditGst(e.target.value)}
                  className="w-full px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditUnit(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
              >
                Save Unit
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
