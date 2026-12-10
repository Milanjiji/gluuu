"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileJson,
  Printer,
  RefreshCw,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { getDefaultLastCompletedMonth } from "@/lib/accounting/gst-config";

type GstTab = "gstr1" | "gstr3b" | "purchase_register" | "issues";
type PeriodPreset = "last_month" | "this_month" | "this_quarter" | "custom";

function formatRupees(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return `₹${val}`;
  return `₹${num.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function csvCell(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? "" : String(v);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

function downloadCsv(lines: string[], filename: string) {
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

interface GstBusinessHeader {
  businessName: string | null;
  businessGstin: string | null;
  businessState: string | null;
  gstRegistrationType: "regular" | "composition" | "unregistered";
}

interface SectionSum {
  count: number;
  taxable: string;
  igst: string;
  cgst: string;
  sgst: string;
  totalTax: string;
  total: string;
}

interface Gstr1Response {
  from: string;
  to: string;
  returnPeriod: string;
  business: GstBusinessHeader;
  b2b: { summary: SectionSum };
  b2cl: { summary: SectionSum };
  b2cs: {
    summary: SectionSum;
    rows: Array<{
      placeOfSupply: string | null;
      placeOfSupplyName: string | null;
      supplyType: "intra" | "inter";
      gstRate: number;
      taxable: string;
      igst: string;
      cgst: string;
      sgst: string;
    }>;
  };
  cdnr: { summary: SectionSum };
  cdnur: { summary: SectionSum };
  nil_rated: {
    intraRegistered: string;
    interRegistered: string;
    intraUnregistered: string;
    interUnregistered: string;
    total: string;
    note: string;
  };
  hsn_summary: Array<{
    hsnCode: string | null;
    isMissing: boolean;
    unit: string;
    gstRate: number;
    quantity: string;
    total: string;
    taxable: string;
    igst: string;
    cgst: string;
    sgst: string;
  }>;
  doc_summary: Array<{
    docType: string;
    label: string;
    fromNumber: string | null;
    toNumber: string | null;
    totalIssued: number;
    cancelledCount: number;
    netIssued: number;
  }>;
  exports: SectionSum & { note: string };
  advances: SectionSum & { note: string };
  reverse_charge: SectionSum & { note: string };
  totals: {
    taxable: string;
    igst: string;
    cgst: string;
    sgst: string;
    totalTax: string;
    invoiceCount: number;
    creditNoteCount: number;
  };
}

interface Gstr1DocRow {
  docType: "invoice" | "credit_note";
  id: string;
  number: string;
  date: string;
  customerName: string | null;
  customerGstin: string | null;
  placeOfSupply: string | null;
  placeOfSupplyName: string | null;
  value: string;
  taxable: string;
  igst: string;
  cgst: string;
  sgst: string;
  originalInvoiceNumber?: string | null;
}

interface Gstr3bResponse {
  from: string;
  to: string;
  business: GstBusinessHeader;
  table_3_1: Record<
    string,
    { label: string; taxable: string; igst: string; cgst: string; sgst: string; note?: string }
  >;
  table_3_2: Array<{
    placeOfSupply: string | null;
    placeOfSupplyName: string | null;
    taxable: string;
    igst: string;
  }>;
  table_4: Record<
    string,
    { label: string; igst: string; cgst: string; sgst: string; total: string; note?: string }
  >;
  table_6_payment: {
    note: string;
    igst: { taxPayable: string; itcAvailable: string; cashPayable: string; carryForward: string };
    cgst: { taxPayable: string; itcAvailable: string; cashPayable: string; carryForward: string };
    sgst: { taxPayable: string; itcAvailable: string; cashPayable: string; carryForward: string };
    totalPayable: string;
    totalItc: string;
    totalCashPayable: string;
    indicative_utilisation: {
      label: string;
      disclaimer: string;
      paidByItc: { igst: string; cgst: string; sgst: string; total: string };
      cashPayable: { igst: string; cgst: string; sgst: string; total: string };
      carryForwardItc: { igst: string; cgst: string; sgst: string; total: string };
    };
  };
}

interface PurchaseRegisterResponse {
  from: string;
  to: string;
  business: GstBusinessHeader;
  rows: Array<{
    docType: "bill" | "vendor_credit";
    id: string;
    number: string;
    date: string;
    vendorName: string | null;
    vendorGstin: string | null;
    placeOfSupply: string | null;
    taxable: string;
    igst: string;
    cgst: string;
    sgst: string;
    eligibleItc: string;
    ineligibleGst: string;
    total: string;
  }>;
  totals: {
    count: number;
    taxable: string;
    igst: string;
    cgst: string;
    sgst: string;
    eligibleItc: string;
    ineligibleGst: string;
    total: string;
  };
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

interface GstIssuesResponse {
  totalIssues: number;
  errorCount: number;
  warningCount: number;
  groups: Array<{
    code: string;
    title: string;
    severity: "error" | "warning" | "info";
    count: number;
    items: Array<{
      docType: string;
      docId: string | null;
      docNumber: string | null;
      date: string | null;
      message: string;
      href: string;
    }>;
  }>;
}

interface GstReconResponse {
  matches: boolean;
  rows: Array<{
    head: string;
    side: "output" | "input";
    report: string;
    ledger: string;
    difference: string;
    matches: boolean;
  }>;
  manual_adjustments: Array<{
    entryId: string;
    entryNumber: string;
    entryDate: string;
    sourceType: string;
    narration: string;
    accountName: string;
    debit: string;
    credit: string;
  }>;
}

function getPresetDates(preset: PeriodPreset): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (preset === "last_month") {
    return getDefaultLastCompletedMonth(`${y}-${pad(m)}-${pad(now.getDate())}`);
  }
  if (preset === "this_month") {
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(last)}` };
  }
  const qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
  const qEndMonth = qStartMonth + 2;
  const qLastDay = new Date(Date.UTC(y, qEndMonth, 0)).getUTCDate();
  return {
    from: `${y}-${pad(qStartMonth)}-01`,
    to: `${y}-${pad(qEndMonth)}-${pad(qLastDay)}`,
  };
}

