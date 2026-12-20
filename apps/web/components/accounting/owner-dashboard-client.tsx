"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Landmark,
  Package,
  Receipt,
  RefreshCw,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { DashboardPeriod } from "@/lib/accounting/owner-dashboard-math";

interface DashboardPayload {
  success?: boolean;
  error?: string;
  role: "owner" | "accountant" | "staff" | "cashier";
  updatedAt: string;
  session?: {
    sessionId: string;
    openedAt: string;
    openingCash: string;
    salesCount: number;
    voidCount: number;
    totalSales: string;
    expectedCash: string;
    totalsByMethod: { cash: string; upi: string; card: string };
  } | null;
  period?: { period: DashboardPeriod; from: string; to: string };
  sales?: {
    total: string;
    totalPaise: number;
    count: number;
    average: string;
    previousTotal: string;
    change: string;
    changePaise: number;
    changePercent: string;
    bySource: { counter: string; onlineStore: string; invoicesOther: string };
  };
  money?: {
    received: string;
    paid: string;
    todayCollectionByMethod: Record<string, string>;
    cashAndBankAccounts: Array<{ accountId: string; code: string; name: string; balance: string }>;
  };
  grossProfit?: { amount: string; marginPercent: string };
  receivables?: {
    total: string;
    overdueTotal: string;
    overdueCount: number;
    topOverdueCustomers: Array<{
      contactId: string;
      name: string;
      overdue: string;
      totalDue: string;
    }>;
  };
  payables?: {
    total: string;
    billsDue7Days: { count: number; amount: string };
    overdueBills: { count: number; amount: string };
  };
  attention?: {
    newStoreOrders: number;
    salesOrdersToInvoice: number;
    expiringEstimates: number;
    remindersToday: { sent: number; cap: number };
    lowStockCount: number;
  };
  lowStock?: Array<{
    id: string;
    name: string;
    unit: string;
    stockQty: number;
    reorderLevel: number | null;
  }>;
  topItems?: {
    byValue: Array<{ itemId: string; name: string; quantity: number; sales: string }>;
    byQuantity: Array<{ itemId: string; name: string; quantity: number; sales: string }>;
  };
  dailySeries?: Array<{
    date: string;
    salesPaise: number;
    sales: string;
    previousSalesPaise: number;
    previousSales: string;
  }>;
}

const PERIOD_OPTIONS: Array<{ value: DashboardPeriod; label: string }> = [
  { value: "today", label: "Today" },
  { value: "7d", label: "7 Days" },
  { value: "month", label: "This Month" },
  { value: "fy", label: "This FY" },
];

