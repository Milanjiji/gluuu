"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, RefreshCw, Wallet } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { AgingView } from "@/components/accounting/aging-view";
import { DeadStockView } from "@/components/accounting/dead-stock-view";
import { TrialBalanceView } from "@/components/accounting/trial-balance-view";
import { InventoryValuationView } from "@/components/accounting/inventory-valuation-view";
import { ProfitAndLossView } from "@/components/accounting/profit-and-loss-view";
import { BalanceSheetView } from "@/components/accounting/balance-sheet-view";
import { CashFlowView } from "@/components/accounting/cash-flow-view";
import type {
  DashboardSummaryResult,
  InventoryValuationResult,
  TrialBalanceResult,
} from "@/lib/accounting/reports";
import type {
  BalanceSheetResult,
  CashFlowResult,
  ProfitAndLossResult,
} from "@/lib/accounting/statements";

type ReportView =
  | "overview"
  | "profit_and_loss"
  | "balance_sheet"
  | "cash_flow"
  | "trial_balance"
  | "inventory_valuation"
  | "dead_stock"
  | "receivables_aging"
  | "payables_aging";
type DatePreset = "fy" | "last_fy" | "month" | "last_month" | "quarter" | "custom";

const PRESET_OPTIONS: { value: DatePreset; label: string }[] = [
  { value: "fy", label: "This Financial Year" },
  { value: "last_fy", label: "Last Financial Year" },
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
  if (preset === "last_fy") {
    const fyYear = (m >= fyStartMonth ? y : y - 1) - 1;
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
  const [trialBalanceData, setTrialBalanceData] =
    useState<TrialBalanceResult | null>(null);
  const [inventoryValuationData, setInventoryValuationData] =
    useState<InventoryValuationResult | null>(null);
  const [pnlData, setPnlData] = useState<ProfitAndLossResult | null>(null);
  const [bsData, setBsData] = useState<BalanceSheetResult | null>(null);
  const [cfData, setCfData] = useState<CashFlowResult | null>(null);
  const [comparePnl, setComparePnl] = useState(false);
  const [compareAsofDate, setCompareAsofDate] = useState<string>("");
  const [businessName, setBusinessName] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/accounting/settings", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const startMonth =
          Number(data?.settings?.financial_year_start_month) || 4;
        setFyStartMonth(startMonth);
        setBusinessName(data?.settings?.business_name ?? null);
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
    } else if (activeView === "profit_and_loss") {
      const pnlQs = new URLSearchParams({ from: fromDate, to: toDate });
      if (comparePnl) {
        const fromDt = new Date(`${fromDate}T00:00:00Z`);
        const toDt = new Date(`${toDate}T00:00:00Z`);
        const spanDays = Math.round(
          (toDt.getTime() - fromDt.getTime()) / (1000 * 60 * 60 * 24)
        );
        const cmpToDt = new Date(fromDt.getTime() - 24 * 60 * 60 * 1000);
        const cmpFromDt = new Date(
          cmpToDt.getTime() - spanDays * 24 * 60 * 60 * 1000
        );
        pnlQs.set("compareFrom", cmpFromDt.toISOString().slice(0, 10));
        pnlQs.set("compareTo", cmpToDt.toISOString().slice(0, 10));
      }
      fetch(`/api/accounting/reports/profit-and-loss?${pnlQs.toString()}`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          if (res.status === 401) {
            router.push("/login?callbackUrl=/accounting/reports");
            return;
          }
          const data = await res.json();
          if (!res.ok || !data?.success) {
            const msg = data?.error || "Failed to load profit and loss";
            setErrorMsg(msg);
            toast.show({ title: msg, variant: "error" });
            return;
          }
          setErrorMsg(null);
          setPnlData(data as ProfitAndLossResult);
        })
        .catch((err) => {
          if ((err as { name?: string })?.name === "AbortError") return;
          setErrorMsg("Unable to reach server");
          toast.show({ title: "Unable to reach server", variant: "error" });
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    } else if (activeView === "balance_sheet") {
      const bsQs = new URLSearchParams();
      if (asofDate) bsQs.set("asOf", asofDate);
      if (compareAsofDate) bsQs.set("compareAsOf", compareAsofDate);
      fetch(`/api/accounting/reports/balance-sheet?${bsQs.toString()}`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          if (res.status === 401) {
            router.push("/login?callbackUrl=/accounting/reports");
            return;
          }
          const data = await res.json();
          if (!res.ok || !data?.success) {
            const msg = data?.error || "Failed to load balance sheet";
            setErrorMsg(msg);
            toast.show({ title: msg, variant: "error" });
            return;
          }
          setErrorMsg(null);
          setBsData(data as BalanceSheetResult);
        })
        .catch((err) => {
          if ((err as { name?: string })?.name === "AbortError") return;
          setErrorMsg("Unable to reach server");
          toast.show({ title: "Unable to reach server", variant: "error" });
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    } else if (activeView === "cash_flow") {
      fetch(`/api/accounting/reports/cash-flow?${qs.toString()}`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          if (res.status === 401) {
            router.push("/login?callbackUrl=/accounting/reports");
            return;
          }
          const data = await res.json();
          if (!res.ok || !data?.success) {
            const msg = data?.error || "Failed to load cash flow";
            setErrorMsg(msg);
            toast.show({ title: msg, variant: "error" });
            return;
          }
          setErrorMsg(null);
          setCfData(data as CashFlowResult);
        })
        .catch((err) => {
          if ((err as { name?: string })?.name === "AbortError") return;
          setErrorMsg("Unable to reach server");
          toast.show({ title: "Unable to reach server", variant: "error" });
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    } else if (activeView === "inventory_valuation") {
      const ivQs = new URLSearchParams();
      if (asofDate) ivQs.set("asOf", asofDate);
      fetch(`/api/accounting/reports/inventory-valuation?${ivQs.toString()}`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          if (res.status === 401) {
            router.push("/login?callbackUrl=/accounting/reports");
            return;
          }
          const data = await res.json();
          if (!res.ok || !data?.success) {
            const msg = data?.error || "Failed to load inventory valuation";
            setErrorMsg(msg);
            toast.show({ title: msg, variant: "error" });
            return;
          }
          setErrorMsg(null);
          setInventoryValuationData(data as InventoryValuationResult);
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
  }, [
    activeView,
    fromDate,
    toDate,
    asofDate,
    tbFromDate,
    comparePnl,
    compareAsofDate,
    reloadTick,
    router,
    toast,
  ]);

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
    (activeView === "overview" && !summary);

  return (
    <main className="max-w-7xl w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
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
          {activeView === "trial_balance" ||
          activeView === "inventory_valuation" ||
          activeView === "balance_sheet" ? (
            <div className="flex flex-wrap items-center gap-2">
              {activeView === "trial_balance" && (
                <>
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
                </>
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
              {activeView === "balance_sheet" && (
                <>
                  <span className="text-xs text-[var(--text-muted)]">
                    Compare (optional)
                  </span>
                  <input
                    type="date"
                    aria-label="Compare as of date"
                    value={compareAsofDate}
                    onChange={(e) => {
                      setLoading(true);
                      setCompareAsofDate(e.target.value);
                    }}
                    className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[40px]"
                  />
                </>
              )}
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

              {activeView === "profit_and_loss" && (
                <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer px-2 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] min-h-[40px]">
                  <input
                    type="checkbox"
                    checked={comparePnl}
                    onChange={(e) => {
                      setLoading(true);
                      setComparePnl(e.target.checked);
                    }}
                  />
                  <span>Compare previous period</span>
                </label>
              )}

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

              {activeView !== "profit_and_loss" && activeView !== "cash_flow" && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={exportDisabled}
                  className="px-3.5 py-2 text-xs font-semibold rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer min-h-[40px]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              )}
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
              { id: "profit_and_loss", label: "Profit & Loss" },
              { id: "balance_sheet", label: "Balance Sheet" },
              { id: "cash_flow", label: "Cash Flow" },
              { id: "trial_balance", label: "Trial Balance" },
              { id: "inventory_valuation", label: "Inventory Valuation" },
              { id: "dead_stock", label: "Dead Stock" },
              { id: "receivables_aging", label: "Receivables Aging" },
              { id: "payables_aging", label: "Payables Aging" },
            ] as { id: ReportView; label: string }[]
          ).map((tab) => {
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (activeView === tab.id) return;
                  if (
                    tab.id !== "receivables_aging" &&
                    tab.id !== "payables_aging" &&
                    tab.id !== "dead_stock"
                  ) {
                    setLoading(true);
                  } else {
                    setLoading(false);
                  }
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

      {activeView === "receivables_aging" ? (
        <AgingView side="receivable" />
      ) : activeView === "payables_aging" ? (
        <AgingView side="payable" />
      ) : loading ? (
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
        (activeView === "trial_balance" && !trialBalanceData) ||
        (activeView === "inventory_valuation" && !inventoryValuationData) ||
        (activeView === "profit_and_loss" && !pnlData) ||
        (activeView === "balance_sheet" && !bsData) ||
        (activeView === "cash_flow" && !cfData) ? (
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
      ) : activeView === "trial_balance" && trialBalanceData ? (
        <TrialBalanceView data={trialBalanceData} />
      ) : activeView === "inventory_valuation" && inventoryValuationData ? (
        <InventoryValuationView data={inventoryValuationData} />
      ) : activeView === "profit_and_loss" && pnlData ? (
        <ProfitAndLossView data={pnlData} businessName={businessName} />
      ) : activeView === "balance_sheet" && bsData ? (
        <BalanceSheetView data={bsData} businessName={businessName} />
      ) : activeView === "cash_flow" && cfData ? (
        <CashFlowView data={cfData} businessName={businessName} />
      ) : activeView === "dead_stock" ? (
        <DeadStockView asOf={asofDate} businessName={businessName ?? ""} />
      ) : summary ? (
        <>
          {/* Financial Statement Shortcuts */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                {
                  id: "profit_and_loss" as const,
                  title: "Profit & Loss",
                  desc: "Income, cost of goods sold, expenses, and margins",
                },
                {
                  id: "balance_sheet" as const,
                  title: "Balance Sheet",
                  desc: "Assets, liabilities, and equity as of any date",
                },
                {
                  id: "cash_flow" as const,
                  title: "Cash Flow",
                  desc: "Direct cash inflows and outflows by activity",
                },
              ]
            ).map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => {
                  setLoading(true);
                  setErrorMsg(null);
                  setActiveView(card.id);
                }}
                className="p-3.5 text-left rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] transition-colors cursor-pointer"
              >
                <div className="text-xs font-semibold text-[#6B5B7B]">
                  {card.title}
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                  {card.desc}
                </div>
              </button>
            ))}
          </div>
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
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                <Link
                  href={`/accounting/accounts/${summary.receivableAccountId}/ledger`}
                  className="text-[#6B5B7B] hover:underline"
                >
                  View Receivable Ledger →
                </Link>
                {summary.overdueReceivables && summary.overdueReceivables.totalPaise > 0 && (
                  <span className="font-mono text-rose-600">
                    Overdue: {formatRupees(summary.overdueReceivables.total)}
                  </span>
                )}
              </div>
            </div>

            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Total Payable
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono text-[var(--text-main)]">
                {formatRupees(summary.totalPayable)}
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <Link
                  href={`/accounting/accounts/${summary.payableAccountId}/ledger`}
                  className="text-[#6B5B7B] hover:underline"
                >
                  View Payable Ledger →
                </Link>
                {summary.overduePayables && summary.overduePayables.totalPaise > 0 && (
                  <span className="font-mono text-rose-600">
                    Overdue: {formatRupees(summary.overduePayables.total)}
                  </span>
                )}
                {summary.billsDueSoon && summary.billsDueSoon.count > 0 && (
                  <Link
                    href="/accounting/bills"
                    className="font-mono text-amber-600 hover:underline"
                  >
                    {summary.billsDueSoon.count} due soon ({formatRupees(summary.billsDueSoon.total)})
                  </Link>
                )}
              </div>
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
