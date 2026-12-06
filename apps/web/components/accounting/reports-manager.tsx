"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, RefreshCw, Wallet } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import {
  Gstr1View,
  Gstr3bView,
  type Gstr1Data,
  type Gstr3bData,
} from "@/components/accounting/gst-reports-views";
import { TrialBalanceView } from "@/components/accounting/trial-balance-view";
import type {
  DashboardSummaryResult,
  TrialBalanceResult,
} from "@/lib/accounting/reports";

type ReportView = "overview" | "gstr1" | "gstr3b" | "trial_balance";
type DatePreset = "fy" | "month" | "last_month" | "quarter" | "custom";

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
    const endDt = new Date(Date.UTC(fyYear + 1, fyStartMonth - 1, 0));
    return {
      from: `${fyYear}-${String(fyStartMonth).padStart(2, "0")}-01`,
      to: endDt.toISOString().slice(0, 10),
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
  const qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
  return {
    from: `${y}-${String(qStartMonth).padStart(2, "0")}-01`,
    to: todayIso,
  };
}

function formatRupees(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return `₹${val}`;
  const neg = num < 0;
  const formatted = Math.abs(num).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${neg ? "-" : ""}₹${formatted}`;
}

function csvCell(val: string | number): string {
  const s = String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadCsv(lines: string[], filename: string) {
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportsManager() {
  const router = useRouter();
  const toast = useToast();

  const [activeView, setActiveView] = useState<ReportView>("overview");
  const [fyStartMonth, setFyStartMonth] = useState(4);
  const [preset, setPreset] = useState<DatePreset>("fy");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [asofDate, setAsofDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [tbFromDate, setTbFromDate] = useState<string>("");

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [summary, setSummary] = useState<DashboardSummaryResult | null>(null);
  const [gstr1Data, setGstr1Data] = useState<Gstr1Data | null>(null);
  const [gstr3bData, setGstr3bData] = useState<Gstr3bData | null>(null);
  const [trialBalanceData, setTrialBalanceData] =
    useState<TrialBalanceResult | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/accounting/settings", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const startMonth =
          Number(data?.settings?.financial_year_start_month) || 4;
        setFyStartMonth(startMonth);
        const fyRange = computePresetRange("fy", startMonth);
        setFromDate(fyRange.from);
        setToDate(fyRange.to);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        const fyRange = computePresetRange("fy", 4);
        setFromDate(fyRange.from);
        setToDate(fyRange.to);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!fromDate || !toDate) return;
    const controller = new AbortController();
    const qs = new URLSearchParams({ from: fromDate, to: toDate });

    if (activeView === "overview") {
      fetch(`/api/accounting/reports/summary?${qs.toString()}`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          if (res.status === 401) {
            router.push("/login?callbackUrl=/accounting/reports");
            return;
          }
          const data = await res.json();
          if (!res.ok || !data?.success) {
            const msg = data?.error || "Failed to load dashboard summary";
            setErrorMsg(msg);
            toast.show({ title: msg, variant: "error" });
            return;
          }
          setErrorMsg(null);
          setSummary(data as DashboardSummaryResult);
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
      if (asofDate) tbQs.set("asOf", asofDate);
      if (tbFromDate) tbQs.set("from", tbFromDate);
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
          setTrialBalanceData(data as TrialBalanceResult);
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
  }, [activeView, fromDate, toDate, asofDate, tbFromDate, reloadTick, router, toast]);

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

  const handleExportCsv = () => {
    if (activeView === "gstr1" && gstr1Data) {
      const lines: string[] = [];
      lines.push(
        ["GSTR-1 Summary", `${gstr1Data.range.from} to ${gstr1Data.range.to}`]
          .map(csvCell)
          .join(",")
      );
      lines.push("");
      lines.push(
        ["GST Rate (%)", "Invoices", "Taxable Value", "IGST", "CGST", "SGST", "Total Tax"]
          .map(csvCell)
          .join(",")
      );
      for (const r of gstr1Data.summary_by_rate) {
        lines.push(
          [r.gst_rate, r.invoice_count, r.taxable_value, r.igst_amount, r.cgst_amount, r.sgst_amount, r.total_tax]
            .map(csvCell)
            .join(",")
        );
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
      lines.push(["Outward Taxable Value", gstr3bData.outward.taxable_value].map(csvCell).join(","));
      lines.push(["Total Tax", gstr3bData.outward.total_tax].map(csvCell).join(","));
      lines.push(["Net GST Payable", gstr3bData.net_payable].map(csvCell).join(","));
      downloadCsv(lines, `gluuu-gstr3b-${gstr3bData.range.from}-${gstr3bData.range.to}.csv`);
      toast.show({ title: "GSTR-3B CSV exported", variant: "success" });
      return;
    }

    if (!summary) return;
    const lines: string[] = [];
    lines.push(
      ["Gluuu Accounting Summary", `${summary.period.from} to ${summary.period.to}`]
        .map(csvCell)
        .join(",")
    );
    lines.push("");
    lines.push(["Metric", "Amount (INR)"].map(csvCell).join(","));
    lines.push(["Money Received", summary.received].map(csvCell).join(","));
    lines.push(["Money Paid", summary.paid].map(csvCell).join(","));
    lines.push(["Sales Total", summary.salesTotal].map(csvCell).join(","));
    lines.push(["Expense Total", summary.expenseTotal].map(csvCell).join(","));
    lines.push(["Total Receivable", summary.totalReceivable].map(csvCell).join(","));
    lines.push(["Total Payable", summary.totalPayable].map(csvCell).join(","));
    lines.push(["Cash & Bank Total", summary.cashAndBankTotal].map(csvCell).join(","));
    lines.push("");
    lines.push(["Cash & Bank Account", "Balance (INR)"].map(csvCell).join(","));
    for (const acc of summary.cashAndBankAccounts) {
      lines.push([`${acc.code} ${acc.name}`, acc.balance].map(csvCell).join(","));
    }
    lines.push("");
    lines.push(["Top Pending Customers", "Receivable (INR)"].map(csvCell).join(","));
    for (const party of summary.topReceivableParties) {
      lines.push([party.contactName, party.balance].map(csvCell).join(","));
    }
    downloadCsv(lines, `gluuu-summary-${summary.period.from}-${summary.period.to}.csv`);
    toast.show({ title: "Summary CSV exported", variant: "success" });
  };

  const exportDisabled =
    loading ||
    (activeView === "overview" && !summary) ||
    (activeView === "gstr1" && !gstr1Data) ||
    (activeView === "gstr3b" && !gstr3bData);

  return (
    <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
            Reports
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Ledger-derived financial summary, cash &amp; bank balances, receivables, and trial balance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeView === "trial_balance" ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-[var(--text-muted)]">From (optional)</span>
              <input
                type="date"
                aria-label="Trial balance from date"
                value={tbFromDate}
                onChange={(e) => {
                  setLoading(true);
                  setTbFromDate(e.target.value);
                }}
                className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[40px]"
              />
              {tbFromDate && (
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setTbFromDate("");
                  }}
                  className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] text-[var(--text-muted)] cursor-pointer"
                >
                  Clear
                </button>
              )}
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
              <div className="w-48">
                <AccountingSelect
                  ariaLabel="Date preset"
                  value={preset}
                  onChange={handlePresetChange}
                  options={PRESET_OPTIONS}
                />
              </div>

              {preset === "custom" && (
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    aria-label="From date"
                    value={fromDate}
                    onChange={(e) => {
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
                      setLoading(true);
                      setToDate(e.target.value);
                    }}
                    className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[40px]"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={exportDisabled}
                className="px-3.5 py-2 text-xs font-semibold rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer min-h-[40px]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {activeView === "gstr1"
                    ? "Export GSTR-1 CSV"
                    : activeView === "gstr3b"
                      ? "Export GSTR-3B CSV"
                      : "Export CSV"}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Report View Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "trial_balance", label: "Trial Balance" },
              { id: "gstr1", label: "GSTR-1" },
              { id: "gstr3b", label: "GSTR-3B" },
            ] as { id: ReportView; label: string }[]
          ).map((tab) => {
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (activeView === tab.id) return;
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
          {/* 1. Primary Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Money Received
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono text-emerald-600">
                {formatRupees(summary.received)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--text-muted)] font-mono">
                {summary.period.from} → {summary.period.to}
              </div>
            </div>

            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Money Paid
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono text-rose-600">
                {formatRupees(summary.paid)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--text-muted)] font-mono">
                Expenses &amp; vendor payments
              </div>
            </div>

            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Sales Total
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono text-[#6B5B7B]">
                {formatRupees(summary.salesTotal)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--text-muted)] font-mono">
                Income accounts in period
              </div>
            </div>

            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Expense Total
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono text-[var(--text-main)]">
                {formatRupees(summary.expenseTotal)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--text-muted)] font-mono">
                Expense accounts in period
              </div>
            </div>
          </div>

          {/* 2. Receivable, Payable, Cash & Bank Totals */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Total Receivable
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono text-[var(--text-main)]">
                {formatRupees(summary.totalReceivable)}
              </div>
              <Link
                href={`/accounting/accounts/${summary.receivableAccountId}/ledger`}
                className="mt-1 inline-block text-[11px] text-[#6B5B7B] hover:underline"
              >
                View Receivable Ledger →
              </Link>
            </div>

            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Total Payable
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono text-[var(--text-main)]">
                {formatRupees(summary.totalPayable)}
              </div>
              <Link
                href={`/accounting/accounts/${summary.payableAccountId}/ledger`}
                className="mt-1 inline-block text-[11px] text-[#6B5B7B] hover:underline"
              >
                View Payable Ledger →
              </Link>
            </div>

            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Cash &amp; Bank Total
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono text-emerald-600">
                {formatRupees(summary.cashAndBankTotal)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--text-muted)] font-mono">
                As of {summary.asof}
              </div>
            </div>
          </div>

          {/* 3. Cash & Bank Breakdown + Top Pending Customers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#6B5B7B]" />
                  <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Cash &amp; Bank Balances
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-[var(--text-muted)]">
                  As of {summary.asof}
                </span>
              </div>

              {summary.cashAndBankAccounts.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                  No active cash or bank accounts found.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)] text-xs">
                  {summary.cashAndBankAccounts.map((acc) => (
                    <div
                      key={acc.accountId}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <Link
                        href={`/accounting/accounts/${acc.accountId}/ledger`}
                        className="text-[#6B5B7B] font-medium hover:underline"
                      >
                        <span className="font-mono text-[var(--text-muted)] mr-2">
                          {acc.code}
                        </span>
                        {acc.name}
                      </Link>
                      <span className="font-mono font-semibold text-[var(--text-main)]">
                        {formatRupees(acc.balance)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Top Pending Customers
                </h2>
                <span className="text-[11px] font-mono text-[var(--text-muted)]">
                  Top 10 Receivables
                </span>
              </div>

              {summary.topReceivableParties.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                  No pending customer receivables.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase text-[10px]">
                        <th className="py-2 pr-3">Customer</th>
                        <th className="py-2 pl-3 text-right">Receivable</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {summary.topReceivableParties.map((party) => {
                        const href = party.contactId
                          ? `/accounting/accounts/${summary.receivableAccountId}/ledger?contactId=${encodeURIComponent(party.contactId)}`
                          : `/accounting/accounts/${summary.receivableAccountId}/ledger`;
                        return (
                          <tr key={party.contactId || "unassigned"}>
                            <td className="py-2.5 pr-3 font-medium">
                              <Link
                                href={href}
                                className="text-[#6B5B7B] hover:underline"
                              >
                                {party.contactName}
                              </Link>
                            </td>
                            <td className="py-2.5 pl-3 text-right font-mono font-semibold text-[var(--text-main)]">
                              {formatRupees(party.balance)}
                            </td>
                          </tr>
                        );
                      })}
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
