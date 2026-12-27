"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ClipboardList,
  FileText,
  FlaskConical,
  IndianRupee,
  Pencil,
  Plus,
  Printer,
  Stethoscope,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface Patient {
  id: string;
  patient_code: string;
  full_name: string;
  phone: string | null;
  age: number | null;
  gender: string | null;
  blood_group: string | null;
  allergies: string | null;
}

interface Doctor {
  id: string;
  name: string;
  specialization: string;
  reg_number: string | null;
  consultation_fee: number;
}

interface LabTest {
  id: string;
  test_code: string;
  test_name: string;
  category: string;
  sample_type: string;
  normal_range: string | null;
  unit: string | null;
  price: number;
  gst_rate: number;
}

interface OpdVisit {
  id: string;
  visit_number: string;
  patient_id: string;
  patient_code: string;
  patient_name: string;
  patient_phone: string | null;
  patient_age?: number | null;
  patient_gender?: string | null;
  patient_allergies?: string | null;
  doctor_id: string | null;
  doctor_name: string | null;
  doctor_specialization: string | null;
  visit_date: string;
  complaints: string | null;
  vitals: string | null;
  diagnosis: string | null;
  prescription: string | null;
  follow_up_date?: string | null;
  consultation_fee: number;
  payment_mode: string | null;
  is_paid: boolean;
  invoice_id: string | null;
  invoice_number: string | null;
  status: "waiting" | "in_consultation" | "completed" | "cancelled";
}

interface LabResult {
  id: string;
  test_name: string;
  sample_type: string | null;
  normal_range: string | null;
  unit: string | null;
  price: number;
  observed_value: string | null;
  flag: "normal" | "high" | "low";
  remarks: string | null;
}

interface LabOrder {
  id: string;
  order_number: string;
  patient_id: string;
  patient_code: string;
  patient_name: string;
  patient_age?: number | null;
  patient_gender?: string | null;
  doctor_name: string | null;
  order_date: string;
  total_amount: number;
  payment_mode: string | null;
  is_paid: boolean;
  invoice_id: string | null;
  invoice_number: string | null;
  status: "ordered" | "sample_collected" | "processing" | "ready" | "delivered";
  results: LabResult[];
}

