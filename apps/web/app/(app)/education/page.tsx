"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  FileText,
  GraduationCap,
  HeartHandshake,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Users,
} from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface Student {
  id: string;
  roll_number: string;
  full_name: string;
  batch_name: string;
  guardian_name: string | null;
  phone: string | null;
  total_fee: number;
  total_paid: number;
  balance_due: number;
  status: "active" | "completed" | "dropped";
}

interface FeeReceipt {
  id: string;
  receipt_number: string;
  student_id: string;
  roll_number: string;
  student_name: string;
  batch_name: string;
  guardian_name: string | null;
  term_label: string;
  amount: number;
  payment_mode: string;
  paid_date: string;
  invoice_id: string | null;
  invoice_number: string | null;
}

interface Donation {
  id: string;
  receipt_number: string;
  donor_name: string;
  donor_phone: string | null;
  donor_pan: string | null;
  donor_address: string | null;
  fund_purpose: string;
  amount: number;
  payment_mode: string;
  donation_date: string;
  is_80g_eligible: boolean;
}

export default function EducationHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"fees" | "students" | "donations">("fees");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [students, setStudents] = useState<Student[]>([]);
  const [receipts, setReceipts] = useState<FeeReceipt[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [studentSearch, setStudentSearch] = useState("");

  // Student form
  const [sName, setSName] = useState("");
  const [sBatch, setSBatch] = useState("Class 10-A");
  const [sGuardian, setSGuardian] = useState("");
  const [sPhone, setSPhone] = useState("");
  const [sTotalFee, setSTotalFee] = useState("24000");

  // Fee receipt form
  const [fStudentId, setFStudentId] = useState("");
  const [fTerm, setFTerm] = useState("Term 1 Tuition Fee");
  const [fAmount, setFAmount] = useState("6000");
  const [fMode, setFMode] = useState("UPI");
  const [fDate, setFDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [fInvoice, setFInvoice] = useState(true);

  // Donation form
  const [dName, setDName] = useState("");
  const [dPhone, setDPhone] = useState("");
  const [dPan, setDPan] = useState("");
  const [dAddress, setDAddress] = useState("");
  const [dPurpose, setDPurpose] = useState("General Fund");
  const [dAmount, setDAmount] = useState("5000");
  const [dMode, setDMode] = useState("UPI");
  const [dDate, setDDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [d80g, setD80g] = useState(true);
  const [dAccounting, setDAccounting] = useState(true);
  const [duesOnly, setDuesOnly] = useState(false);

  // Modals
  const [editStudent, setEditStudent] = useState<Student | null>(null);
  const [eName, setEName] = useState("");
  const [eBatch, setEBatch] = useState("");
  const [eFee, setEFee] = useState("0");
  const [eStatus, setEStatus] = useState<Student["status"]>("active");

  const [printFee, setPrintFee] = useState<FeeReceipt | null>(null);
  const [printDonation, setPrintDonation] = useState<Donation | null>(null);

  async function refreshAll() {
    setError(null);
    const [sRes, fRes, dRes] = await Promise.all([
      fetch("/api/accounting/education/students"),
      fetch("/api/accounting/education/fees"),
      fetch("/api/accounting/education/donations"),
    ]);
    const sJson = await sRes.json();
    const fJson = await fRes.json();
    const dJson = await dRes.json();
    if (sJson.success) {
      const list = (sJson.students || []) as Student[];
      setStudents(list);
      if (list.length) setFStudentId((prev) => prev || list[0].id);
    }
    if (fJson.success) setReceipts(fJson.receipts || []);
    if (dJson.success) setDonations(dJson.donations || []);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [sRes, fRes, dRes] = await Promise.all([
          fetch("/api/accounting/education/students"),
          fetch("/api/accounting/education/fees"),
          fetch("/api/accounting/education/donations"),
        ]);
        const sJson = await sRes.json();
        const fJson = await fRes.json();
        const dJson = await dRes.json();
        if (!active) return;
        if (sJson.success) {
          const list = (sJson.students || []) as Student[];
          setStudents(list);
          if (list.length) setFStudentId((prev) => prev || list[0].id);
        }
        if (fJson.success) setReceipts(fJson.receipts || []);
        if (dJson.success) setDonations(dJson.donations || []);
      } catch {
        if (active) setError("Failed to load education data");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const kpis = useMemo(() => {
    const feesCollected = receipts.reduce((s, r) => s + r.amount, 0);
    const pendingDues = students
      .filter((s) => s.status === "active")
      .reduce((sum, s) => sum + s.balance_due, 0);
    const donationsTotal = donations.reduce((s, d) => s + d.amount, 0);
    return {
      students: students.length,
      feesCollected,
      pendingDues,
      donationsTotal,
      receiptCount: receipts.length + donations.length,
    };
  }, [students, receipts, donations]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (duesOnly && s.balance_due <= 0) return false;
      if (!q) return true;
      return (
        s.full_name.toLowerCase().includes(q) ||
        s.roll_number.toLowerCase().includes(q) ||
        s.batch_name.toLowerCase().includes(q)
      );
    });
  }, [students, studentSearch, duesOnly]);

  const selectedFeeStudent = useMemo(
    () => students.find((s) => s.id === fStudentId) ?? null,
    [students, fStudentId]
  );

  async function handleCreateStudent(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/accounting/education/students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: sName.trim(),
        batchName: sBatch.trim() || "General",
        guardianName: sGuardian.trim() || null,
        phone: sPhone.trim() || null,
        totalFee: Number(sTotalFee) || 0,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not add student");
      return;
    }
    setSName("");
    setSGuardian("");
    setSPhone("");
    await refreshAll();
  }

  async function handleCollectFee(e: React.FormEvent) {
    e.preventDefault();
    if (!fStudentId) {
      setError("Enroll or select a student first");
      return;
    }
    setError(null);
    const res = await fetch("/api/accounting/education/fees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: fStudentId,
        termLabel: fTerm.trim() || "Tuition Fee",
        amount: Number(fAmount) || 0,
        paymentMode: fMode,
        paidDate: fDate,
        generateInvoice: fInvoice,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not collect fee");
      return;
    }
    await refreshAll();
  }

  async function handleCreateDonation(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/accounting/education/donations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        donorName: dName.trim(),
        donorPhone: dPhone.trim() || null,
        donorPan: dPan.trim().toUpperCase() || null,
        donorAddress: dAddress.trim() || null,
        fundPurpose: dPurpose.trim() || "General Fund",
        amount: Number(dAmount) || 0,
        paymentMode: dMode,
        donationDate: dDate,
        is80gEligible: d80g,
        recordAccounting: dAccounting,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not issue donation receipt");
      return;
    }
    setDName("");
    setDPhone("");
    setDPan("");
    setDAddress("");
    await refreshAll();
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-main)]">
              Schools, Coaching &amp; Charities Hub
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Student fee receipts, batch/term dues &amp; 80G donor receipts
              {storeType !== "education" ? " (Switch Store Type to Education / NGO for sidebar shortcut)" : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1 rounded-[2px]">
          {(
            [
              { id: "fees", label: "Student Fees & Dues", icon: Receipt },
              { id: "students", label: "Students & Batches", icon: Users },
              { id: "donations", label: "80G Donor Receipts", icon: HeartHandshake },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[2px] cursor-pointer ${
                  tab === t.id
                    ? "bg-[#6B5B7B] text-white"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: "Students", val: String(kpis.students) },
          { label: "Fees Collected", val: formatINR(kpis.feesCollected), tone: "text-emerald-600 dark:text-emerald-400" },
          { label: "Pending Fee Dues", val: formatINR(kpis.pendingDues), tone: "text-[#DFAC37]" },
          { label: "80G Donations", val: formatINR(kpis.donationsTotal), tone: "text-[#6B5B7B]" },
          { label: "Total Receipts", val: String(kpis.receiptCount), tone: "text-[#F2C14E]" },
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

      {/* TAB 1: STUDENT FEES & DUES */}
      {tab === "fees" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCollectFee}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit text-xs"
          >
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#F2C14E]" />
              Collect Student Fee
            </h2>
            {students.length === 0 ? (
              <div className="text-[var(--text-muted)] space-y-2">
                <p>No students enrolled yet.</p>
                <button
                  type="button"
                  onClick={() => setTab("students")}
                  className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
                >
                  Enroll First Student
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Student *</label>
                  <select
                    value={fStudentId}
                    onChange={(e) => setFStudentId(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.roll_number} — {s.full_name} ({s.batch_name}) • Due: {formatINR(s.balance_due)}
                      </option>
                    ))}
                  </select>
                </div>
                {selectedFeeStudent && (
                  <div className="border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] p-2.5 flex justify-between">
                    <span className="text-[var(--text-muted)]">Current Balance Due:</span>
                    <strong className="text-[#F2C14E]">{formatINR(selectedFeeStudent.balance_due)}</strong>
                  </div>
                )}
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Term / Fee Description *</label>
                  <input
                    required
                    value={fTerm}
                    onChange={(e) => setFTerm(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Amount (₹)</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={fAmount}
                      onChange={(e) => setFAmount(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Mode</label>
                    <select
                      value={fMode}
                      onChange={(e) => setFMode(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    >
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Card">Card</option>
                      <option value="Cheque">Cheque</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Payment Date</label>
                  <input
                    type="date"
                    value={fDate}
                    onChange={(e) => setFDate(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fInvoice}
                    onChange={(e) => setFInvoice(e.target.checked)}
                  />
                  Post 0% GST Invoice to Accounting
                </label>
                <button
                  type="submit"
                  className="w-full py-2 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium cursor-pointer"
                >
                  Issue Fee Receipt
                </button>
              </>
            )}
          </form>

          <div className="lg:col-span-2 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
            <h2 className="text-sm font-semibold">Fee Receipts ({receipts.length})</h2>
            {loading ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">Loading receipts...</p>
            ) : receipts.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">No fee receipts yet.</p>
            ) : (
              <div className="space-y-2.5">
                {receipts.map((r) => (
                  <div
                    key={r.id}
                    className="border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[#6B5B7B]">{r.receipt_number}</span>
                        <strong className="text-sm">{r.student_name}</strong>
                        <span className="text-[var(--text-muted)]">
                          ({r.roll_number} • {r.batch_name})
                        </span>
                      </div>
                      <div className="text-[var(--text-muted)] mt-0.5">
                        {r.term_label} • {r.paid_date} • {r.payment_mode}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <strong className="text-sm text-emerald-600 dark:text-emerald-400">
                        {formatINR(r.amount)}
                      </strong>
                      <button
                        type="button"
                        onClick={() => setPrintFee(r)}
                        className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3 h-3" />
                        Print
                      </button>
                      {r.invoice_id && (
                        <Link
                          href={`/accounting/invoices/${r.invoice_id}`}
                          className="px-2.5 py-1 rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B] flex items-center gap-1"
                        >
                          <FileText className="w-3 h-3" />
                          {r.invoice_number || "Invoice"}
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

      {/* TAB 2: STUDENTS & BATCHES */}
      {tab === "students" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateStudent}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit text-xs"
          >
            <h2 className="text-sm font-semibold">Enroll Student</h2>
            <input
              required
              value={sName}
              onChange={(e) => setSName(e.target.value)}
              placeholder="Student Full Name *"
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <input
              required
              value={sBatch}
              onChange={(e) => setSBatch(e.target.value)}
              placeholder="Class / Batch (e.g. Class 10-A) *"
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={sGuardian}
                onChange={(e) => setSGuardian(e.target.value)}
                placeholder="Parent / Guardian"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <input
                value={sPhone}
                onChange={(e) => setSPhone(e.target.value)}
                placeholder="Phone"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Total Course / Annual Fee (₹)</label>
              <input
                type="number"
                min="0"
                value={sTotalFee}
                onChange={(e) => setSTotalFee(e.target.value)}
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
            >
              Enroll Student
            </button>
          </form>

          <div className="lg:col-span-2 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Students ({filteredStudents.length})</h2>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={duesOnly}
                    onChange={(e) => setDuesOnly(e.target.checked)}
                  />
                  Pending Dues Only
                </label>
                <input
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search name, roll #, batch..."
                  className="px-2.5 py-1.5 text-xs border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] w-48"
                />
              </div>
            </div>
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {filteredStudents.map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-[#6B5B7B] mr-2">{s.roll_number}</span>
                    <strong>{s.full_name}</strong>
                    <span className="text-[var(--text-muted)] ml-2">({s.batch_name})</span>
                    <div className="text-[var(--text-muted)]">
                      Total: {formatINR(s.total_fee)} • Paid: {formatINR(s.total_paid)} • Due:{" "}
                      <strong className={s.balance_due > 0 ? "text-[#DFAC37]" : "text-emerald-600"}>
                        {formatINR(s.balance_due)}
                      </strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditStudent(s);
                      setEName(s.full_name);
                      setEBatch(s.batch_name);
                      setEFee(String(s.total_fee));
                      setEStatus(s.status);
                    }}
                    className="text-[var(--text-muted)] hover:text-[#6B5B7B] p-1 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: 80G DONOR RECEIPTS */}
      {tab === "donations" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateDonation}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit text-xs"
          >
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <HeartHandshake className="w-4 h-4 text-[#F2C14E]" />
              Issue 80G Donor Receipt
            </h2>
            <input
              required
              value={dName}
              onChange={(e) => setDName(e.target.value)}
              placeholder="Donor Full Name / Trust *"
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={dPan}
                onChange={(e) => setDPan(e.target.value.toUpperCase())}
                placeholder="Donor PAN (for 80G)"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <input
                value={dPhone}
                onChange={(e) => setDPhone(e.target.value)}
                placeholder="Phone"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <input
              value={dAddress}
              onChange={(e) => setDAddress(e.target.value)}
              placeholder="Donor Address"
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <input
              value={dPurpose}
              onChange={(e) => setDPurpose(e.target.value)}
              placeholder="Fund / Purpose (e.g. Scholarship Fund)"
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="1"
                required
                value={dAmount}
                onChange={(e) => setDAmount(e.target.value)}
                placeholder="Amount ₹"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <select
                value={dMode}
                onChange={(e) => setDMode(e.target.value)}
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              >
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
                <option value="Cash">Cash</option>
              </select>
            </div>
            {dMode === "Cash" && Number(dAmount) > 2000 && d80g && (
              <div className="text-[11px] text-amber-600 bg-amber-500/10 border border-amber-500/30 p-2 rounded-[2px]">
                Note: Under Sec 80G, cash donations above ₹2,000 are not tax-deductible.
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 items-center">
              <input
                type="date"
                value={dDate}
                onChange={(e) => setDDate(e.target.value)}
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={d80g} onChange={(e) => setD80g(e.target.checked)} />
                80G Eligible
              </label>
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={dAccounting}
                onChange={(e) => setDAccounting(e.target.checked)}
              />
              Post to Accounting Cash/Bank Ledger
            </label>
            <button
              type="submit"
              className="w-full py-2 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
            >
              Issue Donor Receipt
            </button>
          </form>

          <div className="lg:col-span-2 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
            <h2 className="text-sm font-semibold">Donor Receipts ({donations.length})</h2>
            <div className="space-y-2.5">
              {donations.map((d) => (
                <div
                  key={d.id}
                  className="border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-[#6B5B7B]">{d.receipt_number}</span>
                      <strong className="text-sm">{d.donor_name}</strong>
                      {d.donor_pan && <span className="font-mono text-[11px]">PAN: {d.donor_pan}</span>}
                      {d.is_80g_eligible && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-[2px] bg-emerald-500/15 text-emerald-600">
                          80G
                        </span>
                      )}
                    </div>
                    <div className="text-[var(--text-muted)] mt-0.5">
                      {d.fund_purpose} • {d.donation_date} • {d.payment_mode}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <strong className="text-sm text-[#6B5B7B]">{formatINR(d.amount)}</strong>
                    <button
                      type="button"
                      onClick={() => setPrintDonation(d)}
                      className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3 h-3" />
                      Print 80G
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* EDIT STUDENT MODAL */}
      {editStudent && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch("/api/accounting/education/students", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  id: editStudent.id,
                  fullName: eName.trim(),
                  batchName: eBatch.trim(),
                  totalFee: Number(eFee) || 0,
                  status: eStatus,
                }),
              });
              if (res.ok) {
                setEditStudent(null);
                await refreshAll();
              }
            }}
            className="w-full max-w-sm border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold">Edit Student — {editStudent.roll_number}</h3>
            <input
              required
              value={eName}
              onChange={(e) => setEName(e.target.value)}
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <input
              required
              value={eBatch}
              onChange={(e) => setEBatch(e.target.value)}
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                value={eFee}
                onChange={(e) => setEFee(e.target.value)}
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <select
                value={eStatus}
                onChange={(e) => setEStatus(e.target.value as Student["status"])}
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              >
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="dropped">Dropped</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditStudent(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
              >
                Save Student
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PRINT FEE RECEIPT MODAL */}
      {printFee && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white text-[#28282E] rounded-[2px] p-6 space-y-3 text-xs">
            <div className="flex justify-between items-start border-b border-zinc-200 pb-3">
              <div>
                <div className="font-mono text-[#6B5B7B] font-semibold">
                  FEE RECEIPT • {printFee.receipt_number}
                </div>
                <h3 className="text-base font-bold mt-0.5">{printFee.student_name}</h3>
                <p className="text-zinc-600">
                  Roll: {printFee.roll_number} • Batch: {printFee.batch_name}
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
            <div className="space-y-1">
              <div className="flex justify-between">
                <span>Fee Particulars:</span>
                <strong>{printFee.term_label}</strong>
              </div>
              <div className="flex justify-between">
                <span>Payment Mode / Date:</span>
                <span>
                  {printFee.payment_mode} • {printFee.paid_date}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold pt-2 border-t border-zinc-200">
                <span>Amount Received:</span>
                <span>{formatINR(printFee.amount)}</span>
              </div>
              <div className="flex justify-between text-zinc-600 pt-1">
                <span>Remaining Balance Due:</span>
                <strong>
                  {formatINR(
                    students.find((s) => s.id === printFee.student_id)?.balance_due ?? 0
                  )}
                </strong>
              </div>
            </div>
            <div className="flex justify-end print:hidden">
              <button
                type="button"
                onClick={() => setPrintFee(null)}
                className="px-3 py-1.5 rounded-[2px] border border-zinc-300 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRINT 80G DONOR RECEIPT MODAL */}
      {printDonation && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white text-[#28282E] rounded-[2px] p-6 space-y-3 text-xs">
            <div className="flex justify-between items-start border-b border-zinc-200 pb-3">
              <div>
                <div className="font-mono text-[#6B5B7B] font-semibold">
                  DONATION RECEIPT {printDonation.is_80g_eligible ? "(SEC 80G)" : ""} •{" "}
                  {printDonation.receipt_number}
                </div>
                <h3 className="text-base font-bold mt-0.5">{printDonation.donor_name}</h3>
                <p className="text-zinc-600">
                  PAN: {printDonation.donor_pan || "—"} • Date: {printDonation.donation_date}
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
            <div className="space-y-1">
              <div className="flex justify-between">
                <span>Fund / Purpose:</span>
                <strong>{printDonation.fund_purpose}</strong>
              </div>
              <div className="flex justify-between">
                <span>Payment Mode:</span>
                <span>{printDonation.payment_mode}</span>
              </div>
              <div className="flex justify-between text-sm font-bold pt-2 border-t border-zinc-200">
                <span>Donation Received:</span>
                <span>{formatINR(printDonation.amount)}</span>
              </div>
            </div>
            <div className="flex justify-end print:hidden">
              <button
                type="button"
                onClick={() => setPrintDonation(null)}
                className="px-3 py-1.5 rounded-[2px] border border-zinc-300 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
