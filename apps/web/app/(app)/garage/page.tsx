"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Car,
  ClipboardList,
  FileText,
  Pencil,
  Plus,
  Printer,
  Trash2,
  Wrench,
} from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface Vehicle {
  id: string;
  reg_number: string;
  make_model: string;
  fuel_type: string;
  owner_name: string;
  owner_phone: string | null;
  chassis_no: string | null;
}

interface SimpleItem {
  id: string;
  name: string;
  sale_price: number;
  gst_rate: number;
  is_variant_parent?: boolean;
}

interface JobLine {
  id: string;
  line_type: "part" | "labour";
  item_id: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  gst_rate: number;
  line_total: number;
}

interface JobCard {
  id: string;
  job_number: string;
  vehicle_id: string;
  reg_number: string;
  make_model: string;
  fuel_type: string;
  owner_name: string;
  owner_phone: string | null;
  odometer_km: number;
  fuel_level: string;
  mechanic_name: string | null;
  complaints: string | null;
  next_service_km: number | null;
  parts_subtotal: number;
  labour_subtotal: number;
  gst_total: number;
  grand_total: number;
  is_paid: boolean;
  payment_mode: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  status: "received" | "inspecting" | "in_repair" | "ready" | "delivered" | "cancelled";
  items: JobLine[];
}

const NEXT_STATUS: Record<JobCard["status"], JobCard["status"] | null> = {
  received: "inspecting",
  inspecting: "in_repair",
  in_repair: "ready",
  ready: "delivered",
  delivered: null,
  cancelled: null,
};