export function GstManager() {
  const router = useRouter();
  const toast = useToast();

  const initial = getPresetDates("last_month");
  const [tab, setTab] = useState<GstTab>("gstr1");
  const [preset, setPreset] = useState<PeriodPreset>("last_month");
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [gstr1, setGstr1] = useState<Gstr1Response | null>(null);
  const [gstr3b, setGstr3b] = useState<Gstr3bResponse | null>(null);
  const [purchaseReg, setPurchaseReg] = useState<PurchaseRegisterResponse | null>(null);
  const [prPage, setPrPage] = useState(1);
  const [issues, setIssues] = useState<GstIssuesResponse | null>(null);
  const [recon, setRecon] = useState<GstReconResponse | null>(null);

  const [expandedSec, setExpandedSec] = useState<Record<string, boolean>>({});
  const [secDocs, setSecDocs] = useState<
    Record<
      string,
      {
        loading: boolean;
        rows: Gstr1DocRow[];
        page: number;
        totalPages: number;
      }
    >
  >({});

  const loadSectionDocs = useCallback(
    async (section: string, pageNum: number) => {
      setSecDocs((prev) => ({
        ...prev,
        [section]: {
          loading: true,
          rows: prev[section]?.rows ?? [],
          page: pageNum,
          totalPages: prev[section]?.totalPages ?? 1,
        },
      }));
      try {
        const res = await fetch(
          `/api/accounting/reports/gstr1/documents?from=${from}&to=${to}&section=${section}&page=${pageNum}&pageSize=25`
        );
        const data = await res.json();
        if (res.ok && data.success) {
          setSecDocs((prev) => ({
            ...prev,
            [section]: {
              loading: false,
              rows: data.rows || [],
              page: data.pagination?.page ?? pageNum,
              totalPages: data.pagination?.totalPages ?? 1,
            },
          }));
        }
      } catch {
        setSecDocs((prev) => ({
          ...prev,
          [section]: { ...(prev[section] ?? { rows: [], page: 1, totalPages: 1 }), loading: false },
        }));
      }
    },
    [from, to]
  );

  const toggleSection = (section: string, hasPaginatedDocs = false) => {
    const nextOpen = !expandedSec[section];
    setExpandedSec((prev) => ({ ...prev, [section]: nextOpen }));
    if (nextOpen && hasPaginatedDocs && !secDocs[section]) {
      void loadSectionDocs(section, 1);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams({ from, to });

    Promise.all([
      fetch(`/api/accounting/reports/gst-issues?${qs.toString()}`, { signal: controller.signal }),
      fetch(`/api/accounting/reports/gst-reconciliation?${qs.toString()}`, { signal: controller.signal }),
      tab === "gstr1"
        ? fetch(`/api/accounting/reports/gstr1?${qs.toString()}`, { signal: controller.signal })
        : tab === "gstr3b"
          ? fetch(`/api/accounting/reports/gstr3b?${qs.toString()}`, { signal: controller.signal })
          : tab === "purchase_register"
            ? fetch(`/api/accounting/reports/purchase-register?${qs.toString()}&page=${prPage}&pageSize=25`, {
                signal: controller.signal,
              })
            : Promise.resolve(null),
    ])
      .then(async ([issRes, recRes, mainRes]) => {
        if (issRes.status === 401 || recRes.status === 401 || mainRes?.status === 401) {
          router.push("/login?callbackUrl=/accounting/gst");
          return;
        }
        const [issData, recData, mainData] = await Promise.all([
          issRes.json(),
          recRes.json(),
          mainRes ? mainRes.json() : Promise.resolve(null),
        ]);
        if (issRes.ok && issData.success) setIssues(issData as GstIssuesResponse);
        if (recRes.ok && recData.success) setRecon(recData as GstReconResponse);

        if (mainRes && (!mainRes.ok || !mainData?.success)) {
          const msg = mainData?.error || "Failed to load GST report";
          setErrorMsg(msg);
          toast.show({ title: msg, variant: "error" });
          return;
        }
        setErrorMsg(null);
        if (tab === "gstr1" && mainData) setGstr1(mainData as Gstr1Response);
        if (tab === "gstr3b" && mainData) setGstr3b(mainData as Gstr3bResponse);
        if (tab === "purchase_register" && mainData) {
          setPurchaseReg(mainData as PurchaseRegisterResponse);
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg("Unable to reach server");
        toast.show({ title: "Unable to reach server", variant: "error" });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [tab, from, to, prPage, reloadTick, router, toast]);

  const business = gstr1?.business || gstr3b?.business || purchaseReg?.business || null;

  const exportB2csCsv = () => {
    if (!gstr1) return;
    const lines = [
      ["Place of Supply", "Supply Type", "GST Rate (%)", "Taxable", "IGST", "CGST", "SGST"].map(csvCell).join(","),
      ...gstr1.b2cs.rows.map((r) =>
        [r.placeOfSupply || "", r.supplyType, r.gstRate, r.taxable, r.igst, r.cgst, r.sgst]
          .map(csvCell)
          .join(",")
      ),
    ];
    downloadCsv(lines, `gstr1-b2cs-${from}-${to}.csv`);
  };

  const exportHsnCsv = () => {
    if (!gstr1) return;
    const lines = [
      ["HSN", "Unit", "GST Rate (%)", "Quantity", "Total Value", "Taxable", "IGST", "CGST", "SGST"]
        .map(csvCell)
        .join(","),
      ...gstr1.hsn_summary.map((h) =>
        [h.hsnCode || "MISSING", h.unit, h.gstRate, h.quantity, h.total, h.taxable, h.igst, h.cgst, h.sgst]
          .map(csvCell)
          .join(",")
      ),
    ];
    downloadCsv(lines, `gstr1-hsn-${from}-${to}.csv`);
  };

  const exportGstr3bCsv = () => {
    if (!gstr3b) return;
    const lines = [
      ["GSTR-3B", `${from} to ${to}`].map(csvCell).join(","),
      ["Section", "Taxable", "IGST", "CGST", "SGST"].map(csvCell).join(","),
      ...Object.values(gstr3b.table_3_1).map((r) =>
        [r.label, r.taxable, r.igst, r.cgst, r.sgst].map(csvCell).join(",")
      ),
      "",
      ["Table 4 ITC", "IGST", "CGST", "SGST", "Total"].map(csvCell).join(","),
      ...Object.values(gstr3b.table_4).map((r) =>
        [r.label, r.igst, r.cgst, r.sgst, r.total].map(csvCell).join(",")
      ),
    ];
    downloadCsv(lines, `gstr3b-${from}-${to}.csv`);
  };

  const exportPrCsv = () => {
    if (!purchaseReg) return;
    const lines = [
      ["Type", "Number", "Date", "Vendor", "GSTIN", "POS", "Taxable", "IGST", "CGST", "SGST", "Eligible ITC", "Ineligible GST", "Total"]
        .map(csvCell)
        .join(","),
      ...purchaseReg.rows.map((r) =>
        [
          r.docType,
          r.number,
          r.date,
          r.vendorName || "",
          r.vendorGstin || "",
          r.placeOfSupply || "",
          r.taxable,
          r.igst,
          r.cgst,
          r.sgst,
          r.eligibleItc,
          r.ineligibleGst,
          r.total,
        ]
          .map(csvCell)
          .join(",")
      ),
    ];
    downloadCsv(lines, `purchase-register-${from}-${to}.csv`);
  };

  return (
    <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Header + Period Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-main)]">GST Reports</h1>
          <p className="text-xs text-[var(--text-muted)]">
            GSTR-1, GSTR-3B, Purchase Register, Ledger Reconciliation & Pre-filing Checks
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-36">
            <AccountingSelect
              value={preset}
              onChange={(val) => {
                const p = val as PeriodPreset;
                setPreset(p);
                if (p !== "custom") {
                  const d = getPresetDates(p);
                  setLoading(true);
                  setSecDocs({});
                  setFrom(d.from);
                  setTo(d.to);
                }
              }}
              options={[
                { value: "last_month", label: "Last Month" },
                { value: "this_month", label: "This Month" },
                { value: "this_quarter", label: "This Quarter" },
                { value: "custom", label: "Custom" },
              ]}
            />
          </div>
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setPreset("custom");
              setLoading(true);
              setSecDocs({});
              setFrom(e.target.value);
            }}
            className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
          />
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setPreset("custom");
              setLoading(true);
              setSecDocs({});
              setTo(e.target.value);
            }}
            className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer min-h-[38px]"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:block border-b border-[#E3E0E8] pb-3">
        <div className="text-base font-bold">
          {business?.businessName || "Business"} — GST Report ({tab.toUpperCase()})
        </div>
        <div className="text-xs font-mono text-[#6C6877]">
          GSTIN: {business?.businessGstin || "Not set"} · Period: {from} to {to}
        </div>
      </div>

      {/* Business & Warnings Banners */}
      {business && !business.businessGstin && (
        <div className="p-3 rounded-[2px] border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300 flex items-center justify-between gap-2">
          <span>
            Business GSTIN is not configured. Add it in{" "}
            <Link href="/accounting/settings" className="underline font-semibold">
              Settings
            </Link>{" "}
            before filing.
          </span>
        </div>
      )}

      {business && business.gstRegistrationType !== "regular" && (
        <div className="p-3 rounded-[2px] border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
          Registration type is <strong>{business.gstRegistrationType}</strong>: regular
          GSTR-1 and GSTR-3B returns do not apply in this form.
        </div>
      )}

      <div className="flex flex-wrap gap-3 print:hidden">
        {issues && (
          <button
            type="button"
            onClick={() => setTab("issues")}
            className={`px-3 py-2 rounded-[2px] border text-xs inline-flex items-center gap-2 cursor-pointer ${
              issues.totalIssues > 0
                ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
            }`}
          >
            {issues.totalIssues > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            <span>
              {issues.totalIssues > 0
                ? `${issues.totalIssues} issue(s) to review before filing`
                : "No pre-filing issues found"}
            </span>
          </button>
        )}

        {recon && (
          <button
            type="button"
            onClick={() => setTab("gstr3b")}
            className={`px-3 py-2 rounded-[2px] border text-xs inline-flex items-center gap-2 cursor-pointer ${
              recon.matches
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-rose-500/30 bg-rose-500/10 text-rose-600"
            }`}
          >
            {recon.matches ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5" />
            )}
            <span>
              {recon.matches
                ? "Ledger reconciliation: Matched"
                : "Ledger reconciliation: Difference detected"}
            </span>
          </button>
        )}
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          {(
            [
              { id: "gstr1", label: "GSTR-1" },
              { id: "gstr3b", label: "GSTR-3B" },
              { id: "purchase_register", label: "Purchase register" },
              {
                id: "issues",
                label: "Fix before filing",
                badge: issues?.totalIssues ?? 0,
              },
            ] as Array<{ id: GstTab; label: string; badge?: number }>
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  if (tab === t.id) return;
                  if (t.id !== "issues") setLoading(true);
                  setTab(t.id);
                }}
                className={`px-3 py-1.5 text-xs rounded-[2px] transition-colors cursor-pointer min-h-[34px] inline-flex items-center gap-1.5 ${
                  active
                    ? "bg-[#6B5B7B] text-white font-semibold"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)] font-medium"
                }`}
              >
                <span>{t.label}</span>
                {t.badge !== undefined && t.badge > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono rounded-[2px] bg-[#F2C14E] text-[#28282E] font-bold">
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {tab === "gstr1" && (
          <a
            href={`/api/accounting/reports/gstr1/export-json?from=${from}&to=${to}`}
            className="px-3.5 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>Download JSON (draft, verify before filing)</span>
          </a>
        )}
        {tab === "gstr3b" && gstr3b && (
          <button
            type="button"
            onClick={exportGstr3bCsv}
            className="px-3.5 py-2 text-xs font-semibold rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export GSTR-3B CSV</span>
          </button>
        )}
        {tab === "purchase_register" && purchaseReg && (
          <button
            type="button"
            onClick={exportPrCsv}
            className="px-3.5 py-2 text-xs font-semibold rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Purchase Register CSV</span>
          </button>
        )}
      </div>

      {/* Content */}
      {loading && tab !== "issues" ? (
        <div className="h-56 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
      ) : errorMsg ? (
        <div className="p-8 rounded-[2px] border border-rose-500/30 bg-rose-500/5 text-center space-y-3">
          <p className="text-xs text-rose-600">{errorMsg}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setReloadTick((x) => x + 1);
            }}
            className="px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : tab === "gstr1" && gstr1 ? (
        <div className="space-y-4">
          {/* GSTR-1 Grand Totals */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: "Net Taxable", val: formatRupees(gstr1.totals.taxable) },
              { label: "IGST", val: formatRupees(gstr1.totals.igst) },
              { label: "CGST", val: formatRupees(gstr1.totals.cgst) },
              { label: "SGST", val: formatRupees(gstr1.totals.sgst) },
              { label: "Total Tax", val: formatRupees(gstr1.totals.totalTax) },
            ].map((c) => (
              <div
                key={c.label}
                className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              >
                <div className="text-[10px] font-mono uppercase text-[var(--text-muted)]">
                  {c.label}
                </div>
                <div className="text-sm font-mono font-bold text-[var(--text-main)] mt-1">
                  {c.val}
                </div>
              </div>
            ))}
          </div>

          {/* Paginated Collapsible Document Sections */}
          {(
            [
              { key: "b2b", title: "4A - B2B Invoices (Registered)", sum: gstr1.b2b.summary },
              { key: "b2cl", title: "5A - B2C Large Invoices (Inter-state > ₹2.5L)", sum: gstr1.b2cl.summary },
              { key: "cdnr", title: "9B - Credit/Debit Notes (Registered)", sum: gstr1.cdnr.summary },
              { key: "cdnur", title: "9B - Credit/Debit Notes (Unregistered B2CL)", sum: gstr1.cdnur.summary },
            ] as const
          ).map((sec) => {
            const open = Boolean(expandedSec[sec.key]);
            const docState = secDocs[sec.key];
            return (
              <section
                key={sec.key}
                className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleSection(sec.key, true)}
                  className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-[var(--bg-elevated)]/40 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    <span className="text-xs font-semibold text-[var(--text-main)]">
                      {sec.title}
                    </span>
                    <span className="px-1.5 py-0.5 text-[10px] font-mono rounded-[2px] bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                      {sec.sum.count} docs
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-mono text-[var(--text-main)]">
                    <span>Taxable: {formatRupees(sec.sum.taxable)}</span>
                    <span>Tax: {formatRupees(sec.sum.totalTax)}</span>
                  </div>
                </button>
                {open && (
                  <div className="border-t border-[var(--border-subtle)] overflow-x-auto">
                    {docState?.loading ? (
                      <div className="p-4 text-xs text-[var(--text-muted)]">Loading...</div>
                    ) : !docState || docState.rows.length === 0 ? (
                      <div className="p-4 text-xs text-[var(--text-muted)]">No documents in this section.</div>
                    ) : (
                      <>
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-[var(--bg-elevated)]/50 text-[10px] font-mono uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                              <th className="py-2 px-3">Number</th>
                              <th className="py-2 px-3">Date</th>
                              <th className="py-2 px-3">Customer / GSTIN</th>
                              <th className="py-2 px-3">POS</th>
                              <th className="py-2 px-3 text-right">Taxable</th>
                              <th className="py-2 px-3 text-right">IGST</th>
                              <th className="py-2 px-3 text-right">CGST</th>
                              <th className="py-2 px-3 text-right">SGST</th>
                              <th className="py-2 px-3 text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border-subtle)]/50">
                            {docState.rows.map((r) => (
                              <tr key={r.id}>
                                <td className="py-2 px-3 font-mono">
                                  <Link
                                    href={
                                      r.docType === "invoice"
                                        ? `/accounting/invoices/${r.id}`
                                        : `/accounting/credit-notes/${r.id}`
                                    }
                                    className="text-[#6B5B7B] hover:underline font-medium"
                                  >
                                    {r.number}
                                  </Link>
                                </td>
                                <td className="py-2 px-3 font-mono text-[var(--text-muted)]">{r.date}</td>
                                <td className="py-2 px-3">
                                  <div>{r.customerName || "—"}</div>
                                  {r.customerGstin && (
                                    <div className="text-[10px] font-mono text-[var(--text-muted)]">
                                      {r.customerGstin}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2 px-3 font-mono">
                                  {r.placeOfSupply ? `${r.placeOfSupply} ${r.placeOfSupplyName || ""}` : "—"}
                                </td>
                                <td className="py-2 px-3 text-right font-mono">{formatRupees(r.taxable)}</td>
                                <td className="py-2 px-3 text-right font-mono">{formatRupees(r.igst)}</td>
                                <td className="py-2 px-3 text-right font-mono">{formatRupees(r.cgst)}</td>
                                <td className="py-2 px-3 text-right font-mono">{formatRupees(r.sgst)}</td>
                                <td className="py-2 px-3 text-right font-mono font-semibold">{formatRupees(r.value)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {docState.totalPages > 1 && (
                          <div className="flex items-center justify-between px-3 py-2 border-t border-[var(--border-subtle)] text-xs">
                            <span className="font-mono text-[var(--text-muted)]">
                              Page {docState.page} of {docState.totalPages}
                            </span>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                disabled={docState.page <= 1}
                                onClick={() => void loadSectionDocs(sec.key, docState.page - 1)}
                                className="p-1 border border-[var(--border-subtle)] rounded-[2px] disabled:opacity-40 cursor-pointer"
                              >
                                <ChevronLeft className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={docState.page >= docState.totalPages}
                                onClick={() => void loadSectionDocs(sec.key, docState.page + 1)}
                                className="p-1 border border-[var(--border-subtle)] rounded-[2px] disabled:opacity-40 cursor-pointer"
                              >
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </section>
            );
          })}

          {/* B2CS Aggregated */}
          <section className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="px-4 py-3 flex items-center justify-between border-b border-[var(--border-subtle)]">
              <span className="text-xs font-semibold text-[var(--text-main)]">
                7 - B2C Small (Aggregated by Place of Supply & Rate, net of CNs)
              </span>
              <button
                type="button"
                onClick={exportB2csCsv}
                className="text-[11px] text-[#6B5B7B] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>CSV</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--bg-elevated)]/50 text-[10px] font-mono uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                    <th className="py-2 px-3">Place of Supply</th>
                    <th className="py-2 px-3">Supply Type</th>
                    <th className="py-2 px-3 text-right">Rate</th>
                    <th className="py-2 px-3 text-right">Taxable</th>
                    <th className="py-2 px-3 text-right">IGST</th>
                    <th className="py-2 px-3 text-right">CGST</th>
                    <th className="py-2 px-3 text-right">SGST</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/50">
                  {gstr1.b2cs.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-3 px-3 text-[var(--text-muted)]">
                        No B2CS supplies in period.
                      </td>
                    </tr>
                  ) : (
                    gstr1.b2cs.rows.map((r, i) => (
                      <tr key={i}>
                        <td className="py-2 px-3 font-mono">
                          {r.placeOfSupply ? `${r.placeOfSupply} ${r.placeOfSupplyName || ""}` : "Missing"}
                        </td>
                        <td className="py-2 px-3 uppercase font-mono text-[10px]">{r.supplyType}</td>
                        <td className="py-2 px-3 text-right font-mono">{r.gstRate}%</td>
                        <td className="py-2 px-3 text-right font-mono">{formatRupees(r.taxable)}</td>
                        <td className="py-2 px-3 text-right font-mono">{formatRupees(r.igst)}</td>
                        <td className="py-2 px-3 text-right font-mono">{formatRupees(r.cgst)}</td>
                        <td className="py-2 px-3 text-right font-mono">{formatRupees(r.sgst)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Nil Rated + HSN Summary + Doc Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2 text-xs">
              <h2 className="font-semibold text-[var(--text-main)]">8 - Nil Rated Supplies (0% GST)</h2>
              <div className="grid grid-cols-2 gap-2 font-mono">
                <div>Intra Registered: {formatRupees(gstr1.nil_rated.intraRegistered)}</div>
                <div>Inter Registered: {formatRupees(gstr1.nil_rated.interRegistered)}</div>
                <div>Intra Unregistered: {formatRupees(gstr1.nil_rated.intraUnregistered)}</div>
                <div>Inter Unregistered: {formatRupees(gstr1.nil_rated.interUnregistered)}</div>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">{gstr1.nil_rated.note}</p>
            </section>

            <section className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2 text-xs">
              <h2 className="font-semibold text-[var(--text-main)]">13 - Document Summary</h2>
              {gstr1.doc_summary.map((d) => (
                <div key={d.docType} className="flex justify-between font-mono border-b border-[var(--border-subtle)]/40 py-1">
                  <span>{d.label}</span>
                  <span>
                    {d.fromNumber || "—"} → {d.toNumber || "—"} (Issued: {d.totalIssued}, Cancelled: {d.cancelledCount})
                  </span>
                </div>
              ))}
            </section>
          </div>

          <section className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="px-4 py-3 flex items-center justify-between border-b border-[var(--border-subtle)]">
              <span className="text-xs font-semibold text-[var(--text-main)]">12 - HSN-wise Summary</span>
              <button
                type="button"
                onClick={exportHsnCsv}
                className="text-[11px] text-[#6B5B7B] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>CSV</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--bg-elevated)]/50 text-[10px] font-mono uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                    <th className="py-2 px-3">HSN</th>
                    <th className="py-2 px-3">Unit</th>
                    <th className="py-2 px-3 text-right">Rate</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-3 text-right">Taxable</th>
                    <th className="py-2 px-3 text-right">IGST</th>
                    <th className="py-2 px-3 text-right">CGST</th>
                    <th className="py-2 px-3 text-right">SGST</th>
                    <th className="py-2 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/50">
                  {gstr1.hsn_summary.map((h, i) => (
                    <tr key={i} className={h.isMissing ? "bg-amber-500/5" : ""}>
                      <td className="py-2 px-3 font-mono">
                        {h.isMissing ? <span className="text-amber-600 font-semibold">HSN missing</span> : h.hsnCode}
                      </td>
                      <td className="py-2 px-3 font-mono">{h.unit}</td>
                      <td className="py-2 px-3 text-right font-mono">{h.gstRate}%</td>
                      <td className="py-2 px-3 text-right font-mono">{h.quantity}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatRupees(h.taxable)}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatRupees(h.igst)}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatRupees(h.cgst)}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatRupees(h.sgst)}</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold">{formatRupees(h.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs text-[var(--text-muted)] space-y-1">
            <div className="font-semibold text-[var(--text-main)]">Not Supported Yet (Shown as ₹0.00)</div>
            <div>• Exports: {gstr1.exports.note}</div>
            <div>• Advances: {gstr1.advances.note}</div>
            <div>• Outward Reverse Charge: {gstr1.reverse_charge.note}</div>
          </section>
        </div>
      ) : tab === "gstr3b" && gstr3b ? (
        <div className="space-y-4">
          {/* Table 3.1 */}
          <section className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-main)]">
              3.1 Details of Outward Supplies and Inward Supplies Liable to Reverse Charge
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--bg-elevated)]/50 text-[10px] font-mono uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                    <th className="py-2 px-3">Nature of Supplies</th>
                    <th className="py-2 px-3 text-right">Taxable Value</th>
                    <th className="py-2 px-3 text-right">IGST</th>
                    <th className="py-2 px-3 text-right">CGST</th>
                    <th className="py-2 px-3 text-right">SGST</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/50">
                  {Object.entries(gstr3b.table_3_1).map(([k, r]) => (
                    <tr key={k}>
                      <td className="py-2 px-3">{r.label}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatRupees(r.taxable)}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatRupees(r.igst)}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatRupees(r.cgst)}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatRupees(r.sgst)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Table 3.2 */}
          {gstr3b.table_3_2.length > 0 && (
            <section className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-main)]">
                3.2 Inter-State Supplies to Unregistered Persons
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--bg-elevated)]/50 text-[10px] font-mono uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                    <th className="py-2 px-3">Place of Supply</th>
                    <th className="py-2 px-3 text-right">Taxable Value</th>
                    <th className="py-2 px-3 text-right">IGST</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/50">
                  {gstr3b.table_3_2.map((r, i) => (
                    <tr key={i}>
                      <td className="py-2 px-3 font-mono">
                        {r.placeOfSupply ? `${r.placeOfSupply} ${r.placeOfSupplyName || ""}` : "Missing"}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">{formatRupees(r.taxable)}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatRupees(r.igst)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* Table 4 & Table 6 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-main)]">
                4. Eligible ITC
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--bg-elevated)]/50 text-[10px] font-mono uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                    <th className="py-2 px-3">Details</th>
                    <th className="py-2 px-3 text-right">IGST</th>
                    <th className="py-2 px-3 text-right">CGST</th>
                    <th className="py-2 px-3 text-right">SGST</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/50">
                  {Object.entries(gstr3b.table_4).map(([k, r]) => (
                    <tr key={k}>
                      <td className="py-2 px-3">{r.label}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatRupees(r.igst)}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatRupees(r.cgst)}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatRupees(r.sgst)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3 text-xs">
              <div className="font-semibold text-[var(--text-main)]">
                6.1 Payment of Tax (Same-head + Indicative Cross-head Utilisation)
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                    <th className="py-1.5">Head</th>
                    <th className="py-1.5 text-right">Payable</th>
                    <th className="py-1.5 text-right">ITC</th>
                    <th className="py-1.5 text-right">Cash (Indicative)</th>
                    <th className="py-1.5 text-right">Carry Fwd</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/50 font-mono">
                  {(["igst", "cgst", "sgst"] as const).map((h) => (
                    <tr key={h}>
                      <td className="py-1.5 uppercase">{h}</td>
                      <td className="py-1.5 text-right">{formatRupees(gstr3b.table_6_payment[h].taxPayable)}</td>
                      <td className="py-1.5 text-right">{formatRupees(gstr3b.table_6_payment[h].itcAvailable)}</td>
                      <td className="py-1.5 text-right font-semibold">
                        {formatRupees(gstr3b.table_6_payment.indicative_utilisation.cashPayable[h])}
                      </td>
                      <td className="py-1.5 text-right text-emerald-600">
                        {formatRupees(gstr3b.table_6_payment.indicative_utilisation.carryForwardItc[h])}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-[11px] text-[var(--text-muted)]">
                {gstr3b.table_6_payment.indicative_utilisation.disclaimer}
              </p>
            </section>
          </div>

          {/* Reconciliation Panel */}
          {recon && (
            <section className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-main)]">
                  Ledger Reconciliation (Report vs Accounting Ledger)
                </span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded-[2px] ${
                    recon.matches ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-600"
                  }`}
                >
                  {recon.matches ? "Matched" : "Mismatch"}
                </span>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--bg-elevated)]/50 text-[10px] font-mono uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                    <th className="py-2 px-3">Head</th>
                    <th className="py-2 px-3 text-right">Report</th>
                    <th className="py-2 px-3 text-right">Ledger</th>
                    <th className="py-2 px-3 text-right">Difference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/50 font-mono">
                  {recon.rows.map((r) => (
                    <tr key={r.head}>
                      <td className="py-2 px-3 font-sans">{r.head}</td>
                      <td className="py-2 px-3 text-right">{formatRupees(r.report)}</td>
                      <td className="py-2 px-3 text-right">{formatRupees(r.ledger)}</td>
                      <td className={`py-2 px-3 text-right font-semibold ${r.matches ? "text-emerald-600" : "text-rose-600"}`}>
                        {formatRupees(r.difference)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {recon.manual_adjustments.length > 0 && (
                <div className="p-4 border-t border-[var(--border-subtle)] space-y-2 text-xs">
                  <div className="font-semibold text-[var(--text-main)]">
                    Manual Adjustments Touching GST Accounts ({recon.manual_adjustments.length})
                  </div>
                  {recon.manual_adjustments.map((m, idx) => (
                    <div key={idx} className="flex justify-between font-mono">
                      <Link href={`/accounting/journal/${m.entryId}`} className="text-[#6B5B7B] hover:underline">
                        #{m.entryNumber} ({m.entryDate}) · {m.accountName} · {m.narration}
                      </Link>
                      <span>
                        Dr {formatRupees(m.debit)} / Cr {formatRupees(m.credit)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      ) : tab === "purchase_register" && purchaseReg ? (
        <section className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--bg-elevated)]/60 text-[10px] font-mono uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <th className="py-2.5 px-3">Number</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Vendor</th>
                  <th className="py-2.5 px-3 text-right">Taxable</th>
                  <th className="py-2.5 px-3 text-right">IGST</th>
                  <th className="py-2.5 px-3 text-right">CGST</th>
                  <th className="py-2.5 px-3 text-right">SGST</th>
                  <th className="py-2.5 px-3 text-right">Eligible ITC</th>
                  <th className="py-2.5 px-3 text-right">Ineligible</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/50">
                {purchaseReg.rows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-6 px-3 text-center text-[var(--text-muted)]">
                      No bills or vendor credits in this period.
                    </td>
                  </tr>
                ) : (
                  purchaseReg.rows.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-3 font-mono">
                        <Link
                          href={
                            r.docType === "bill"
                              ? `/accounting/bills/${r.id}`
                              : `/accounting/vendor-credits/${r.id}`
                          }
                          className="text-[#6B5B7B] hover:underline font-medium"
                        >
                          {r.number}
                        </Link>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[var(--text-muted)]">{r.date}</td>
                      <td className="py-2.5 px-3">
                        <div>{r.vendorName || "—"}</div>
                        {r.vendorGstin && (
                          <div className="text-[10px] font-mono text-[var(--text-muted)]">{r.vendorGstin}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatRupees(r.taxable)}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatRupees(r.igst)}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatRupees(r.cgst)}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatRupees(r.sgst)}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-600">{formatRupees(r.eligibleItc)}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-amber-600">{formatRupees(r.ineligibleGst)}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold">{formatRupees(r.total)}</td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 font-mono font-bold text-xs">
                  <td colSpan={3} className="py-2.5 px-3">
                    Total ({purchaseReg.totals.count} docs)
                  </td>
                  <td className="py-2.5 px-3 text-right">{formatRupees(purchaseReg.totals.taxable)}</td>
                  <td className="py-2.5 px-3 text-right">{formatRupees(purchaseReg.totals.igst)}</td>
                  <td className="py-2.5 px-3 text-right">{formatRupees(purchaseReg.totals.cgst)}</td>
                  <td className="py-2.5 px-3 text-right">{formatRupees(purchaseReg.totals.sgst)}</td>
                  <td className="py-2.5 px-3 text-right text-emerald-600">{formatRupees(purchaseReg.totals.eligibleItc)}</td>
                  <td className="py-2.5 px-3 text-right text-amber-600">{formatRupees(purchaseReg.totals.ineligibleGst)}</td>
                  <td className="py-2.5 px-3 text-right">{formatRupees(purchaseReg.totals.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          {purchaseReg.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--border-subtle)] text-xs">
              <span className="font-mono text-[var(--text-muted)]">
                Page {purchaseReg.pagination.page} of {purchaseReg.pagination.totalPages}
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={prPage <= 1}
                  onClick={() => {
                    setLoading(true);
                    setPrPage((p) => Math.max(1, p - 1));
                  }}
                  className="p-1.5 border border-[var(--border-subtle)] rounded-[2px] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={prPage >= purchaseReg.pagination.totalPages}
                  onClick={() => {
                    setLoading(true);
                    setPrPage((p) => p + 1);
                  }}
                  className="p-1.5 border border-[var(--border-subtle)] rounded-[2px] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </section>
      ) : tab === "issues" && issues ? (
        <div className="space-y-4">
          {issues.groups.length === 0 ? (
            <div className="p-8 rounded-[2px] border border-emerald-500/30 bg-emerald-500/5 text-center text-xs text-emerald-700 dark:text-emerald-300">
              All checks passed for {from} to {to}.
            </div>
          ) : (
            issues.groups.map((g) => (
              <section
                key={g.code}
                className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--text-main)]">{g.title}</span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded-[2px] ${
                      g.severity === "error"
                        ? "bg-rose-500/10 text-rose-600"
                        : g.severity === "warning"
                          ? "bg-amber-500/15 text-amber-600"
                          : "bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                    }`}
                  >
                    {g.severity} · {g.count}
                  </span>
                </div>
                <div className="divide-y divide-[var(--border-subtle)]/50 text-xs">
                  {g.items.map((it, idx) => (
                    <div key={idx} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <Link href={it.href} className="font-mono font-semibold text-[#6B5B7B] hover:underline">
                          {it.docNumber || it.docType}
                        </Link>
                        {it.date && (
                          <span className="ml-2 font-mono text-[10px] text-[var(--text-muted)]">{it.date}</span>
                        )}
                        <div className="text-[var(--text-muted)] mt-0.5">{it.message}</div>
                      </div>
                      <Link
                        href={it.href}
                        className="px-2.5 py-1 text-[11px] rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] shrink-0"
                      >
                        Fix
                      </Link>
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      ) : null}
    </main>
  );
}
