"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, Download, RefreshCw } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { formatINR, round2 } from "@/components/accounting/format";
import {
  Gstr1View,
  Gstr3bView,
  TrialBalanceView,
  type Gstr1Data,
  type Gstr3bData,
  type TrialBalanceData,
} from "@/components/accounting/gst-reports-views";

type ReportView = "overview" | "gstr1" | "gstr3b" | "trial_balance";
type DatePreset = "fy" | "month" | "last_month" | "quarter" | "custom";

interface ReportSummary {
  range: { from: string; to: string };
  sales: {
    invoice_count: number;
    billed_total: number;
    collected_total: number;
    pending_total: number;
    cancelled_total: number;
  };
  payments: {
    received_total: number;
    paid_total: number;
    net: number;
  };
  expenses: {
    total: number;
    gst_total: number;
    by_category: Record<string, number>;
  };
  gst: {
    output_tax: number;
    input_tax: number;
    net_payable: number;
  };
  outstanding: Array<{
    contact_id: string;
    name: string;
    pending_total: number;
    invoice_count: number;
  }>;
}

interface InvoiceBucketRow {
  issue_date: string;
  status: string;
  total: number;
  amount_paid: number;
}

const PRESET_OPTIONS: { value: DatePreset; label: string }[] = [
  { value: "fy", label: "This Financial Year" },
  { value: "month", label: "This Month" },
  { value: "last_month", label: "Last Month" },
  { value: "quarter", label: "This Quarter" },
  { value: "custom", label: "Custom" },
];

function computePresetRange(
  preset: Exclude<DatePreset, "custom">,
  fyStartMonth = 4
): { from: string; to: string } {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1;
  const todayIso = now.toISOString().slice(0, 10);

  if (preset === "fy") {
    const fyYear = m >= fyStartMonth ? y : y - 1;
    return {
      from: `${fyYear}-${String(fyStartMonth).padStart(2, "0")}-01`,
      to: todayIso,
    };
  }
  if (preset === "month") {
    return {
      from: `${y}-${String(m).padStart(2, "0")}-01`,
      to: todayIso,
    };
  }
  if (preset === "last_month") {
    const prevEnd = new Date(Date.UTC(y, m - 1, 0));
    const py = prevEnd.getUTCFullYear();
    const pm = prevEnd.getUTCMonth() + 1;
    return {
      from: `${py}-${String(pm).padStart(2, "0")}-01`,
      to: prevEnd.toISOString().slice(0, 10),
    };
  }
  // This Quarter (calendar quarter)
  const qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
  return {
    from: `${y}-${String(qStartMonth).padStart(2, "0")}-01`,
    to: todayIso,
  };
}

function formatMonthShort(ym: string): string {
  const [y, m] = ym.split("-");
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, 1));
  return date.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
}