export default function ClinicHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [tab, setTab] = useState<"visits" | "labs" | "patients" | "catalog">("visits");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [patients, setPatients] = useState<Patient[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [tests, setTests] = useState<LabTest[]>([]);
  const [visits, setVisits] = useState<OpdVisit[]>([]);
  const [labOrders, setLabOrders] = useState<LabOrder[]>([]);

  // Patient form
  const [pName, setPName] = useState("");
  const [pPhone, setPPhone] = useState("");
  const [pAge, setPAge] = useState("");
  const [pGender, setPGender] = useState("Male");
  const [pBlood, setPBlood] = useState("O+");
  const [pAllergies, setPAllergies] = useState("");
  const [patientSearch, setPatientSearch] = useState("");

  // Doctor form
  const [docName, setDocName] = useState("");
  const [docSpec, setDocSpec] = useState("General Physician");
  const [docReg, setDocReg] = useState("");
  const [docFee, setDocFee] = useState("400");

  // Lab test catalog form
  const [testCode, setTestCode] = useState("");
  const [testName, setTestName] = useState("");
  const [testCat, setTestCat] = useState("Pathology");
  const [testSample, setTestSample] = useState("Blood");
  const [testRange, setTestRange] = useState("");
  const [testUnit, setTestUnit] = useState("");
  const [testPrice, setTestPrice] = useState("350");

  // New OPD Visit form
  const [vPatientId, setVPatientId] = useState("");
  const [vDoctorId, setVDoctorId] = useState("");
  const [vComplaints, setVComplaints] = useState("");
  const [vVitals, setVVitals] = useState("BP 120/80, Temp 98.6F");
  const [vFee, setVFee] = useState("400");
  const [vPaid, setVPaid] = useState(true);
  const [vMode, setVMode] = useState("Cash");

  // Consult modal
  const [consultTarget, setConsultTarget] = useState<OpdVisit | null>(null);
  const [cVitals, setCVitals] = useState("");
  const [cDiagnosis, setCDiagnosis] = useState("");
  const [cPrescription, setCPrescription] = useState("");
  const [cFollowUpDate, setCFollowUpDate] = useState("");
  const [cFee, setCFee] = useState("400");
  const [cPaid, setCPaid] = useState(true);
  const [cMode, setCMode] = useState("UPI");

  // New Lab Order form
  const [lPatientId, setLPatientId] = useState("");
  const [lDoctorId, setLDoctorId] = useState("");
  const [lVisitId, setLVisitId] = useState<string | null>(null);
  const [selectedTestIds, setSelectedTestIds] = useState<string[]>([]);
  const [lPaid, setLPaid] = useState(true);
  const [lMode, setLMode] = useState("Cash");

  // OPD Queue filters
  const [visitStatusFilter, setVisitStatusFilter] = useState<
    "all" | "waiting" | "in_consultation" | "completed"
  >("all");
  const [visitDoctorFilter, setVisitDoctorFilter] = useState("");

  // Focused Print Preview modals
  const [printVisit, setPrintVisit] = useState<OpdVisit | null>(null);
  const [printLab, setPrintLab] = useState<LabOrder | null>(null);

  // Edit Catalog modal
  const [editCatalog, setEditCatalog] = useState<
    | { kind: "patient"; id: string; name: string; phone: string; age: string; allergies: string }
    | { kind: "doctor"; id: string; name: string; spec: string; reg: string; fee: string }
    | { kind: "test"; id: string; name: string; range: string; unit: string; price: string }
    | null
  >(null);

  // Lab Results modal
  const [labTarget, setLabTarget] = useState<LabOrder | null>(null);
  const [resultDrafts, setResultDrafts] = useState<
    Record<string, { val: string; flag: "normal" | "high" | "low"; remarks: string }>
  >({});

  async function refreshAll() {
    setError(null);
    const [cRes, vRes, lRes] = await Promise.all([
      fetch("/api/accounting/clinic/catalog"),
      fetch("/api/accounting/clinic/visits"),
      fetch("/api/accounting/clinic/labs"),
    ]);
    const cJson = await cRes.json();
    const vJson = await vRes.json();
    const lJson = await lRes.json();
    if (cJson.success) {
      const pList = (cJson.patients || []) as Patient[];
      const dList = (cJson.doctors || []) as Doctor[];
      setPatients(pList);
      setDoctors(dList);
      setTests(cJson.tests || []);
      if (pList.length) {
        setVPatientId((prev) => prev || pList[0].id);
        setLPatientId((prev) => prev || pList[0].id);
      }
      if (dList.length) {
        setVDoctorId((prev) => prev || dList[0].id);
        setLDoctorId((prev) => prev || dList[0].id);
      }
    }
    if (vJson.success) setVisits(vJson.visits || []);
    if (lJson.success) setLabOrders(lJson.orders || []);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [cRes, vRes, lRes] = await Promise.all([
          fetch("/api/accounting/clinic/catalog"),
          fetch("/api/accounting/clinic/visits"),
          fetch("/api/accounting/clinic/labs"),
        ]);
        const cJson = await cRes.json();
        const vJson = await vRes.json();
        const lJson = await lRes.json();
        if (!active) return;
        if (cJson.success) {
          const pList = (cJson.patients || []) as Patient[];
          const dList = (cJson.doctors || []) as Doctor[];
          setPatients(pList);
          setDoctors(dList);
          setTests(cJson.tests || []);
          if (pList.length) {
            setVPatientId((prev) => prev || pList[0].id);
            setLPatientId((prev) => prev || pList[0].id);
          }
          if (dList.length) {
            setVDoctorId((prev) => prev || dList[0].id);
            setLDoctorId((prev) => prev || dList[0].id);
          }
        }
        if (vJson.success) setVisits(vJson.visits || []);
        if (lJson.success) setLabOrders(lJson.orders || []);
      } catch {
        if (active) setError("Failed to load clinic data");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const kpis = useMemo(() => {
    const waiting = visits.filter((v) => v.status === "waiting" || v.status === "in_consultation").length;
    const completed = visits.filter((v) => v.status === "completed").length;
    const pendingLabs = labOrders.filter((o) => o.status !== "delivered").length;
    const readyLabs = labOrders.filter((o) => o.status === "ready").length;
    const paidTotal =
      visits.filter((v) => v.is_paid).reduce((s, v) => s + v.consultation_fee, 0) +
      labOrders.filter((o) => o.is_paid).reduce((s, o) => s + o.total_amount, 0);
    return {
      patients: patients.length,
      waiting,
      completed,
      pendingLabs,
      readyLabs,
      paidTotal,
    };
  }, [patients, visits, labOrders]);

  const filteredPatients = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        p.patient_code.toLowerCase().includes(q) ||
        (p.phone || "").toLowerCase().includes(q)
    );
  }, [patients, patientSearch]);

  const filteredVisits = useMemo(() => {
    return visits.filter((v) => {
      if (visitStatusFilter !== "all" && v.status !== visitStatusFilter) return false;
      if (visitDoctorFilter && v.doctor_id !== visitDoctorFilter) return false;
      return true;
    });
  }, [visits, visitStatusFilter, visitDoctorFilter]);

  async function handleCreatePatient(e: React.FormEvent) {
    e.preventDefault();
    if (!pName.trim()) return;
    setError(null);
    const res = await fetch("/api/accounting/clinic/catalog", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "patient",
        fullName: pName.trim(),
        phone: pPhone.trim() || null,
        age: pAge ? Number(pAge) : null,
        gender: pGender,
        bloodGroup: pBlood,
        allergies: pAllergies.trim() || null,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not register patient");
      return;
    }
    setPName("");
    setPPhone("");
    setPAge("");
    setPAllergies("");
    await refreshAll();
  }

  async function handleCreateDoctor(e: React.FormEvent) {
    e.preventDefault();
    if (!docName.trim()) return;
    setError(null);
    const res = await fetch("/api/accounting/clinic/catalog", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "doctor",
        name: docName.trim(),
        specialization: docSpec.trim() || "General Physician",
        regNumber: docReg.trim() || null,
        consultationFee: Number(docFee) || 0,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not add doctor");
      return;
    }
    setDocName("");
    setDocReg("");
    await refreshAll();
  }

  async function handleCreateTest(e: React.FormEvent) {
    e.preventDefault();
    if (!testCode.trim() || !testName.trim()) return;
    setError(null);
    const res = await fetch("/api/accounting/clinic/catalog", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "test",
        testCode: testCode.trim().toUpperCase(),
        testName: testName.trim(),
        category: testCat,
        sampleType: testSample,
        normalRange: testRange.trim() || null,
        unit: testUnit.trim() || null,
        price: Number(testPrice) || 0,
        gstRate: 0,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not add test");
      return;
    }
    setTestCode("");
    setTestName("");
    setTestRange("");
    setTestUnit("");
    await refreshAll();
  }

  async function handleDeleteCatalog(kind: "doctor" | "test", id: string) {
    const res = await fetch(`/api/accounting/clinic/catalog?kind=${kind}&id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) await refreshAll();
  }

  async function handleCreateVisit(e: React.FormEvent) {
    e.preventDefault();
    if (!vPatientId) {
      setError("Register or select a patient first");
      return;
    }
    setError(null);
    const res = await fetch("/api/accounting/clinic/visits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patientId: vPatientId,
        doctorId: vDoctorId || null,
        complaints: vComplaints.trim() || null,
        vitals: vVitals.trim() || null,
        consultationFee: Number(vFee) || 0,
        paymentMode: vMode,
        isPaid: vPaid,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not create visit");
      return;
    }
    setVComplaints("");
    await refreshAll();
  }

  async function handleVisitStatus(id: string, status: OpdVisit["status"]) {
    const res = await fetch("/api/accounting/clinic/visits", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) await refreshAll();
  }

  async function handleSaveConsult(e: React.FormEvent) {
    e.preventDefault();
    if (!consultTarget) return;
    const res = await fetch("/api/accounting/clinic/visits", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: consultTarget.id,
        status: "completed",
        vitals: cVitals.trim() || null,
        diagnosis: cDiagnosis.trim() || null,
        prescription: cPrescription.trim() || null,
        followUpDate: cFollowUpDate || null,
        consultationFee: Number(cFee) || 0,
        isPaid: cPaid,
        paymentMode: cMode,
        generateInvoice: cPaid,
      }),
    });
    if (res.ok) {
      setConsultTarget(null);
      await refreshAll();
    }
  }

  async function handleCreateLabOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!lPatientId || selectedTestIds.length === 0) {
      setError("Select a patient and at least one lab test");
      return;
    }
    setError(null);
    const res = await fetch("/api/accounting/clinic/labs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patientId: lPatientId,
        doctorId: lDoctorId || null,
        visitId: lVisitId,
        testIds: selectedTestIds,
        isPaid: lPaid,
        paymentMode: lMode,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not create lab order");
      return;
    }
    setSelectedTestIds([]);
    setLVisitId(null);
    await refreshAll();
  }

  async function handleCollectVisitFee(v: OpdVisit) {
    const res = await fetch("/api/accounting/clinic/visits", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: v.id,
        isPaid: true,
        paymentMode: v.payment_mode || "Cash",
        generateInvoice: true,
      }),
    });
    if (res.ok) await refreshAll();
  }

  async function handleCollectLabFee(ord: LabOrder) {
    const res = await fetch("/api/accounting/clinic/labs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "status",
        id: ord.id,
        status: ord.status,
        isPaid: true,
        paymentMode: ord.payment_mode || "Cash",
        generateInvoice: true,
      }),
    });
    if (res.ok) await refreshAll();
  }

  async function handleSaveCatalogEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editCatalog) return;
    setError(null);
    const payload =
      editCatalog.kind === "patient"
        ? {
            kind: "patient",
            id: editCatalog.id,
            fullName: editCatalog.name.trim(),
            phone: editCatalog.phone.trim() || null,
            age: editCatalog.age ? Number(editCatalog.age) : null,
            allergies: editCatalog.allergies.trim() || null,
          }
        : editCatalog.kind === "doctor"
          ? {
              kind: "doctor",
              id: editCatalog.id,
              name: editCatalog.name.trim(),
              specialization: editCatalog.spec.trim(),
              regNumber: editCatalog.reg.trim() || null,
              consultationFee: Number(editCatalog.fee) || 0,
            }
          : {
              kind: "test",
              id: editCatalog.id,
              testName: editCatalog.name.trim(),
              normalRange: editCatalog.range.trim() || null,
              unit: editCatalog.unit.trim() || null,
              price: Number(editCatalog.price) || 0,
            };
    const res = await fetch("/api/accounting/clinic/catalog", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not save changes");
      return;
    }
    setEditCatalog(null);
    await refreshAll();
  }

  async function handleLabOrderStatus(order: LabOrder, status: LabOrder["status"]) {
    const res = await fetch("/api/accounting/clinic/labs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "status",
        id: order.id,
        status,
        isPaid: status === "delivered" ? true : order.is_paid,
        generateInvoice: status === "delivered",
      }),
    });
    if (res.ok) await refreshAll();
  }

  async function handleSaveLabResults(e: React.FormEvent) {
    e.preventDefault();
    if (!labTarget) return;
    for (const r of labTarget.results) {
      const draft = resultDrafts[r.id];
      if (!draft?.val.trim()) continue;
      await fetch("/api/accounting/clinic/labs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_result",
          resultId: r.id,
          observedValue: draft.val.trim(),
          flag: draft.flag,
          remarks: draft.remarks.trim() || null,
        }),
      });
    }
    await handleLabOrderStatus(labTarget, "ready");
    setLabTarget(null);
  }

  const badgeClass = (st: string) => {
    if (st === "completed" || st === "ready" || st === "delivered")
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    if (st === "in_consultation" || st === "processing" || st === "sample_collected")
      return "bg-[#6B5B7B]/15 text-[#6B5B7B] border-[#6B5B7B]/30";
    if (st === "waiting" || st === "ordered")
      return "bg-[#F2C14E]/20 text-[#9c6f00] dark:text-[#F2C14E] border-[#F2C14E]/40";
    return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center">
            <Stethoscope className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-main)]">
              Clinic &amp; Diagnostic Lab Hub
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Patient registry, OPD queue, prescriptions &amp; diagnostic lab reports
              {storeType !== "clinic" ? " (Switch Store Type to Clinic / Lab for sidebar shortcut)" : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1 rounded-[2px]">
          {(
            [
              { id: "visits", label: "OPD Visits", icon: Activity },
              { id: "labs", label: "Lab Orders", icon: FlaskConical },
              { id: "patients", label: "Patients", icon: Users },
              { id: "catalog", label: "Doctors & Tests", icon: ClipboardList },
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
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        {[
          { label: "Patients", val: String(kpis.patients) },
          { label: "OPD Queue", val: String(kpis.waiting), tone: "text-[#DFAC37]" },
          { label: "OPD Done", val: String(kpis.completed), tone: "text-emerald-600 dark:text-emerald-400" },
          { label: "Active Labs", val: String(kpis.pendingLabs), tone: "text-[#6B5B7B]" },
          { label: "Reports Ready", val: String(kpis.readyLabs), tone: "text-emerald-600 dark:text-emerald-400" },
          { label: "Collected Fees", val: formatINR(kpis.paidTotal), tone: "text-[#F2C14E]" },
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

      {/* TAB 1: OPD VISITS */}
      {tab === "visits" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateVisit}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit text-xs"
          >
            <h2 className="text-sm font-semibold text-[var(--text-main)] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#F2C14E]" />
              New OPD Token / Visit
            </h2>
            {patients.length === 0 ? (
              <div className="text-[var(--text-muted)] space-y-2">
                <p>No patients registered yet.</p>
                <button
                  type="button"
                  onClick={() => setTab("patients")}
                  className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
                >
                  Register First Patient
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Patient *</label>
                  <select
                    value={vPatientId}
                    onChange={(e) => setVPatientId(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.patient_code} — {p.full_name} {p.phone ? `(${p.phone})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Doctor</label>
                  <select
                    value={vDoctorId}
                    onChange={(e) => {
                      setVDoctorId(e.target.value);
                      const doc = doctors.find((d) => d.id === e.target.value);
                      if (doc) setVFee(String(doc.consultation_fee));
                    }}
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  >
                    <option value="">Walk-in / General</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        Dr. {d.name} ({d.specialization}) — {formatINR(d.consultation_fee)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Chief Complaints</label>
                  <input
                    value={vComplaints}
                    onChange={(e) => setVComplaints(e.target.value)}
                    placeholder="Fever, cough since 2 days"
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Vitals</label>
                  <input
                    value={vVitals}
                    onChange={(e) => setVVitals(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Fee (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={vFee}
                      onChange={(e) => setVFee(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Mode</label>
                    <select
                      value={vMode}
                      onChange={(e) => setVMode(e.target.value)}
                      className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                    >
                      <option value="Cash">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="Card">Card</option>
                    </select>
                  </div>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={vPaid}
                    onChange={(e) => setVPaid(e.target.checked)}
                    className="rounded-[2px]"
                  />
                  Fee Paid at Reception
                </label>
                <button
                  type="submit"
                  className="w-full py-2 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium cursor-pointer"
                >
                  Issue OPD Token
                </button>
              </>
            )}
          </form>

          <div className="lg:col-span-2 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-main)]">
                OPD Queue &amp; Consultations ({filteredVisits.length})
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "waiting", label: "Waiting" },
                    { id: "in_consultation", label: "In Consult" },
                    { id: "completed", label: "Completed" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setVisitStatusFilter(f.id)}
                    className={`px-2 py-1 text-[11px] rounded-[2px] cursor-pointer border ${
                      visitStatusFilter === f.id
                        ? "bg-[#6B5B7B] text-white border-[#6B5B7B]"
                        : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                <select
                  value={visitDoctorFilter}
                  onChange={(e) => setVisitDoctorFilter(e.target.value)}
                  className="px-2 py-1 text-[11px] border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                >
                  <option value="">All Doctors</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      Dr. {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {loading ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">Loading OPD visits...</p>
            ) : filteredVisits.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">No OPD visits match this filter.</p>
            ) : (
              <div className="space-y-2.5">
                {filteredVisits.map((v) => (
                  <div
                    key={v.id}
                    className="border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-semibold text-[#6B5B7B]">
                          {v.visit_number}
                        </span>
                        <span className="text-sm font-medium">{v.patient_name}</span>
                        <span className="text-xs text-[var(--text-muted)]">
                          ({v.patient_code})
                        </span>
                      </div>
                      <span
                        className={`text-[10px] px-2 py-0.5 border rounded-[2px] uppercase font-medium ${badgeClass(
                          v.status
                        )}`}
                      >
                        {v.status.replace("_", " ")}
                      </span>
                    </div>

                    <div className="text-xs text-[var(--text-muted)] flex flex-wrap gap-4">
                      <span>{v.doctor_name ? `Dr. ${v.doctor_name}` : "General OPD"}</span>
                      <span>Date: {v.visit_date}</span>
                      <span>
                        Fee: <strong className="text-[var(--text-main)]">{formatINR(v.consultation_fee)}</strong>{" "}
                        {v.is_paid ? "(Paid)" : "(Unpaid)"}
                      </span>
                    </div>

                    {v.complaints && (
                      <div className="text-xs text-[var(--text-muted)]">
                        Complaints: <span className="text-[var(--text-main)]">{v.complaints}</span>
                      </div>
                    )}
                    {v.diagnosis && (
                      <div className="text-xs text-[var(--text-muted)]">
                        Dx: <span className="text-[var(--text-main)]">{v.diagnosis}</span>
                        {v.prescription ? ` • Rx: ${v.prescription}` : ""}
                        {v.follow_up_date ? ` • Follow-up: ${v.follow_up_date}` : ""}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border-subtle)]">
                      {v.status === "waiting" && (
                        <button
                          type="button"
                          onClick={() => void handleVisitStatus(v.id, "in_consultation")}
                          className="px-2.5 py-1 text-xs rounded-[2px] bg-[#6B5B7B] text-white cursor-pointer"
                        >
                          Call In
                        </button>
                      )}
                      {(v.status === "waiting" || v.status === "in_consultation") && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setConsultTarget(v);
                              setCVitals(v.vitals || "");
                              setCDiagnosis(v.diagnosis || "");
                              setCPrescription(v.prescription || "");
                              setCFollowUpDate(v.follow_up_date || "");
                              setCFee(String(v.consultation_fee));
                              setCPaid(v.is_paid);
                              setCMode(v.payment_mode || "UPI");
                            }}
                            className="px-2.5 py-1 text-xs rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
                          >
                            Write Rx &amp; Complete
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleVisitStatus(v.id, "cancelled")}
                            className="px-2.5 py-1 text-xs rounded-[2px] border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setLPatientId(v.patient_id);
                          setLDoctorId(v.doctor_id || "");
                          setLVisitId(v.id);
                          setTab("labs");
                        }}
                        className="px-2.5 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] hover:bg-[#6B5B7B]/10 flex items-center gap-1 cursor-pointer"
                      >
                        <FlaskConical className="w-3 h-3" />
                        Order Labs
                      </button>
                      {!v.is_paid && v.consultation_fee > 0 && v.status !== "cancelled" && (
                        <button
                          type="button"
                          onClick={() => void handleCollectVisitFee(v)}
                          className="px-2.5 py-1 text-xs rounded-[2px] bg-[#28282E] text-white flex items-center gap-1 cursor-pointer"
                        >
                          <IndianRupee className="w-3 h-3" />
                          Collect &amp; Invoice
                        </button>
                      )}
                      {v.status === "completed" && (
                        <button
                          type="button"
                          onClick={() => setPrintVisit(v)}
                          className="px-2.5 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          Print Rx
                        </button>
                      )}
                      {v.invoice_id && (
                        <Link
                          href={`/accounting/invoices/${v.invoice_id}`}
                          className="px-2.5 py-1 text-xs rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B] flex items-center gap-1"
                        >
                          <FileText className="w-3 h-3" />
                          {v.invoice_number || "Invoice"}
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

      {/* TAB 2: LAB ORDERS */}
      {tab === "labs" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateLabOrder}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit text-xs"
          >
            <h2 className="text-sm font-semibold text-[var(--text-main)] flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[#F2C14E]" />
              New Diagnostic Lab Order
            </h2>

            {tests.length === 0 ? (
              <div className="text-[var(--text-muted)] space-y-2">
                <p>Add diagnostic tests in Doctors &amp; Tests first.</p>
                <button
                  type="button"
                  onClick={() => setTab("catalog")}
                  className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
                >
                  Go to Doctors &amp; Tests
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Patient *</label>
                  <select
                    value={lPatientId}
                    onChange={(e) => setLPatientId(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.patient_code} — {p.full_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Referring Doctor</label>
                  <select
                    value={lDoctorId}
                    onChange={(e) => setLDoctorId(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  >
                    <option value="">Self / Walk-in</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        Dr. {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Select Tests *</label>
                  <div className="max-h-44 overflow-y-auto border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] p-2 space-y-1.5">
                    {tests.map((t) => {
                      const checked = selectedTestIds.includes(t.id);
                      return (
                        <label key={t.id} className="flex items-center justify-between gap-2 cursor-pointer">
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedTestIds((prev) =>
                                  e.target.checked ? [...prev, t.id] : prev.filter((id) => id !== t.id)
                                )
                              }
                            />
                            <span>
                              {t.test_code} — {t.test_name}
                            </span>
                          </span>
                          <span className="font-medium">{formatINR(t.price)}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 items-center">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lPaid}
                      onChange={(e) => setLPaid(e.target.checked)}
                    />
                    Paid
                  </label>
                  <select
                    value={lMode}
                    onChange={(e) => setLMode(e.target.value)}
                    className="px-2.5 py-1.5 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Card">Card</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium cursor-pointer"
                >
                  Create Lab Order
                </button>
              </>
            )}
          </form>

          <div className="lg:col-span-2 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--text-main)]">
              Lab Orders &amp; Reports ({labOrders.length})
            </h2>
            {labOrders.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">No lab orders yet.</p>
            ) : (
              <div className="space-y-3">
                {labOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-semibold text-[#6B5B7B]">
                          {ord.order_number}
                        </span>
                        <span className="text-sm font-medium">{ord.patient_name}</span>
                        <span className="text-xs text-[var(--text-muted)]">
                          • {formatINR(ord.total_amount)} {ord.is_paid ? "(Paid)" : "(Unpaid)"}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] px-2 py-0.5 border rounded-[2px] uppercase font-medium ${badgeClass(
                          ord.status
                        )}`}
                      >
                        {ord.status.replace("_", " ")}
                      </span>
                    </div>

                    <div className="space-y-1 text-xs">
                      {ord.results.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between border-b border-[var(--border-subtle)] py-1 last:border-b-0"
                        >
                          <span>{r.test_name}</span>
                          <span>
                            {r.observed_value ? (
                              <strong
                                className={
                                  r.flag !== "normal" ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400"
                                }
                              >
                                {r.observed_value} {r.unit || ""} ({r.flag.toUpperCase()})
                              </strong>
                            ) : (
                              <span className="text-[var(--text-muted)]">Pending</span>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {ord.status === "ordered" && (
                        <button
                          type="button"
                          onClick={() => void handleLabOrderStatus(ord, "sample_collected")}
                          className="px-2.5 py-1 text-xs rounded-[2px] bg-[#6B5B7B] text-white cursor-pointer"
                        >
                          Collect Sample
                        </button>
                      )}
                      {(ord.status === "sample_collected" || ord.status === "processing") && (
                        <button
                          type="button"
                          onClick={() => {
                            setLabTarget(ord);
                            const init: Record<
                              string,
                              { val: string; flag: "normal" | "high" | "low"; remarks: string }
                            > = {};
                            for (const r of ord.results) {
                              init[r.id] = {
                                val: r.observed_value || "",
                                flag: r.flag || "normal",
                                remarks: r.remarks || "",
                              };
                            }
                            setResultDrafts(init);
                          }}
                          className="px-2.5 py-1 text-xs rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
                        >
                          Enter Results
                        </button>
                      )}
                      {ord.status === "ready" && (
                        <button
                          type="button"
                          onClick={() => void handleLabOrderStatus(ord, "delivered")}
                          className="px-2.5 py-1 text-xs rounded-[2px] bg-[#28282E] text-white cursor-pointer"
                        >
                          Deliver &amp; Invoice
                        </button>
                      )}
                      {!ord.is_paid && ord.total_amount > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleCollectLabFee(ord)}
                          className="px-2.5 py-1 text-xs rounded-[2px] bg-[#28282E] text-white flex items-center gap-1 cursor-pointer"
                        >
                          <IndianRupee className="w-3 h-3" />
                          Collect &amp; Invoice
                        </button>
                      )}
                      {(ord.status === "ready" || ord.status === "delivered") && (
                        <button
                          type="button"
                          onClick={() => setPrintLab(ord)}
                          className="px-2.5 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          Print Report
                        </button>
                      )}
                      {ord.invoice_id && (
                        <Link
                          href={`/accounting/invoices/${ord.invoice_id}`}
                          className="px-2.5 py-1 text-xs rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B] flex items-center gap-1"
                        >
                          <FileText className="w-3 h-3" />
                          {ord.invoice_number || "Invoice"}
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

      {/* TAB 3: PATIENTS */}
      {tab === "patients" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreatePatient}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit text-xs"
          >
            <h2 className="text-sm font-semibold text-[var(--text-main)] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#F2C14E]" />
              Register Patient
            </h2>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Full Name *</label>
              <input
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="e.g. Meera Krishnan"
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Phone</label>
                <input
                  value={pPhone}
                  onChange={(e) => setPPhone(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Age</label>
                <input
                  type="number"
                  min={0}
                  value={pAge}
                  onChange={(e) => setPAge(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Gender</label>
                <select
                  value={pGender}
                  onChange={(e) => setPGender(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-[var(--text-muted)] mb-1">Blood Group</label>
                <select
                  value={pBlood}
                  onChange={(e) => setPBlood(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                >
                  {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Allergies / Chronic Notes</label>
              <input
                value={pAllergies}
                onChange={(e) => setPAllergies(e.target.value)}
                placeholder="Penicillin, Diabetic..."
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium cursor-pointer"
            >
              Register Patient
            </button>
          </form>

          <div className="lg:col-span-2 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Patients ({filteredPatients.length})</h2>
              <input
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                placeholder="Search name, code, phone..."
                className="px-2.5 py-1.5 text-xs border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] w-56"
              />
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
              {filteredPatients.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono text-[#6B5B7B] mr-2">{p.patient_code}</span>
                    <strong className="text-[var(--text-main)]">{p.full_name}</strong>
                    <span className="text-[var(--text-muted)] ml-2">
                      {p.age ? `${p.age}y` : ""} {p.gender || ""} {p.blood_group ? `• ${p.blood_group}` : ""}
                    </span>
                    {p.allergies && (
                      <div className="text-[11px] text-rose-500">Allergies: {p.allergies}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-[var(--text-muted)]">
                    <span>{p.phone || "—"}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditCatalog({
                          kind: "patient",
                          id: p.id,
                          name: p.full_name,
                          phone: p.phone || "",
                          age: p.age ? String(p.age) : "",
                          allergies: p.allergies || "",
                        })
                      }
                      className="hover:text-[#6B5B7B] cursor-pointer"
                      title="Edit patient"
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

      {/* TAB 4: DOCTORS & TEST CATALOG */}
      {tab === "catalog" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-4">
            <h2 className="text-sm font-semibold">Doctors</h2>
            <form onSubmit={handleCreateDoctor} className="grid grid-cols-2 gap-2 text-xs">
              <input
                required
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                placeholder="Doctor Name *"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <input
                value={docSpec}
                onChange={(e) => setDocSpec(e.target.value)}
                placeholder="Specialization"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <input
                value={docReg}
                onChange={(e) => setDocReg(e.target.value)}
                placeholder="Reg. No (optional)"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <input
                type="number"
                min={0}
                value={docFee}
                onChange={(e) => setDocFee(e.target.value)}
                placeholder="Consult Fee (₹)"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <button
                type="submit"
                className="col-span-2 py-2 rounded-[2px] bg-[#6B5B7B] text-white font-medium cursor-pointer"
              >
                Add Doctor
              </button>
            </form>
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {doctors.map((d) => (
                <div key={d.id} className="py-2 flex items-center justify-between">
                  <div>
                    <strong>Dr. {d.name}</strong>{" "}
                    <span className="text-[var(--text-muted)]">({d.specialization})</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span>{formatINR(d.consultation_fee)}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditCatalog({
                          kind: "doctor",
                          id: d.id,
                          name: d.name,
                          spec: d.specialization,
                          reg: d.reg_number || "",
                          fee: String(d.consultation_fee),
                        })
                      }
                      className="text-[var(--text-muted)] hover:text-[#6B5B7B] cursor-pointer"
                      title="Edit doctor"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCatalog("doctor", d.id)}
                      className="text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-4">
            <h2 className="text-sm font-semibold">Diagnostic Lab Tests</h2>
            <form onSubmit={handleCreateTest} className="grid grid-cols-2 gap-2 text-xs">
              <input
                required
                value={testCode}
                onChange={(e) => setTestCode(e.target.value.toUpperCase())}
                placeholder="Code (e.g. CBC) *"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <input
                required
                value={testName}
                onChange={(e) => setTestName(e.target.value)}
                placeholder="Test Name *"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <select
                value={testCat}
                onChange={(e) => setTestCat(e.target.value)}
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              >
                <option value="Pathology">Pathology</option>
                <option value="Radiology">Radiology</option>
                <option value="Cardiology">Cardiology</option>
                <option value="Procedure">Procedure</option>
              </select>
              <input
                value={testSample}
                onChange={(e) => setTestSample(e.target.value)}
                placeholder="Sample (Blood/Urine)"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <input
                value={testRange}
                onChange={(e) => setTestRange(e.target.value)}
                placeholder="Normal Range (e.g. 13-17)"
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <div className="grid grid-cols-2 gap-1">
                <input
                  value={testUnit}
                  onChange={(e) => setTestUnit(e.target.value)}
                  placeholder="Unit"
                  className="px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
                <input
                  type="number"
                  min={0}
                  value={testPrice}
                  onChange={(e) => setTestPrice(e.target.value)}
                  placeholder="Price ₹"
                  className="px-2 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </div>
              <button
                type="submit"
                className="col-span-2 py-2 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
              >
                Add Test
              </button>
            </form>
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {tests.map((t) => (
                <div key={t.id} className="py-2 flex items-center justify-between">
                  <div>
                    <span className="font-mono text-[#6B5B7B] mr-1.5">{t.test_code}</span>
                    <strong>{t.test_name}</strong>
                    <span className="text-[var(--text-muted)] ml-1.5">({t.sample_type})</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span>{formatINR(t.price)}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditCatalog({
                          kind: "test",
                          id: t.id,
                          name: t.test_name,
                          range: t.normal_range || "",
                          unit: t.unit || "",
                          price: String(t.price),
                        })
                      }
                      className="text-[var(--text-muted)] hover:text-[#6B5B7B] cursor-pointer"
                      title="Edit test"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCatalog("test", t.id)}
                      className="text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CONSULTATION / PRESCRIPTION MODAL */}
      {consultTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveConsult}
            className="w-full max-w-md border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold">
              Consultation — {consultTarget.patient_name} ({consultTarget.visit_number})
            </h3>
            <input
              value={cVitals}
              onChange={(e) => setCVitals(e.target.value)}
              placeholder="Vitals"
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <input
              value={cDiagnosis}
              onChange={(e) => setCDiagnosis(e.target.value)}
              placeholder="Diagnosis / Clinical Findings"
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <textarea
              rows={3}
              value={cPrescription}
              onChange={(e) => setCPrescription(e.target.value)}
              placeholder="Prescription (Tab Paracetamol 500mg 1-0-1 x 3 days...)"
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Next Follow-Up Date (Optional)</label>
              <input
                type="date"
                value={cFollowUpDate}
                onChange={(e) => setCFollowUpDate(e.target.value)}
                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={0}
                value={cFee}
                onChange={(e) => setCFee(e.target.value)}
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              />
              <select
                value={cMode}
                onChange={(e) => setCMode(e.target.value)}
                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
              >
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
              </select>
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={cPaid} onChange={(e) => setCPaid(e.target.checked)} />
              Paid &amp; Generate Accounting Invoice
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConsultTarget(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
              >
                Complete Visit
              </button>
            </div>
          </form>
        </div>
      )}

      {/* LAB RESULTS ENTRY MODAL */}
      {labTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveLabResults}
            className="w-full max-w-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold">
              Enter Lab Results — {labTarget.order_number} ({labTarget.patient_name})
            </h3>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {labTarget.results.map((r) => {
                const draft = resultDrafts[r.id] || { val: "", flag: "normal" as const, remarks: "" };
                return (
                  <div
                    key={r.id}
                    className="border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] p-2.5 space-y-1.5"
                  >
                    <div className="flex justify-between">
                      <strong>{r.test_name}</strong>
                      <span className="text-[var(--text-muted)]">
                        Ref: {r.normal_range || "—"} {r.unit || ""}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        required
                        value={draft.val}
                        onChange={(e) =>
                          setResultDrafts((prev) => ({
                            ...prev,
                            [r.id]: { ...draft, val: e.target.value },
                          }))
                        }
                        placeholder="Observed value"
                        className="px-2 py-1.5 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px]"
                      />
                      <select
                        value={draft.flag}
                        onChange={(e) =>
                          setResultDrafts((prev) => ({
                            ...prev,
                            [r.id]: { ...draft, flag: e.target.value as "normal" | "high" | "low" },
                          }))
                        }
                        className="px-2 py-1.5 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px]"
                      >
                        <option value="normal">Normal</option>
                        <option value="high">High</option>
                        <option value="low">Low</option>
                      </select>
                      <input
                        value={draft.remarks}
                        onChange={(e) =>
                          setResultDrafts((prev) => ({
                            ...prev,
                            [r.id]: { ...draft, remarks: e.target.value },
                          }))
                        }
                        placeholder="Remarks"
                        className="px-2 py-1.5 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLabTarget(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
              >
                Save &amp; Mark Ready
              </button>
            </div>
          </form>
        </div>
      )}

      {/* FOCUSED PRINT PRESCRIPTION (Rx) MODAL */}
      {printVisit && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg border border-[var(--border-subtle)] bg-white text-[#28282E] rounded-[2px] p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-start justify-between border-b border-zinc-200 pb-3">
              <div>
                <div className="text-[11px] font-mono text-[#6B5B7B] font-semibold">
                  PRESCRIPTION • {printVisit.visit_number}
                </div>
                <h3 className="text-base font-bold mt-0.5">{printVisit.patient_name}</h3>
                <p className="text-zinc-600">
                  {printVisit.patient_code}
                  {printVisit.patient_age ? ` • ${printVisit.patient_age}y` : ""}
                  {printVisit.patient_gender ? ` / ${printVisit.patient_gender}` : ""}
                  {` • Date: ${printVisit.visit_date}`}
                  {printVisit.doctor_name ? ` • Dr. ${printVisit.doctor_name}` : ""}
                </p>
                {printVisit.patient_allergies && (
                  <p className="text-rose-600 font-semibold mt-0.5">
                    Allergies: {printVisit.patient_allergies}
                  </p>
                )}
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
            {printVisit.vitals && (
              <div>
                <span className="font-semibold">Vitals:</span> {printVisit.vitals}
              </div>
            )}
            {printVisit.diagnosis && (
              <div>
                <span className="font-semibold">Diagnosis:</span> {printVisit.diagnosis}
              </div>
            )}
            <div className="border border-zinc-200 rounded-[2px] p-3 bg-zinc-50 whitespace-pre-wrap">
              <div className="font-semibold text-[#6B5B7B] mb-1">Rx / Advice</div>
              {printVisit.prescription || "No prescription notes recorded."}
            </div>
            {printVisit.follow_up_date && (
              <div className="text-zinc-700 font-medium">
                Next Follow-Up: {printVisit.follow_up_date}
              </div>
            )}
            <div className="flex justify-end print:hidden">
              <button
                type="button"
                onClick={() => setPrintVisit(null)}
                className="px-3 py-1.5 rounded-[2px] border border-zinc-300 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FOCUSED PRINT LAB REPORT MODAL */}
      {printLab && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-xl border border-[var(--border-subtle)] bg-white text-[#28282E] rounded-[2px] p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-start justify-between border-b border-zinc-200 pb-3">
              <div>
                <div className="text-[11px] font-mono text-[#6B5B7B] font-semibold">
                  DIAGNOSTIC LAB REPORT • {printLab.order_number}
                </div>
                <h3 className="text-base font-bold mt-0.5">{printLab.patient_name}</h3>
                <p className="text-zinc-600">
                  {printLab.patient_code}
                  {printLab.patient_age ? ` • ${printLab.patient_age}y` : ""}
                  {printLab.patient_gender ? ` / ${printLab.patient_gender}` : ""}
                  {` • Order Date: ${printLab.order_date}`}
                  {printLab.doctor_name ? ` • Ref: Dr. ${printLab.doctor_name}` : ""}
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
                  <th className="py-1.5">Test</th>
                  <th className="py-1.5">Observed Value</th>
                  <th className="py-1.5">Reference Range</th>
                  <th className="py-1.5">Flag</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {printLab.results.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 font-medium">{r.test_name}</td>
                    <td className="py-2 font-semibold">
                      {r.observed_value || "—"} {r.unit || ""}
                    </td>
                    <td className="py-2 text-zinc-600">
                      {r.normal_range || "—"} {r.unit || ""}
                    </td>
                    <td
                      className={`py-2 uppercase font-semibold ${
                        r.flag !== "normal" ? "text-rose-600" : "text-emerald-700"
                      }`}
                    >
                      {r.flag}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-end print:hidden">
              <button
                type="button"
                onClick={() => setPrintLab(null)}
                className="px-3 py-1.5 rounded-[2px] border border-zinc-300 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT PATIENT / DOCTOR / TEST MODAL */}
      {editCatalog && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCatalogEdit}
            className="w-full max-w-sm border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold capitalize">Edit {editCatalog.kind}</h3>
            <input
              required
              value={editCatalog.name}
              onChange={(e) => setEditCatalog({ ...editCatalog, name: e.target.value })}
              placeholder="Name *"
              className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
            {editCatalog.kind === "patient" && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={editCatalog.phone}
                    onChange={(e) => setEditCatalog({ ...editCatalog, phone: e.target.value })}
                    placeholder="Phone"
                    className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                  <input
                    type="number"
                    min={0}
                    value={editCatalog.age}
                    onChange={(e) => setEditCatalog({ ...editCatalog, age: e.target.value })}
                    placeholder="Age"
                    className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                </div>
                <input
                  value={editCatalog.allergies}
                  onChange={(e) => setEditCatalog({ ...editCatalog, allergies: e.target.value })}
                  placeholder="Allergies / Chronic Notes"
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
              </>
            )}
            {editCatalog.kind === "doctor" && (
              <>
                <input
                  value={editCatalog.spec}
                  onChange={(e) => setEditCatalog({ ...editCatalog, spec: e.target.value })}
                  placeholder="Specialization"
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={editCatalog.reg}
                    onChange={(e) => setEditCatalog({ ...editCatalog, reg: e.target.value })}
                    placeholder="Reg. No"
                    className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                  <input
                    type="number"
                    min={0}
                    value={editCatalog.fee}
                    onChange={(e) => setEditCatalog({ ...editCatalog, fee: e.target.value })}
                    placeholder="Fee ₹"
                    className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                </div>
              </>
            )}
            {editCatalog.kind === "test" && (
              <>
                <input
                  value={editCatalog.range}
                  onChange={(e) => setEditCatalog({ ...editCatalog, range: e.target.value })}
                  placeholder="Normal Reference Range"
                  className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={editCatalog.unit}
                    onChange={(e) => setEditCatalog({ ...editCatalog, unit: e.target.value })}
                    placeholder="Unit"
                    className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                  <input
                    type="number"
                    min={0}
                    value={editCatalog.price}
                    onChange={(e) => setEditCatalog({ ...editCatalog, price: e.target.value })}
                    placeholder="Price ₹"
                    className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
                  />
                </div>
              </>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditCatalog(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-[2px] bg-[#6B5B7B] text-white font-medium cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
