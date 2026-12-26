"use client";

import React, { useEffect, useState } from "react";
import { Calendar, Plus, Users } from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface BookingRow {
  id: string;
  booking_number: string;
  booking_type: "appointment" | "job_card";
  customer_name: string;
  customer_phone: string | null;
  service_name: string;
  staff_name: string | null;
  scheduled_at: string | null;
  advance_paid: number;
  notes: string | null;
  status: "booked" | "in_progress" | "ready" | "completed" | "cancelled";
}

interface StaffRevenueRow {
  staffName: string;
  billCount: number;
  totalSales: number;
}

export default function ServicesHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"bookings" | "staff">("bookings");
  const [loading, setLoading] = useState(true);

  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [staffRevenue, setStaffRevenue] = useState<StaffRevenueRow[]>([]);

  const [bookingType, setBookingType] = useState<"appointment" | "job_card">("appointment");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [serviceName, setServiceName] = useState("");
  const [staffName, setStaffName] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [advancePaid, setAdvancePaid] = useState("0");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void fetch("/api/accounting/services/bookings", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!active || !d?.success) return;
          if (d.bookings) setBookings(d.bookings);
          if (d.staffRevenue) setStaffRevenue(d.staffRevenue);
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

  if (storeType !== "services") {
    return (
      <main className="p-6 max-w-4xl mx-auto">
        <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-muted)]">
          Switch Business Sector to <strong>Services &amp; Salons</strong> to access Appointments, Job Cards, and Staff Revenue.
        </div>
      </main>
    );
  }

  return (
    <main className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-main)]">Services Hub</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Appointments, typing/agency job cards, and staff service revenue tracking.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {[
            { id: "bookings" as const, label: "Appointments & Jobs", icon: Calendar },
            { id: "staff" as const, label: "Staff Revenue", icon: Users },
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
        <div className="p-8 text-xs text-[var(--text-muted)]">Loading services workspace…</div>
      ) : tab === "bookings" ? (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!customerName.trim() || !serviceName.trim()) return;
              setSaving(true);
              try {
                const res = await fetch("/api/accounting/services/bookings", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    bookingType,
                    customerName: customerName.trim(),
                    customerPhone: customerPhone.trim() || null,
                    serviceName: serviceName.trim(),
                    staffName: staffName.trim() || null,
                    scheduledAt: scheduledAt.trim() || null,
                    advancePaid: Number(advancePaid) || 0,
                  }),
                });
                const d = await res.json();
                if (res.ok && d.booking) {
                  setBookings((prev) => [d.booking, ...prev]);
                  setCustomerName("");
                  setCustomerPhone("");
                  setServiceName("");
                  setStaffName("");
                  setScheduledAt("");
                  setAdvancePaid("0");
                }
              } finally {
                setSaving(false);
              }
            }}
            className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
          >
            <div className="text-sm font-semibold">New Appointment / Job Card</div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select
                value={bookingType}
                onChange={(e) => setBookingType(e.target.value as "appointment" | "job_card")}
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="appointment">Appointment (APT)</option>
                <option value="job_card">Job Card (JOB)</option>
              </select>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer Name *"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Phone"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Assigned Staff / Stylist"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
              <input
                type="text"
                required
                value={serviceName}
                onChange={(e) => setServiceName(e.target.value)}
                placeholder="Service / Job (e.g. Haircut + Spa) *"
                className="sm:col-span-2 px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                type="text"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                placeholder="Slot / Due (e.g. Today 4 PM)"
                className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  value={advancePaid}
                  onChange={(e) => setAdvancePaid(e.target.value)}
                  placeholder="Adv ₹"
                  className="w-24 px-2.5 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 px-3 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{saving ? "Saving…" : "Create"}</span>
                </button>
              </div>
            </div>
          </form>

          <div className="space-y-2">
            {bookings.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No appointments or job cards yet.</p>
            ) : (
              bookings.map((b) => (
                <div
                  key={b.id}
                  className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#6B5B7B]">{b.booking_number}</span>
                      <span className="text-xs font-semibold">{b.customer_name}</span>
                      {b.staff_name && (
                        <span className="px-1.5 py-0.5 text-[10px] rounded-[2px] bg-[var(--bg-elevated)]">
                          Staff: {b.staff_name}
                        </span>
                      )}
                      {b.advance_paid > 0 && (
                        <span className="text-[11px] font-mono text-emerald-600">
                          Adv: {formatINR(b.advance_paid)}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-main)] mt-0.5">
                      {b.service_name}
                      {b.scheduled_at ? ` · ${b.scheduled_at}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {(["booked", "in_progress", "ready", "completed", "cancelled"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={async () => {
                          const res = await fetch("/api/accounting/services/bookings", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ id: b.id, status: st }),
                          });
                          if (res.ok) {
                            setBookings((prev) =>
                              prev.map((row) => (row.id === b.id ? { ...row, status: st } : row))
                            );
                          }
                        }}
                        className={`px-2 py-1 text-[10px] uppercase font-mono rounded-[2px] border cursor-pointer ${
                          b.status === st
                            ? "bg-[#6B5B7B] text-white border-[#6B5B7B]"
                            : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                        }`}
                      >
                        {st.replace("_", " ")}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          <h2 className="text-sm font-semibold">Staff / Stylist Revenue Summary</h2>
          {staffRevenue.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No POS service bills recorded yet.</p>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                  <th className="py-2 text-left">Staff / Technician</th>
                  <th className="py-2 text-right">Bills</th>
                  <th className="py-2 text-right">Total Revenue</th>
                </tr>
              </thead>
              <tbody>
                {staffRevenue.map((s, idx) => (
                  <tr key={idx} className="border-b border-[var(--border-subtle)]/50">
                    <td className="py-2.5 font-medium">{s.staffName}</td>
                    <td className="py-2.5 text-right font-mono">{s.billCount}</td>
                    <td className="py-2.5 text-right font-mono font-semibold text-[#6B5B7B]">
                      {formatINR(s.totalSales)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </main>
  );
}