function csvCell(val: string | number): string {
  const s = String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function ReportsManager() {
  const router = useRouter();
  const toast = useToast();

  const [fyStartMonth, setFyStartMonth] = useState(4);
  const [activeView, setActiveView] = useState<ReportView>("overview");
  const [preset, setPreset] = useState<DatePreset>("fy");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [asofDate, setAsofDate] = useState("");

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [invoices, setInvoices] = useState<InvoiceBucketRow[]>([]);
  const [gstr1Data, setGstr1Data] = useState<Gstr1Data | null>(null);
  const [gstr3bData, setGstr3bData] = useState<Gstr3bData | null>(null);
  const [trialBalanceData, setTrialBalanceData] =
    useState<TrialBalanceData | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Load financial year start month from settings once and initialize range client-side
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/accounting/settings", { signal: controller.signal })
      .then((r) => r.json())
      .then((data) => {
        const m =
          data?.success && data.settings?.financial_year_start_month
            ? Number(data.settings.financial_year_start_month)
            : 4;
        setFyStartMonth(m);
        const fyRange = computePresetRange("fy", m);
        setFromDate(fyRange.from);
        setToDate(fyRange.to);
        setAsofDate(fyRange.to);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        const fyRange = computePresetRange("fy", 4);
        setFromDate(fyRange.from);
        setToDate(fyRange.to);
        setAsofDate(fyRange.to);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!fromDate || !toDate) return;
    const controller = new AbortController();
    const qs = new URLSearchParams({ from: fromDate, to: toDate });

    if (activeView === "overview") {
      const invQs = new URLSearchParams({ limit: "100", from: fromDate, to: toDate });
      Promise.all([
        fetch(`/api/accounting/reports/summary?${qs.toString()}`, {
          signal: controller.signal,
        }),
        fetch(`/api/accounting/invoices?${invQs.toString()}`, {
          signal: controller.signal,
        }),
      ])
        .then(async ([sumRes, invRes]) => {
          if (sumRes.status === 401 || invRes.status === 401) {
            router.push("/login?callbackUrl=/accounting/reports");
            return;
          }
          const [sumData, invData] = await Promise.all([
            sumRes.json(),
            invRes.json(),
          ]);
          if (!sumRes.ok || !sumData?.success) {
            const msg = sumData?.error || "Failed to load report summary";
            setErrorMsg(msg);
            toast.show({ title: msg, variant: "error" });
            return;
          }
          setErrorMsg(null);
          setSummary(sumData as ReportSummary);
          setInvoices(
            invData?.success ? ((invData.invoices || []) as InvoiceBucketRow[]) : []
          );
        })
        .catch((err) => {
          if ((err as { name?: string })?.name === "AbortError") return;
          setErrorMsg("Unable to reach server");
          toast.show({ title: "Unable to reach server", variant: "error" });
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    } else if (activeView === "gstr1") {
      fetch(`/api/accounting/reports/gstr1?${qs.toString()}`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          if (res.status === 401) {
            router.push("/login?callbackUrl=/accounting/reports");
            return;
          }
          const data = await res.json();
          if (!res.ok || !data?.success) {
            const msg = data?.error || "Failed to load GSTR-1 report";
            setErrorMsg(msg);
            toast.show({ title: msg, variant: "error" });
            return;
          }
          setErrorMsg(null);
          setGstr1Data(data as Gstr1Data);
        })
        .catch((err) => {
          if ((err as { name?: string })?.name === "AbortError") return;
          setErrorMsg("Unable to reach server");
          toast.show({ title: "Unable to reach server", variant: "error" });
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    } else if (activeView === "gstr3b") {
      fetch(`/api/accounting/reports/gstr3b?${qs.toString()}`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          if (res.status === 401) {
            router.push("/login?callbackUrl=/accounting/reports");
            return;
          }
          const data = await res.json();
          if (!res.ok || !data?.success) {
            const msg = data?.error || "Failed to load GSTR-3B report";
            setErrorMsg(msg);
            toast.show({ title: msg, variant: "error" });
            return;
          }
          setErrorMsg(null);
          setGstr3bData(data as Gstr3bData);
        })
        .catch((err) => {
          if ((err as { name?: string })?.name === "AbortError") return;
          setErrorMsg("Unable to reach server");
          toast.show({ title: "Unable to reach server", variant: "error" });
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    } else {
      const tbQs = new URLSearchParams();
      if (asofDate) tbQs.set("asof", asofDate);
      fetch(`/api/accounting/reports/trial-balance?${tbQs.toString()}`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          if (res.status === 401) {
            router.push("/login?callbackUrl=/accounting/reports");
            return;
          }
          const data = await res.json();
          if (!res.ok || !data?.success) {
            const msg = data?.error || "Failed to load trial balance";
            setErrorMsg(msg);
            toast.show({ title: msg, variant: "error" });
            return;
          }
          setErrorMsg(null);
          setTrialBalanceData(data as TrialBalanceData);
        })
        .catch((err) => {
          if ((err as { name?: string })?.name === "AbortError") return;
          setErrorMsg("Unable to reach server");
          toast.show({ title: "Unable to reach server", variant: "error" });
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }

    return () => controller.abort();
  }, [activeView, fromDate, toDate, asofDate, reloadTick, router, toast]);

  const handlePresetChange = (next: DatePreset) => {
    setPreset(next);
    if (next !== "custom") {
      const r = computePresetRange(next, fyStartMonth);
      setLoading(true);
      setFromDate(r.from);
      setToDate(r.to);
    }
  };

  const handleRetry = useCallback(() => {
    setLoading(true);
    setErrorMsg(null);
    setReloadTick((t) => t + 1);
  }, []);

  // Build up to 6 monthly buckets for Sales vs Collections
  const monthlyBuckets = useMemo(() => {
    if (!fromDate || !toDate) {
      return { buckets: [], maxVal: 0 };
    }
    const startYm = fromDate.slice(0, 7);
    const endYm = toDate.slice(0, 7);

    const months: string[] = [];
    let [cy, cm] = startYm.split("-").map(Number);
    const [ey, em] = endYm.split("-").map(Number);

    let guard = 0;
    while ((cy < ey || (cy === ey && cm <= em)) && guard < 36) {
      months.push(`${cy}-${String(cm).padStart(2, "0")}`);
      cm += 1;
      if (cm > 12) {
        cm = 1;
        cy += 1;
      }
      guard += 1;
    }

    const displayMonths = months.slice(-6);
    const map = new Map<string, { billed: number; collected: number }>();
    for (const ym of displayMonths) {
      map.set(ym, { billed: 0, collected: 0 });
    }

    for (const inv of invoices) {
      if (
        inv.status !== "sent" &&
        inv.status !== "partially_paid" &&
        inv.status !== "paid"
      ) {
        continue;
      }
      const ym = inv.issue_date.slice(0, 7);
      const bucket = map.get(ym);
      if (bucket) {
        bucket.billed = round2(bucket.billed + inv.total);
        bucket.collected = round2(bucket.collected + inv.amount_paid);
      }
    }

    const result = displayMonths.map((ym) => ({
      ym,
      label: formatMonthShort(ym),
      billed: map.get(ym)?.billed ?? 0,
      collected: map.get(ym)?.collected ?? 0,
    }));

    const maxVal = result.reduce(
      (m, r) => Math.max(m, r.billed, r.collected),
      0
    );

    return { buckets: result, maxVal };
  }, [invoices, fromDate, toDate]);

  const expenseCategories = useMemo(() => {
    if (!summary) return { rows: [] as Array<{ category: string; amount: number }>, max: 0 };
    const rows = Object.entries(summary.expenses.by_category)
      .filter(([, amount]) => amount > 0)
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
    const max = rows.reduce((m, r) => Math.max(m, r.amount), 0);
    return { rows, max };
  }, [summary]);

  const downloadCsv = (lines: string[], filename: string) => {
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    if (activeView === "gstr1" && gstr1Data) {
      const lines: string[] = [];
      lines.push(
        ["GSTR-1 Outward Supplies", `${gstr1Data.range.from} to ${gstr1Data.range.to}`]
          .map(csvCell)
          .join(",")
      );
      lines.push("");
      lines.push(
        ["Rate %", "Taxable Value", "IGST", "CGST", "SGST", "Total Tax", "Invoices"]
          .map(csvCell)
          .join(",")
      );
      for (const r of gstr1Data.summary_by_rate) {
        lines.push(
          [r.gst_rate, r.taxable_value, r.igst_amount, r.cgst_amount, r.sgst_amount, r.total_tax, r.invoice_count]
            .map(csvCell)
            .join(",")
        );
      }
      lines.push(
        [
          "TOTAL",
          gstr1Data.totals.taxable_value,
          gstr1Data.totals.igst,
          gstr1Data.totals.cgst,
          gstr1Data.totals.sgst,
          gstr1Data.totals.total_tax,
          gstr1Data.totals.invoice_count,
        ]
          .map(csvCell)
          .join(",")
      );
      lines.push("");
      lines.push(["B2B / B2C Invoices", "Invoice #", "Date", "Customer", "GSTIN", "Taxable", "Tax", "Total"].map(csvCell).join(","));
      for (const row of gstr1Data.b2b) {
        lines.push(["B2B", row.invoice_number, row.issue_date, row.customer_name, row.customer_gstin || "", row.taxable_value, row.tax_amount, row.total].map(csvCell).join(","));
      }
      for (const row of gstr1Data.b2c) {
        lines.push(["B2C", row.invoice_number, row.issue_date, row.customer_name, "", row.taxable_value, row.tax_amount, row.total].map(csvCell).join(","));
      }
      downloadCsv(lines, `gluuu-gstr1-${gstr1Data.range.from}-${gstr1Data.range.to}.csv`);
      toast.show({ title: "GSTR-1 CSV exported", variant: "success" });
      return;
    }

    if (activeView === "gstr3b" && gstr3bData) {
      const lines: string[] = [];
      lines.push(
        ["GSTR-3B Summary", `${gstr3bData.range.from} to ${gstr3bData.range.to}`]
          .map(csvCell)
          .join(",")
      );
      lines.push("");
      lines.push(["3.1 Outward Taxable Supplies", "Amount"].map(csvCell).join(","));
      lines.push(["Taxable Value", gstr3bData.outward.taxable_value].map(csvCell).join(","));
      lines.push(["Nil / Exempt", gstr3bData.outward.nil_exempt].map(csvCell).join(","));
      lines.push(["IGST", gstr3bData.outward.igst].map(csvCell).join(","));
      lines.push(["CGST", gstr3bData.outward.cgst].map(csvCell).join(","));
      lines.push(["SGST", gstr3bData.outward.sgst].map(csvCell).join(","));
      lines.push(["Total Tax", gstr3bData.outward.total_tax].map(csvCell).join(","));
      lines.push(["Total Outward", gstr3bData.outward.total].map(csvCell).join(","));
      lines.push("");
      lines.push(["4. Eligible ITC Category", "GST Amount"].map(csvCell).join(","));
      for (const [cat, amt] of Object.entries(gstr3bData.itc.by_category)) {
        lines.push([cat.toUpperCase(), amt].map(csvCell).join(","));
      }
      lines.push(["Total ITC", gstr3bData.itc.total].map(csvCell).join(","));
      lines.push(["Net GST Payable", gstr3bData.net_payable].map(csvCell).join(","));
      downloadCsv(lines, `gluuu-gstr3b-${gstr3bData.range.from}-${gstr3bData.range.to}.csv`);
      toast.show({ title: "GSTR-3B CSV exported", variant: "success" });
      return;
    }

    if (activeView === "trial_balance" && trialBalanceData) {
      const lines: string[] = [];
      lines.push(["Trial Balance", `As of ${trialBalanceData.asof}`].map(csvCell).join(","));
      lines.push("");
      lines.push(["Account", "Debit", "Credit"].map(csvCell).join(","));
      for (const r of trialBalanceData.rows) {
        lines.push([r.account, r.debit, r.credit].map(csvCell).join(","));
      }
      lines.push(["TOTAL", trialBalanceData.totals.debit, trialBalanceData.totals.credit].map(csvCell).join(","));
      lines.push(["Difference", trialBalanceData.difference, trialBalanceData.balanced ? "Balanced" : "Unbalanced"].map(csvCell).join(","));
      downloadCsv(lines, `gluuu-trial-balance-${trialBalanceData.asof}.csv`);
      toast.show({ title: "Trial Balance CSV exported", variant: "success" });
      return;
    }

    if (!summary) return;
    const lines: string[] = [];
    lines.push(["Gluuu Accounting Report", `${summary.range.from} to ${summary.range.to}`].map(csvCell).join(","));
    lines.push("");
    lines.push(["Summary Metric", "Value"].map(csvCell).join(","));
    lines.push(["Total Billed", summary.sales.billed_total].map(csvCell).join(","));
    lines.push(["Collected", summary.sales.collected_total].map(csvCell).join(","));
    lines.push(["Pending / Outstanding", summary.sales.pending_total].map(csvCell).join(","));
    lines.push(["Net Cashflow", summary.payments.net].map(csvCell).join(","));
    lines.push(["Billable Invoices", summary.sales.invoice_count].map(csvCell).join(","));
    lines.push("");
    lines.push(["GST Summary", "Amount"].map(csvCell).join(","));
    lines.push(["Output Tax", summary.gst.output_tax].map(csvCell).join(","));
    lines.push(["Input Tax", summary.gst.input_tax].map(csvCell).join(","));
    lines.push(["Net GST Payable", summary.gst.net_payable].map(csvCell).join(","));
    lines.push("");
    lines.push(["Expense Category", "Amount"].map(csvCell).join(","));
    for (const [cat, amt] of Object.entries(summary.expenses.by_category)) {
      lines.push([cat.toUpperCase(), amt].map(csvCell).join(","));
    }
    lines.push(["Total Expenses", summary.expenses.total].map(csvCell).join(","));
    lines.push("");
    lines.push(["Outstanding Customer", "Open Invoices", "Pending Amount"].map(csvCell).join(","));
    for (const row of summary.outstanding) {
      lines.push([row.name, row.invoice_count, row.pending_total].map(csvCell).join(","));
    }

    const today = new Date().toISOString().slice(0, 10);
    downloadCsv(lines, `gluuu-report-${today}.csv`);
    toast.show({ title: "Report CSV exported", variant: "success" });
  };

  const exportDisabled =
    loading ||
    (activeView === "overview" && !summary) ||
    (activeView === "gstr1" && !gstr1Data) ||
    (activeView === "gstr3b" && !gstr3bData) ||
    (activeView === "trial_balance" && !trialBalanceData);

  const exportLabel =
    activeView === "gstr1"
      ? "Export GSTR-1 CSV"
      : activeView === "gstr3b"
      ? "Export GSTR-3B CSV"
      : "Export CSV";

  return (
    <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
            Reports
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Financial overview, sales vs collections, GST summary, and customer balances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeView === "trial_balance" ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--text-muted)]">As of</span>
              <input
                type="date"
                aria-label="As of date"
                value={asofDate}
                onChange={(e) => {
                  setLoading(true);
                  setAsofDate(e.target.value);
                }}
                className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[40px]"
              />
            </div>
          ) : (
            <>
              <div className="w-44">
                <AccountingSelect
                  ariaLabel="Date range preset"
                  value={preset}
                  options={PRESET_OPTIONS}
                  onChange={handlePresetChange}
                />
              </div>

              <input
                type="date"
                aria-label="From date"
                value={fromDate}
                onChange={(e) => {
                  setPreset("custom");
                  setLoading(true);
                  setFromDate(e.target.value);
                }}
                className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[40px]"
              />
              <span className="text-xs text-[var(--text-muted)]">to</span>
              <input
                type="date"
                aria-label="To date"
                value={toDate}
                onChange={(e) => {
                  setPreset("custom");
                  setLoading(true);
                  setToDate(e.target.value);
                }}
                className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[40px]"
              />
            </>
          )}

          <button
            type="button"
            disabled={exportDisabled}
            onClick={handleExportCsv}
            className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 min-h-[40px]"
          >
            <Download className="w-4 h-4" />
            <span>{exportLabel}</span>
          </button>
        </div>
      </div>

      {/* Segmented View Switcher: Overview | GSTR-1 | GSTR-3B */}
      <div>
        <div className="inline-flex p-0.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "gstr1", label: "GSTR-1" },
              { id: "gstr3b", label: "GSTR-3B" },
              { id: "trial_balance", label: "Trial Balance" },
            ] as const
          ).map((tab) => {
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (active) return;
                  setLoading(true);
                  setErrorMsg(null);
                  setActiveView(tab.id);
                }}
                className={`px-3 py-1.5 text-xs rounded-[2px] transition-all duration-150 cursor-pointer min-h-[34px] ${
                  active
                    ? "bg-[#6B5B7B] text-white shadow-xs font-semibold"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)] font-medium"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse"
              />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="h-64 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
            <div className="h-64 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
          </div>
        </div>
      ) : errorMsg ||
        (activeView === "overview" && !summary) ||
        (activeView === "gstr1" && !gstr1Data) ||
        (activeView === "gstr3b" && !gstr3bData) ||
        (activeView === "trial_balance" && !trialBalanceData) ? (
        <div className="p-8 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-3">
          <p className="text-sm font-semibold text-[var(--text-main)]">
            {errorMsg || "Unable to load report"}
          </p>
          <button
            type="button"
            onClick={handleRetry}
            className="px-4 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : activeView === "gstr1" && gstr1Data ? (
        <Gstr1View data={gstr1Data} />
      ) : activeView === "gstr3b" && gstr3bData ? (
        <Gstr3bView data={gstr3bData} />
      ) : activeView === "trial_balance" && trialBalanceData ? (
        <TrialBalanceView data={trialBalanceData} />
      ) : summary ? (
        <>
          {/* 1. Top 4 Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Total Billed
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono text-emerald-600">
                {formatINR(summary.sales.billed_total)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--text-muted)] font-mono">
                {summary.sales.invoice_count} invoices
              </div>
            </div>

            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Collected
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono text-[#6B5B7B]">
                {formatINR(summary.sales.collected_total)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--text-muted)] font-mono">
                On {summary.sales.invoice_count} invoices
              </div>
            </div>

            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Pending / Outstanding
              </div>
              <div
                className={`mt-1.5 text-xl font-bold font-mono ${
                  summary.sales.pending_total > 0
                    ? "text-rose-600"
                    : "text-[var(--text-main)]"
                }`}
              >
                {formatINR(summary.sales.pending_total)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--text-muted)] font-mono">
                {summary.outstanding.length} customers with dues
              </div>
            </div>

            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Net Cashflow
              </div>
              <div
                className={`mt-1.5 text-xl font-bold font-mono ${
                  summary.payments.net >= 0
                    ? "text-emerald-600"
                    : "text-rose-600"
                }`}
              >
                {formatINR(summary.payments.net)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--text-muted)] font-mono">
                Received {formatINR(summary.payments.received_total)}
              </div>
            </div>
          </div>

          {/* 2. Second Row: Sales vs Collections Chart + GST Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Sales vs Collections mini bar chart */}
            <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#6B5B7B]" />
                  <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Sales vs Collections
                  </h2>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-[1px] bg-[#6B5B7B]" />
                    Billed
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-[1px] bg-[#F2C14E]" />
                    Collected
                  </span>
                </div>
              </div>

              {monthlyBuckets.buckets.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-12 text-center">
                  No months in selected range.
                </p>
              ) : (
                <div className="h-44 pt-4 flex items-end justify-around gap-3 border-b border-[var(--border-subtle)] pb-2">
                  {monthlyBuckets.buckets.map((b) => {
                    const billedPct =
                      monthlyBuckets.maxVal > 0
                        ? Math.max(
                            b.billed > 0 ? 4 : 0,
                            Math.round((b.billed / monthlyBuckets.maxVal) * 100)
                          )
                        : 0;
                    const collectedPct =
                      monthlyBuckets.maxVal > 0
                        ? Math.max(
                            b.collected > 0 ? 4 : 0,
                            Math.round(
                              (b.collected / monthlyBuckets.maxVal) * 100
                            )
                          )
                        : 0;

                    return (
                      <div
                        key={b.ym}
                        className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
                      >
                        <div className="w-full flex items-end justify-center gap-1.5 h-32">
                          <div
                            title={`${b.label} Billed: ${formatINR(b.billed)}`}
                            style={{ height: `${billedPct}%` }}
                            className="w-3.5 bg-[#6B5B7B] rounded-t-[2px] transition-[height] duration-300 ease-out motion-reduce:transition-none"
                          />
                          <div
                            title={`${b.label} Collected: ${formatINR(b.collected)}`}
                            style={{ height: `${collectedPct}%` }}
                            className="w-3.5 bg-[#F2C14E] rounded-t-[2px] transition-[height] duration-300 ease-out motion-reduce:transition-none"
                          />
                        </div>
                        <span className="text-[10px] font-mono text-[var(--text-muted)]">
                          {b.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* GST Summary Card */}
            <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  GST Summary
                </h2>

                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">
                      Output Tax (GST collected on sales)
                    </span>
                    <span className="font-mono font-medium text-[var(--text-main)]">
                      {formatINR(summary.gst.output_tax)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">
                      Input Tax (GST on expenses)
                    </span>
                    <span className="font-mono font-medium text-emerald-600">
                      -{formatINR(summary.gst.input_tax)}
                    </span>
                  </div>

                  <div className="pt-3 border-t border-[var(--border-subtle)] flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-[var(--text-main)]">
                      {summary.gst.net_payable < 0
                        ? "GST Credit"
                        : "Net GST Payable"}
                    </span>
                    <span
                      className={`text-lg font-bold font-mono ${
                        summary.gst.net_payable < 0
                          ? "text-emerald-600"
                          : "text-[var(--text-main)]"
                      }`}
                    >
                      {formatINR(Math.abs(summary.gst.net_payable))}
                    </span>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-[var(--text-muted)] pt-2 border-t border-[var(--border-subtle)]">
                Approximate — verify with your CA before filing.
              </p>
            </section>
          </div>

          {/* 3. Expenses by Category + Top Outstanding Customers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Expenses by Category */}
            <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Expenses by Category
              </h2>

              {expenseCategories.rows.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                  No expenses recorded in this range.
                </p>
              ) : (
                <div className="space-y-3">
                  {expenseCategories.rows.map((row) => {
                    const widthPct =
                      expenseCategories.max > 0
                        ? Math.max(
                            4,
                            Math.round(
                              (row.amount / expenseCategories.max) * 100
                            )
                          )
                        : 0;
                    return (
                      <div key={row.category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[10px] uppercase font-mono text-[var(--text-muted)] font-semibold">
                            {row.category}
                          </span>
                          <span className="font-mono text-[var(--text-main)]">
                            {formatINR(row.amount)}
                          </span>
                        </div>
                        <div className="w-full h-2 bg-[var(--bg-elevated)] rounded-[2px] overflow-hidden">
                          <div
                            style={{ width: `${widthPct}%` }}
                            className="h-full bg-[#6B5B7B]/70 rounded-[2px] transition-[width] duration-300 ease-out motion-reduce:transition-none"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-main)]">
                  Total Expenses
                </span>
                <span className="font-mono font-bold text-rose-600">
                  {formatINR(summary.expenses.total)}
                </span>
              </div>
            </section>

            {/* Top Outstanding Customers */}
            <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Top Outstanding Customers
              </h2>

              {summary.outstanding.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                  No outstanding payments.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase text-[10px]">
                        <th className="py-2 pr-3">Customer</th>
                        <th className="py-2 px-3 text-right">Open Invoices</th>
                        <th className="py-2 pl-3 text-right">Pending Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {summary.outstanding.map((row) => (
                        <tr key={row.contact_id}>
                          <td className="py-2.5 pr-3 font-medium">
                            <Link
                              href="/accounting/customers"
                              className="text-[#6B5B7B] hover:underline"
                            >
                              {row.name}
                            </Link>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-[var(--text-muted)]">
                            {row.invoice_count}
                          </td>
                          <td className="py-2.5 pl-3 text-right font-mono font-semibold text-rose-600">
                            {formatINR(row.pending_total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      ) : null}
    </main>
  );
}