export function OwnerDashboardClient() {
  const [period, setPeriod] = useState<DashboardPeriod>("month");
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [topItemTab, setTopItemTab] = useState<"value" | "quantity">("value");

  const loadDashboard = useCallback(async (p: DashboardPeriod) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/accounting/dashboard?period=${p}`, { cache: "no-store" });
      const json = (await res.json()) as DashboardPayload;
      if (!res.ok || !json.success) {
        setError(json.error || "Could not load dashboard.");
        return;
      }
      setData(json);
    } catch {
      setError("Unable to reach server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadDashboard(period);
    }, 0);
    return () => window.clearTimeout(t);
  }, [period, loadDashboard]);

  if (loading && !data) {
    return (
      <div className="max-w-7xl w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="h-8 w-56 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="max-w-7xl w-full px-4 sm:px-6 lg:px-8 py-6">
        <div className="p-6 rounded-[2px] border border-rose-300 bg-rose-50 text-rose-700 text-xs space-y-3">
          <p className="font-semibold">{error}</p>
          <button
            type="button"
            onClick={() => void loadDashboard(period)}
            className="px-3 py-1.5 rounded-[2px] bg-[#28282E] text-white text-xs font-medium cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  // Cashier view: ONLY their open session totals
  if (data.role === "cashier") {
    return (
      <div className="max-w-3xl w-full px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-semibold text-[var(--text-main)]">Cashier Session</h1>
          <Link
            href="/billing"
            className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>Open Billing</span>
          </Link>
        </div>
        {!data.session ? (
          <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-muted)] space-y-3">
            <p>You do not have an open billing session right now.</p>
            <Link
              href="/billing"
              className="inline-block px-3 py-1.5 rounded-[2px] bg-[#6B5B7B] text-white font-medium"
            >
              Start the day in Billing
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <p className="text-[11px] text-[var(--text-muted)]">Session Sales</p>
              <p className="text-lg font-mono font-semibold mt-1">₹{data.session.totalSales}</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1">
                {data.session.salesCount} sale(s)
              </p>
            </div>
            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <p className="text-[11px] text-[var(--text-muted)]">Expected Cash</p>
              <p className="text-lg font-mono font-semibold mt-1">₹{data.session.expectedCash}</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1">
                Opening: ₹{data.session.openingCash}
              </p>
            </div>
            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1 text-xs">
              <p className="text-[11px] text-[var(--text-muted)]">By Method</p>
              <p className="font-mono">Cash: ₹{data.session.totalsByMethod.cash}</p>
              <p className="font-mono">UPI: ₹{data.session.totalsByMethod.upi}</p>
              <p className="font-mono">Card: ₹{data.session.totalsByMethod.card}</p>
            </div>
          </div>
        )}
      </div>
    );
  }

  const series = data.dailySeries || [];
  const maxSeriesPaise = Math.max(
    1,
    ...series.map((s) => Math.max(s.salesPaise, s.previousSalesPaise))
  );
  const topItemsList =
    topItemTab === "value" ? data.topItems?.byValue || [] : data.topItems?.byQuantity || [];

  return (
    <div className="max-w-7xl w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header + Period Picker */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-main)]">Business Overview</h1>
          <p className="text-[11px] text-[var(--text-muted)]">
            {data.period ? `${data.period.from} to ${data.period.to}` : ""} • Updated{" "}
            {new Date(data.updatedAt).toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-0.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setPeriod(opt.value)}
                className={`px-2.5 py-1.5 text-xs rounded-[2px] transition-colors cursor-pointer ${
                  period === opt.value
                    ? "bg-[#6B5B7B] text-white font-semibold"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void loadDashboard(period)}
            className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Net Sales</span>
            {data.sales && data.sales.changePercent !== "-" ? (
              <span
                className={`inline-flex items-center gap-0.5 font-mono ${
                  data.sales.changePaise >= 0 ? "text-emerald-600" : "text-rose-600"
                }`}
              >
                {data.sales.changePaise >= 0 ? (
                  <TrendingUp className="w-3 h-3" />
                ) : (
                  <TrendingDown className="w-3 h-3" />
                )}
                {data.sales.changePercent}
              </span>
            ) : null}
          </div>
          <p className="text-xl font-mono font-semibold text-[var(--text-main)]">
            ₹{data.sales?.total ?? "0.00"}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] font-mono">
            {data.sales?.count ?? 0} invoice(s) • Avg ₹{data.sales?.average ?? "0.00"}
          </p>
        </div>

        {data.money ? (
          <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1.5">
            <p className="text-[11px] text-[var(--text-muted)]">Money Received</p>
            <p className="text-xl font-mono font-semibold text-[var(--text-main)]">
              ₹{data.money.received}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] font-mono">
              Paid out: ₹{data.money.paid}
            </p>
          </div>
        ) : null}

        <Link
          href="/accounting/reports?tab=aging"
          className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] space-y-1.5 transition-colors"
        >
          <p className="text-[11px] text-[var(--text-muted)]">Overdue to Collect</p>
          <p className="text-xl font-mono font-semibold text-[var(--text-main)]">
            ₹{data.receivables?.overdueTotal ?? "0.00"}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] font-mono">
            {data.receivables?.overdueCount ?? 0} party(s) • Total AR ₹{data.receivables?.total ?? "0.00"}
          </p>
        </Link>

        <Link
          href="/accounting/bills"
          className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] space-y-1.5 transition-colors"
        >
          <p className="text-[11px] text-[var(--text-muted)]">Bills Due This Week</p>
          <p className="text-xl font-mono font-semibold text-[var(--text-main)]">
            ₹{data.payables?.billsDue7Days.amount ?? "0.00"}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] font-mono">
            {data.payables?.billsDue7Days.count ?? 0} bill(s) • Overdue ₹
            {data.payables?.overdueBills.amount ?? "0.00"}
          </p>
        </Link>

        {data.grossProfit ? (
          <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1.5">
            <p className="text-[11px] text-[var(--text-muted)]">Gross Profit</p>
            <p className="text-xl font-mono font-semibold text-[var(--text-main)]">
              ₹{data.grossProfit.amount}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] font-mono">
              Margin: {data.grossProfit.marginPercent === "-" ? "—" : `${data.grossProfit.marginPercent}%`}
            </p>
          </div>
        ) : null}
      </div>

      {/* Needs Attention */}
      {data.attention ? (
        <section className="space-y-2.5">
          <h2 className="text-xs font-mono font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Needs Attention
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <Link
              href="/store/orders"
              className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] space-y-1"
            >
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>Online orders</span>
                <ShoppingBag className="w-3.5 h-3.5 text-[#6B5B7B]" />
              </div>
              <p className="text-lg font-mono font-semibold">{data.attention.newStoreOrders}</p>
            </Link>

            <Link
              href="/accounting/sales-orders"
              className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] space-y-1"
            >
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>Orders to invoice</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#6B5B7B]" />
              </div>
              <p className="text-lg font-mono font-semibold">{data.attention.salesOrdersToInvoice}</p>
            </Link>

            <Link
              href="/accounting/estimates"
              className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] space-y-1"
            >
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>Expiring quotes</span>
                <AlertTriangle className="w-3.5 h-3.5 text-[#F2C14E]" />
              </div>
              <p className="text-lg font-mono font-semibold">{data.attention.expiringEstimates}</p>
            </Link>

            <Link
              href="/accounting/items"
              className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] space-y-1"
            >
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>Low stock items</span>
                <Package className="w-3.5 h-3.5 text-amber-600" />
              </div>
              <p className="text-lg font-mono font-semibold">{data.attention.lowStockCount}</p>
            </Link>

            <Link
              href="/accounting/reminders"
              className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] space-y-1"
            >
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>Reminders today</span>
              </div>
              <p className="text-lg font-mono font-semibold">
                {data.attention.remindersToday.sent} / {data.attention.remindersToday.cap}
              </p>
            </Link>
          </div>
        </section>
      ) : null}

      {/* Sales Chart & Channel Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-main)]">Daily Sales</h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Current period (purple) vs previous period (muted)
              </p>
            </div>
            {data.sales ? (
              <div className="flex flex-wrap gap-3 text-[11px] font-mono text-[var(--text-muted)]">
                <span>Counter: ₹{data.sales.bySource.counter}</span>
                <span>Store: ₹{data.sales.bySource.onlineStore}</span>
                <span>Invoices: ₹{data.sales.bySource.invoicesOther}</span>
              </div>
            ) : null}
          </div>

          {data.sales?.count === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-xs text-[var(--text-muted)]">No sales yet in this period.</p>
              <Link
                href="/billing"
                className="inline-block px-3.5 py-2 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-xs font-semibold"
              >
                Create first sale in Billing
              </Link>
            </div>
          ) : (
            <div className="h-44 flex items-end gap-1 overflow-x-auto pt-4 pb-1 border-b border-[var(--border-subtle)]">
              {series.map((pt) => {
                const curH = Math.max(2, Math.round((pt.salesPaise / maxSeriesPaise) * 140));
                const prevH = Math.max(
                  0,
                  Math.round((pt.previousSalesPaise / maxSeriesPaise) * 140)
                );
                return (
                  <div
                    key={pt.date}
                    title={`${pt.date}: ₹${pt.sales} (prev: ₹${pt.previousSales})`}
                    className="flex-1 min-w-[8px] flex items-end justify-center gap-[1px] h-full"
                  >
                    {prevH > 0 ? (
                      <div
                        style={{ height: `${prevH}px` }}
                        className="w-1.5 bg-[var(--border-subtle)] rounded-t-[1px]"
                      />
                    ) : null}
                    <div
                      style={{ height: `${pt.salesPaise > 0 ? curH : 2}px` }}
                      className={`w-2 rounded-t-[1px] ${
                        pt.salesPaise > 0 ? "bg-[#6B5B7B]" : "bg-[var(--bg-elevated)]"
                      }`}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Cash & Bank Balances (owner/accountant only) */}
        {data.money ? (
          <div className="lg:col-span-4 p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--text-main)] flex items-center gap-1.5">
                <Landmark className="w-4 h-4 text-[#6B5B7B]" />
                <span>Cash & Bank</span>
              </h2>
              <Link href="/accounting/banking" className="text-[11px] text-[#6B5B7B] hover:underline">
                Banking
              </Link>
            </div>
            <div className="space-y-2 text-xs">
              {data.money.cashAndBankAccounts.map((acc) => (
                <div
                  key={acc.accountId}
                  className="flex items-center justify-between py-1.5 border-b border-[var(--border-subtle)] last:border-b-0"
                >
                  <span className="text-[var(--text-main)] truncate">{acc.name}</span>
                  <span className="font-mono font-semibold">₹{acc.balance}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* Bottom Tables: Top Items, Top Overdue Customers, Low Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Top Items */}
        <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-main)]">Top Items</h2>
            <div className="inline-flex p-0.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px]">
              <button
                type="button"
                onClick={() => setTopItemTab("value")}
                className={`px-2 py-0.5 rounded-[2px] cursor-pointer ${
                  topItemTab === "value" ? "bg-[#6B5B7B] text-white" : "text-[var(--text-muted)]"
                }`}
              >
                Value
              </button>
              <button
                type="button"
                onClick={() => setTopItemTab("quantity")}
                className={`px-2 py-0.5 rounded-[2px] cursor-pointer ${
                  topItemTab === "quantity"
                    ? "bg-[#6B5B7B] text-white"
                    : "text-[var(--text-muted)]"
                }`}
              >
                Qty
              </button>
            </div>
          </div>
          {topItemsList.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No item sales in this period.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {topItemsList.map((it) => (
                <div
                  key={it.itemId}
                  className="flex items-center justify-between py-1.5 border-b border-[var(--border-subtle)] last:border-b-0"
                >
                  <div className="min-w-0 pr-2">
                    <p className="font-medium truncate">{it.name}</p>
                    <p className="text-[11px] font-mono text-[var(--text-muted)]">
                      Qty: {it.quantity}
                    </p>
                  </div>
                  <span className="font-mono font-semibold">₹{it.sales}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Overdue Customers */}
        <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-main)]">Top Overdue Customers</h2>
            <Link href="/accounting/reminders" className="text-[11px] text-[#6B5B7B] hover:underline">
              Reminders
            </Link>
          </div>
          {!data.receivables?.topOverdueCustomers.length ? (
            <p className="text-xs text-[var(--text-muted)]">No overdue receivables.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {data.receivables.topOverdueCustomers.map((c) => (
                <div
                  key={c.contactId}
                  className="flex items-center justify-between py-1.5 border-b border-[var(--border-subtle)] last:border-b-0 gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-medium truncate">{c.name}</p>
                    <p className="text-[11px] font-mono text-rose-600">Overdue ₹{c.overdue}</p>
                  </div>
                  <Link
                    href="/accounting/reminders"
                    className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[11px] shrink-0"
                  >
                    Send reminder
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Low Stock */}
        <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-main)]">Low Stock</h2>
            <Link href="/accounting/items" className="text-[11px] text-[#6B5B7B] hover:underline">
              All items
            </Link>
          </div>
          {!data.lowStock?.length ? (
            <p className="text-xs text-[var(--text-muted)]">All tracked items are stocked.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {data.lowStock.map((it) => (
                <Link
                  key={it.id}
                  href={`/accounting/items?search=${encodeURIComponent(it.name)}`}
                  className="flex items-center justify-between py-1.5 border-b border-[var(--border-subtle)] last:border-b-0 hover:text-[#6B5B7B]"
                >
                  <span className="font-medium truncate pr-2">{it.name}</span>
                  <span className="font-mono text-amber-700 shrink-0">
                    {it.stockQty} {it.unit}
                    {it.reorderLevel !== null ? ` / ${it.reorderLevel}` : ""}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