export default function GarageHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"jobs" | "vehicles">("jobs");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [jobs, setJobs] = useState<JobCard[]>([]);
  const [stockItems, setStockItems] = useState<SimpleItem[]>([]);
  const [vehSearch, setVehSearch] = useState("");
  const [jobFilter, setJobFilter] = useState<"all" | "open" | "ready" | "delivered">("all");
  const [jobSearch, setJobSearch] = useState("");

  // Edit vehicle modal
  const [editVehicle, setEditVehicle] = useState<Vehicle | null>(null);
  const [editVModel, setEditVModel] = useState("");
  const [editVOwner, setEditVOwner] = useState("");
  const [editVPhone, setEditVPhone] = useState("");

  // Vehicle form
  const [regNumber, setRegNumber] = useState("");
  const [makeModel, setMakeModel] = useState("");
  const [fuelType, setFuelType] = useState("Petrol");
  const [ownerName, setOwnerName] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [chassisNo, setChassisNo] = useState("");

  // Job card form
  const [jobVehicleId, setJobVehicleId] = useState("");
  const [odometerKm, setOdometerKm] = useState("42000");
  const [fuelLevel, setFuelLevel] = useState("1/2");
  const [mechanicName, setMechanicName] = useState("");
  const [nextServiceKm, setNextServiceKm] = useState("52000");
  const [complaints, setComplaints] = useState("");

  // Add Part / Labour modal
  const [lineJob, setLineJob] = useState<JobCard | null>(null);
  const [lineType, setLineType] = useState<"part" | "labour">("part");
  const [lineItemId, setLineItemId] = useState("");
  const [lineDesc, setLineDesc] = useState("");
  const [lineQty, setLineQty] = useState("1");
  const [linePrice, setLinePrice] = useState("500");
  const [lineGst, setLineGst] = useState("18");

  // Deliver modal
  const [deliverJob, setDeliverJob] = useState<JobCard | null>(null);
  const [deliverPaid, setDeliverPaid] = useState(true);
  const [deliverMode, setDeliverMode] = useState("UPI");

  // Print Job Card modal
  const [printJob, setPrintJob] = useState<JobCard | null>(null);

  async function refreshAll() {
    setError(null);
    const [vRes, jRes, iRes] = await Promise.all([
      fetch("/api/accounting/garage/vehicles"),
      fetch("/api/accounting/garage/jobs"),
      fetch("/api/accounting/items?limit=400"),
    ]);
    const vJson = await vRes.json();
    const jJson = await jRes.json();
    const iJson = await iRes.json();
    if (vJson.success) {
      const list = (vJson.vehicles || []) as Vehicle[];
      setVehicles(list);
      if (list.length) setJobVehicleId((prev) => prev || list[0].id);
    }
    if (jJson.success) setJobs(jJson.jobs || []);
    if (iJson.success) {
      setStockItems(((iJson.items || []) as SimpleItem[]).filter((x) => !x.is_variant_parent));
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [vRes, jRes, iRes] = await Promise.all([
          fetch("/api/accounting/garage/vehicles"),
          fetch("/api/accounting/garage/jobs"),
          fetch("/api/accounting/items?limit=400"),
        ]);
        const vJson = await vRes.json();
        const jJson = await jRes.json();
        const iJson = await iRes.json();
        if (!active) return;
        if (vJson.success) {
          const list = (vJson.vehicles || []) as Vehicle[];
          setVehicles(list);
          if (list.length) setJobVehicleId((prev) => prev || list[0].id);
        }
        if (jJson.success) setJobs(jJson.jobs || []);
        if (iJson.success) {
          setStockItems(((iJson.items || []) as SimpleItem[]).filter((x) => !x.is_variant_parent));
        }
      } catch {
        if (active) setError("Failed to load garage data");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const kpis = useMemo(() => {
    const open = jobs.filter(
      (j) => j.status === "received" || j.status === "inspecting" || j.status === "in_repair"
    ).length;
    const ready = jobs.filter((j) => j.status === "ready").length;
    const delivered = jobs.filter((j) => j.status === "delivered");
    const revenue = delivered.reduce((s, j) => s + j.grand_total, 0);
    return { vehicles: vehicles.length, open, ready, delivered: delivered.length, revenue };
  }, [vehicles, jobs]);

  const filteredVehicles = useMemo(() => {
    const q = vehSearch.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter(
      (v) =>
        v.reg_number.toLowerCase().includes(q) ||
        v.make_model.toLowerCase().includes(q) ||
        v.owner_name.toLowerCase().includes(q)
    );
  }, [vehicles, vehSearch]);

  const filteredJobs = useMemo(() => {
    const q = jobSearch.trim().toLowerCase();
    return jobs.filter((j) => {
      if (jobFilter === "open" && !["received", "inspecting", "in_repair"].includes(j.status)) return false;
      if (jobFilter === "ready" && j.status !== "ready") return false;
      if (jobFilter === "delivered" && j.status !== "delivered") return false;
      if (q) {
        return (
          j.reg_number.toLowerCase().includes(q) ||
          j.job_number.toLowerCase().includes(q) ||
          j.owner_name.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [jobs, jobFilter, jobSearch]);

  async function handleCreateVehicle(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/accounting/garage/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        regNumber: regNumber.trim().toUpperCase(),
        makeModel: makeModel.trim(),
        fuelType,
        ownerName: ownerName.trim(),
        ownerPhone: ownerPhone.trim() || null,
        chassisNo: chassisNo.trim() || null,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not register vehicle");
      return;
    }
    setRegNumber("");
    setMakeModel("");
    setOwnerName("");
    setOwnerPhone("");
    setChassisNo("");
    await refreshAll();
  }

  async function handleCreateJob(e: React.FormEvent) {
    e.preventDefault();
    if (!jobVehicleId) {
      setError("Register or select a vehicle first");
      return;
    }
    setError(null);
    const res = await fetch("/api/accounting/garage/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vehicleId: jobVehicleId,
        odometerKm: Number(odometerKm) || 0,
        fuelLevel,
        mechanicName: mechanicName.trim() || null,
        nextServiceKm: nextServiceKm ? Number(nextServiceKm) : null,
        complaints: complaints.trim() || null,
        items: [],
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not open job card");
      return;
    }
    setComplaints("");
    await refreshAll();
  }

  async function handleAddLine(e: React.FormEvent) {
    e.preventDefault();
    if (!lineJob || !lineDesc.trim()) return;
    setError(null);
    const res = await fetch("/api/accounting/garage/jobs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_item",
        id: lineJob.id,
        item: {
          lineType,
          itemId: lineType === "part" && lineItemId ? lineItemId : null,
          description: lineDesc.trim(),
          quantity: Number(lineQty) || 1,
          unitPrice: Number(linePrice) || 0,
          gstRate: Number(lineGst) || 0,
        },
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not add line item");
      return;
    }
    setLineJob(null);
    setLineDesc("");
    setLineItemId("");
    await refreshAll();
  }

  async function handleRemoveLine(jobId: string, lineId: string) {
    const res = await fetch("/api/accounting/garage/jobs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "remove_item", id: jobId, lineId }),
    });
    if (res.ok) await refreshAll();
  }

  async function handleAdvanceStatus(job: JobCard) {
    const next = NEXT_STATUS[job.status];
    if (!next) return;
    if (next === "delivered") {
      setDeliverJob(job);
      setDeliverPaid(true);
      setDeliverMode("UPI");
      return;
    }
    const res = await fetch("/api/accounting/garage/jobs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_status", id: job.id, status: next }),
    });
    if (res.ok) await refreshAll();
  }

  async function handleConfirmDeliver(e: React.FormEvent) {
    e.preventDefault();
    if (!deliverJob) return;
    const res = await fetch("/api/accounting/garage/jobs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_status",
        id: deliverJob.id,
        status: "delivered",
        isPaid: deliverPaid,
        paymentMode: deliverMode,
        generateInvoice: true,
      }),
    });
    if (res.ok) {
      setDeliverJob(null);
      await refreshAll();
    }
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center">
            <Car className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-main)]">
              Auto Garage &amp; Workshop Hub
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Vehicle registry, odometer &amp; fuel intake, job cards, spares + labour &amp; GST billing
              {storeType !== "garage" ? " (Switch Store Type to Auto Garage for sidebar shortcut)" : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1 rounded-[2px]">
          <button
            type="button"
            onClick={() => setTab("jobs")}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[2px] cursor-pointer ${
              tab === "jobs"
                ? "bg-[#6B5B7B] text-white"
                : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            Job Cards
          </button>
          <button
            type="button"
            onClick={() => setTab("vehicles")}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[2px] cursor-pointer ${
              tab === "vehicles"
                ? "bg-[#6B5B7B] text-white"
                : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
            }`}
          >
            <Car className="w-3.5 h-3.5" />
            Vehicles
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: "Vehicles", val: String(kpis.vehicles) },
          { label: "Open Jobs", val: String(kpis.open), tone: "text-[#DFAC37]" },
          { label: "Ready for Delivery", val: String(kpis.ready), tone: "text-emerald-600 dark:text-emerald-400" },
          { label: "Delivered", val: String(kpis.delivered), tone: "text-[#6B5B7B]" },
          { label: "Workshop Revenue", val: formatINR(kpis.revenue), tone: "text-[#F2C14E]" },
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

      {/* TAB 1: JOB CARDS */}
      {tab === "jobs" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateJob}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit text-xs"
          >
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#F2C14E]" />
              Open Vehicle Job Card
            </h2>
            {vehicles.length === 0 ? (
              <div className="text-[var(--text-muted)] space-y-2">
                <p>No vehicles registered yet.</p>
                <button
                  type="button"
                  onClick={() => setTab("vehicles")}
                  className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
                >
                  Register First Vehicle
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Vehicle *</label>
                  <select
                    value={jobVehicleId}
                    onChange={(e) => setJobVehicleId(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.reg_number} — {v.make_model} ({v.owner_name})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Odometer (km)</label>
                    <input
                      type="number"
                      min={0}
                      value={odometerKm}
                      onChange={(e) => setOdometerKm(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Fuel Level</label>
                    <select
                      value={fuelLevel}
                      onChange={(e) => setFuelLevel(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    >
                      {["Empty", "1/4", "1/2", "3/4", "Full"].map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Mechanic</label>
                    <input
                      value={mechanicName}
                      onChange={(e) => setMechanicName(e.target.value)}
                      placeholder="Raju / Bay 2"
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Next Service (km)</label>
                    <input
                      type="number"
                      min={0}
                      value={nextServiceKm}
                      onChange={(e) => setNextServiceKm(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Complaints / Work Requested</label>
                  <textarea
                    rows={2}
                    value={complaints}
                    onChange={(e) => setComplaints(e.target.value)}
                    placeholder="Engine oil change, brake pad noise, AC cooling..."
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium cursor-pointer"
                >
                  Create Job Card
                </button>
              </>
            )}
          </form>

          <div className="lg:col-span-2 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#6B5B7B]" />
                Workshop Job Cards ({filteredJobs.length})
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {(["all", "open", "ready", "delivered"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setJobFilter(f)}
                    className={`px-2 py-1 text-[11px] rounded-[2px] capitalize border cursor-pointer ${
                      jobFilter === f
                        ? "bg-[#6B5B7B] text-white border-[#6B5B7B]"
                        : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                    }`}
                  >
                    {f}
                  </button>
                ))}
                <input
                  value={jobSearch}
                  onChange={(e) => setJobSearch(e.target.value)}
                  placeholder="Reg no / Job #..."
                  className="px-2 py-1 text-[11px] border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] w-32"
                />
              </div>
            </div>
            {loading ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">Loading job cards...</p>
            ) : filteredJobs.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">No job cards match this filter.</p>
            ) : (
              <div className="space-y-3">
                {filteredJobs.map((job) => {
                  const next = NEXT_STATUS[job.status];
                  return (
                    <div
                      key={job.id}
                      className="border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] p-3 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-[#6B5B7B]">
                            {job.job_number}
                          </span>
                          <strong className="text-sm">{job.reg_number}</strong>
                          <span className="text-[var(--text-muted)]">
                            {job.make_model} • {job.owner_name}
                          </span>
                        </div>
                        <span className="uppercase text-[10px] px-2 py-0.5 rounded-[2px] bg-[#F2C14E]/20 text-[#9c6f00] dark:text-[#F2C14E] font-medium">
                          {job.status.replace("_", " ")}
                        </span>
                      </div>

                      <div className="text-[var(--text-muted)] flex flex-wrap gap-4">
                        <span>Odometer: {job.odometer_km.toLocaleString()} km</span>
                        <span>Fuel: {job.fuel_level}</span>
                        {job.mechanic_name && <span>Mechanic: {job.mechanic_name}</span>}
                        <span>
                          Parts: {formatINR(job.parts_subtotal)} • Labour:{" "}
                          {formatINR(job.labour_subtotal)} • Total:{" "}
                          <strong className="text-[var(--text-main)]">{formatINR(job.grand_total)}</strong>
                        </span>
                      </div>

                      {job.items.length > 0 && (
                        <div className="border-t border-[var(--border-subtle)] pt-1.5 space-y-1">
                          {job.items.map((it) => (
                            <div key={it.id} className="flex items-center justify-between">
                              <span>
                                <span className="uppercase text-[10px] px-1 py-0.5 mr-1.5 border border-[var(--border-subtle)] rounded-[2px]">
                                  {it.line_type}
                                </span>
                                {it.description} × {it.quantity}
                              </span>
                              <span className="flex items-center gap-2">
                                <span>{formatINR(it.line_total)}</span>
                                {job.status !== "delivered" && (
                                  <button
                                    type="button"
                                    onClick={() => void handleRemoveLine(job.id, it.id)}
                                    className="text-rose-500 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border-subtle)]">
                        {job.status !== "delivered" && job.status !== "cancelled" && (
                          <button
                            type="button"
                            onClick={() => {
                              setLineJob(job);
                              setLineType("part");
                              setLineItemId("");
                              setLineDesc("");
                              setLineQty("1");
                              setLinePrice("500");
                            }}
                            className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[#6B5B7B]/10 cursor-pointer"
                          >
                            + Add Part / Labour
                          </button>
                        )}
                        {next && (
                          <button
                            type="button"
                            onClick={() => void handleAdvanceStatus(job)}
                            className={`px-2.5 py-1 rounded-[2px] font-medium cursor-pointer capitalize ${
                              next === "delivered"
                                ? "bg-[#F2C14E] text-[#28282E]"
                                : "bg-[#6B5B7B] text-white"
                            }`}
                          >
                            {next === "delivered"
                              ? "Deliver & Invoice"
                              : `Mark ${next.replace("_", " ")}`}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPrintJob(job)}
                          className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          Print Job Card
                        </button>
                        {job.status !== "delivered" && job.status !== "cancelled" && (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await fetch("/api/accounting/garage/jobs", {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  action: "update_status",
                                  id: job.id,
                                  status: "cancelled",
                                }),
                              });
                              if (res.ok) await refreshAll();
                            }}
                            className="px-2.5 py-1 rounded-[2px] border border-rose-500/30 text-rose-500 cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                        {job.invoice_id && (
                          <Link
                            href={`/accounting/invoices/${job.invoice_id}`}
                            className="px-2.5 py-1 rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B] flex items-center gap-1"
                          >
                            <FileText className="w-3 h-3" />
                            {job.invoice_number || "Invoice"}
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
      )}

      {/* TAB 2: VEHICLES */}
      {tab === "vehicles" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateVehicle}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit text-xs"
          >
            <h2 className="text-sm font-semibold">Register Vehicle</h2>
            <input
              required
              value={regNumber}
              onChange={(e) => setRegNumber(e.target.value.toUpperCase())}
              placeholder="Reg No (e.g. KL-07-CD-4821) *"
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={makeModel}
                onChange={(e) => setMakeModel(e.target.value)}
                placeholder="Make & Model *"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <select
                value={fuelType}
                onChange={(e) => setFuelType(e.target.value)}
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              >
                {["Petrol", "Diesel", "CNG", "EV", "Hybrid"].map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Owner Name *"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <input
                value={ownerPhone}
                onChange={(e) => setOwnerPhone(e.target.value)}
                placeholder="Phone"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <input
              value={chassisNo}
              onChange={(e) => setChassisNo(e.target.value)}
              placeholder="VIN / Chassis No (optional)"
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
            >
              Save Vehicle
            </button>
          </form>

          <div className="lg:col-span-2 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Registered Vehicles ({filteredVehicles.length})</h2>
              <input
                value={vehSearch}
                onChange={(e) => setVehSearch(e.target.value)}
                placeholder="Search reg no, model, owner..."
                className="px-2.5 py-1.5 text-xs border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] w-56"
              />
            </div>
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {filteredVehicles.map((v) => (
                <div key={v.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <strong className="font-mono text-[#6B5B7B] mr-2">{v.reg_number}</strong>
                    <span className="font-medium">{v.make_model}</span>
                    <span className="text-[var(--text-muted)] ml-2">({v.fuel_type})</span>
                    <div className="text-[var(--text-muted)]">Owner: {v.owner_name}</div>
                  </div>
                  <div className="flex items-center gap-3 text-[var(--text-muted)]">
                    <span>{v.owner_phone || "—"}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditVehicle(v);
                        setEditVModel(v.make_model);
                        setEditVOwner(v.owner_name);
                        setEditVPhone(v.owner_phone || "");
                      }}
                      className="hover:text-[#6B5B7B] cursor-pointer"
                      title="Edit vehicle"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ADD PART / LABOUR MODAL */}
      {lineJob && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddLine}
            className="w-full max-w-sm border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold">Add Part / Labour — {lineJob.job_number}</h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLineType("part")}
                className={`py-1.5 rounded-[2px] border cursor-pointer ${
                  lineType === "part" ? "bg-[#6B5B7B] text-white border-[#6B5B7B]" : "border-[var(--border-subtle)]"
                }`}
              >
                Spare Part
              </button>
              <button
                type="button"
                onClick={() => setLineType("labour")}
                className={`py-1.5 rounded-[2px] border cursor-pointer ${
                  lineType === "labour" ? "bg-[#6B5B7B] text-white border-[#6B5B7B]" : "border-[var(--border-subtle)]"
                }`}
              >
                Labour / Service
              </button>
            </div>
            {lineType === "part" && stockItems.length > 0 && (
              <select
                value={lineItemId}
                onChange={(e) => {
                  setLineItemId(e.target.value);
                  const it = stockItems.find((x) => x.id === e.target.value);
                  if (it) {
                    setLineDesc(it.name);
                    setLinePrice(String(it.sale_price));
                    setLineGst(String(it.gst_rate));
                  }
                }}
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              >
                <option value="">Optional: Pick Spare Part from Stock</option>
                {stockItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} — {formatINR(it.sale_price)}
                  </option>
                ))}
              </select>
            )}
            <input
              required
              value={lineDesc}
              onChange={(e) => setLineDesc(e.target.value)}
              placeholder={lineType === "part" ? "Part description *" : "Labour description *"}
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={lineQty}
                onChange={(e) => setLineQty(e.target.value)}
                placeholder="Qty"
                className="px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                value={linePrice}
                onChange={(e) => setLinePrice(e.target.value)}
                placeholder="Price ₹"
                className="px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <input
                type="number"
                min="0"
                max="28"
                value={lineGst}
                onChange={(e) => setLineGst(e.target.value)}
                placeholder="GST %"
                className="px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLineJob(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
              >
                Add Line
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DELIVER & INVOICE MODAL */}
      {deliverJob && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmDeliver}
            className="w-full max-w-sm border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold">
              Deliver Vehicle — {deliverJob.job_number} ({deliverJob.reg_number})
            </h3>
            <p className="text-[var(--text-muted)]">
              Total Bill: <strong className="text-[#F2C14E]">{formatINR(deliverJob.grand_total)}</strong>
            </p>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={deliverPaid}
                onChange={(e) => setDeliverPaid(e.target.checked)}
              />
              Mark Paid Now
            </label>
            {deliverPaid && (
              <select
                value={deliverMode}
                onChange={(e) => setDeliverMode(e.target.value)}
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              >
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
              </select>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeliverJob(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
              >
                Deliver &amp; Generate Invoice
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PRINT JOB CARD MODAL */}
      {printJob && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg border border-[var(--border-subtle)] bg-white text-[#28282E] rounded-[2px] p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-start justify-between border-b border-zinc-200 pb-3">
              <div>
                <div className="text-[11px] font-mono text-[#6B5B7B] font-semibold">
                  WORKSHOP JOB CARD • {printJob.job_number}
                </div>
                <h3 className="text-base font-bold mt-0.5">
                  {printJob.reg_number} — {printJob.make_model}
                </h3>
                <p className="text-zinc-600">
                  Owner: {printJob.owner_name} ({printJob.owner_phone || "—"}) • Odo:{" "}
                  {printJob.odometer_km.toLocaleString()} km • Fuel: {printJob.fuel_level}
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
            {printJob.complaints && (
              <div>
                <strong>Complaints:</strong> {printJob.complaints}
              </div>
            )}
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-zinc-500">
                  <th className="py-1.5">Type</th>
                  <th className="py-1.5">Description</th>
                  <th className="py-1.5 text-right">Qty</th>
                  <th className="py-1.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {printJob.items.map((it) => (
                  <tr key={it.id}>
                    <td className="py-2 uppercase text-[10px]">{it.line_type}</td>
                    <td className="py-2 font-medium">{it.description}</td>
                    <td className="py-2 text-right">{it.quantity}</td>
                    <td className="py-2 text-right">{formatINR(it.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-between pt-3 border-t border-zinc-200 font-semibold">
              <span>Next Service: {printJob.next_service_km ? `${printJob.next_service_km.toLocaleString()} km` : "—"}</span>
              <span>Grand Total (incl. GST): {formatINR(printJob.grand_total)}</span>
            </div>
            <div className="flex justify-end print:hidden">
              <button
                type="button"
                onClick={() => setPrintJob(null)}
                className="px-3 py-1.5 rounded-[2px] border border-zinc-300 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT VEHICLE MODAL */}
      {editVehicle && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              const res = await fetch("/api/accounting/garage/vehicles", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  id: editVehicle.id,
                  makeModel: editVModel.trim(),
                  ownerName: editVOwner.trim(),
                  ownerPhone: editVPhone.trim() || null,
                }),
              });
              if (!res.ok) {
                setError("Could not update vehicle");
                return;
              }
              setEditVehicle(null);
              await refreshAll();
            }}
            className="w-full max-w-sm border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold">Edit Vehicle — {editVehicle.reg_number}</h3>
            <input
              required
              value={editVModel}
              onChange={(e) => setEditVModel(e.target.value)}
              placeholder="Make & Model"
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <input
              required
              value={editVOwner}
              onChange={(e) => setEditVOwner(e.target.value)}
              placeholder="Owner Name"
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <input
              value={editVPhone}
              onChange={(e) => setEditVPhone(e.target.value)}
              placeholder="Owner Phone"
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditVehicle(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
              >
                Save Vehicle
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
