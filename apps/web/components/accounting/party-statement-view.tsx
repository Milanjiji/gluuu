"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Printer,
  RefreshCw,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import type { AgingSide } from "@/lib/accounting/aging-config";

interface StatementResponse {
  side: AgingSide;
  from: string;
  to: string;
  openingDate: string;
  business: { name: string | null; address: string | null };
  contact: {
    id: string;
    name: string;
    type: string;
    email: string | null;
    phone: string | null;
    address: string | null;
    gstin: string | null;
  };
  openingBalance: string;
  closingBalance: string;
  rows: Array<{
    lineId: string;
    entryId: string;
    entryNumber: string;
    entryDate: string;
    voucherType: string;
    narration: string;
    isReversal: boolean;
    isReversed: boolean;
    debit: string;
    credit: string;
    runningBalance: string;
    href: string;
  }>;
  aging: {
    notDue: string;
    b1_30: string;
    b31_60: string;
    b61_90: string;
    over90: string;
    otherAdjustmentsPaise: number;
    otherAdjustments: string;
  } | null;
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

type Preset = "fy" | "last_fy" | "month" | "last_month" | "custom";

function formatRupees(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return `₹${val}`;
  return `₹${num.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getPresetRange(preset: Preset): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  const today = `${y}-${pad(m)}-${pad(d)}`;
  if (preset === "month") return { from: `${y}-${pad(m)}-01`, to: today };
  if (preset === "last_month") {
    const py = m === 1 ? y - 1 : y;
    const pm = m === 1 ? 12 : m - 1;
    const last = new Date(Date.UTC(py, pm, 0)).getUTCDate();
    return { from: `${py}-${pad(pm)}-01`, to: `${py}-${pad(pm)}-${pad(last)}` };
  }
  const fyYear = m >= 4 ? y : y - 1;
  if (preset === "last_fy") {
    return { from: `${fyYear - 1}-04-01`, to: `${fyYear}-03-31` };
  }
  return { from: `${fyYear}-04-01`, to: today };
}

export function PartyStatementView({
  side,
  contactId,
}: {
  side: AgingSide;
  contactId: string;
}) {
  const router = useRouter();
  const toast = useToast();

  const init = getPresetRange("fy");
  const [preset, setPreset] = useState<Preset>("fy");
  const [from, setFrom] = useState(init.from);
  const [to, setTo] = useState(init.to);
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [data, setData] = useState<StatementResponse | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams({
      side,
      contactId,
      from,
      to,
      page: String(page),
      pageSize: "50",
    });

    fetch(`/api/accounting/reports/party-statement?${qs.toString()}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 401) {
          router.push(`/login?callbackUrl=/accounting/statements/${side}/${contactId}`);
          return;
        }
        const json = await res.json();
        if (!res.ok || !json.success) {
          const msg = json.error || "Failed to load statement";
          setErrorMsg(msg);
          toast.show({ title: msg, variant: "error" });
          return;
        }
        setErrorMsg(null);
        setData(json as StatementResponse);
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
  }, [side, contactId, from, to, page, reloadTick, router, toast]);

  const exportCsv = () => {
    if (!data) return;
    const csvCell = (v: string) =>
      v.includes(",") || v.includes('"') ? `"${v.replaceAll('"', '""')}"` : v;
    const lines = [
      [`${side === "receivable" ? "Customer" : "Vendor"} Statement`, data.contact.name]
        .map(csvCell)
        .join(","),
      [`Period`, `${data.from} to ${data.to}`].map(csvCell).join(","),
      [`Opening Balance`, data.openingBalance].map(csvCell).join(","),
      "",
      ["Date", "Entry #", "Type", "Narration", "Debit", "Credit", "Running Balance"]
        .map(csvCell)
        .join(","),
      ...data.rows.map((r) =>
        [r.entryDate, r.entryNumber, r.voucherType, r.narration, r.debit, r.credit, r.runningBalance]
          .map(csvCell)
          .join(",")
      ),
      "",
      ["Closing Balance", data.closingBalance].map(csvCell).join(","),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `statement-${side}-${data.contact.name}-${data.from}-${data.to}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-2.5">
          <Link
            href="/accounting/reports"
            className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)]"
            aria-label="Back to reports"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-lg font-semibold text-[var(--text-main)]">
              {side === "receivable" ? "Customer Statement" : "Vendor Statement"}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              {data?.contact.name || "Loading..."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-44">
            <AccountingSelect
              value={preset}
              onChange={(val) => {
                const p = val as Preset;
                setPreset(p);
                if (p !== "custom") {
                  const r = getPresetRange(p);
                  setLoading(true);
                  setPage(1);
                  setFrom(r.from);
                  setTo(r.to);
                }
              }}
              options={[
                { value: "fy", label: "This Financial Year" },
                { value: "last_fy", label: "Last Financial Year" },
                { value: "month", label: "This Month" },
                { value: "last_month", label: "Last Month" },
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
              setPage(1);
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
              setPage(1);
              setTo(e.target.value);
            }}
            className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={exportCsv}
            className="px-3 py-2 text-xs font-semibold rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-56 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
      ) : errorMsg || !data ? (
        <div className="p-8 rounded-[2px] border border-rose-500/30 bg-rose-500/5 text-center space-y-3">
          <p className="text-xs text-rose-600">{errorMsg || "Unable to load statement"}</p>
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
      ) : (
        <div className="p-6 rounded-[2px] border border-[#E3E0E8] bg-white text-[#28282E] space-y-5">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#E3E0E8] pb-4">
            <div>
              <div className="text-base font-bold">{data.business.name || "Gluuu Accounting"}</div>
              {data.business.address && (
                <div className="text-xs text-[#6C6877] whitespace-pre-line">{data.business.address}</div>
              )}
            </div>
            <div className="sm:text-right text-xs space-y-0.5">
              <div className="font-mono uppercase text-[10px] text-[#6C6877]">
                Statement of Account ({side === "receivable" ? "Receivable" : "Payable"})
              </div>
              <div className="font-semibold text-sm">{data.contact.name}</div>
              {data.contact.address && <div className="text-[#6C6877]">{data.contact.address}</div>}
              {data.contact.gstin && <div className="font-mono text-[#6C6877]">GSTIN: {data.contact.gstin}</div>}
              <div className="font-mono text-[#6C6877]">
                Period: {data.from} to {data.to}
              </div>
            </div>
          </div>

          {/* Opening & Closing Summary */}
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="p-3 rounded-[2px] bg-[#F8F7F9] border border-[#E3E0E8]">
              <div className="text-[#6C6877]">Opening Balance (before {data.from})</div>
              <div className="text-sm font-mono font-bold mt-0.5">{formatRupees(data.openingBalance)}</div>
            </div>
            <div className="p-3 rounded-[2px] bg-[#F8F7F9] border border-[#E3E0E8] text-right">
              <div className="text-[#6C6877]">Closing Balance (as of {data.to})</div>
              <div className="text-sm font-mono font-bold mt-0.5">{formatRupees(data.closingBalance)}</div>
            </div>
          </div>

          {data.aging && data.aging.otherAdjustmentsPaise !== 0 && (
            <div className="p-3 rounded-[2px] border border-amber-500/30 bg-amber-500/10 text-xs text-amber-800">
              Note: This party has manual ledger adjustments of{" "}
              <strong className="font-mono">{formatRupees(data.aging.otherAdjustments)}</strong>{" "}
              included in the closing balance.
            </div>
          )}

          {/* Lines */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-y border-[#E3E0E8] bg-[#F8F7F9] text-[10px] font-mono uppercase text-[#6C6877]">
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3">Type</th>
                  <th className="py-2 px-3">Details</th>
                  <th className="py-2 px-3 text-right">Debit</th>
                  <th className="py-2 px-3 text-right">Credit</th>
                  <th className="py-2 px-3 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E0E8]">
                {data.rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 px-3 text-center text-[#6C6877]">
                      No transactions in this period.
                    </td>
                  </tr>
                ) : (
                  data.rows.map((r) => (
                    <tr key={r.lineId}>
                      <td className="py-2 px-3 font-mono text-[#6C6877]">{r.entryDate}</td>
                      <td className="py-2 px-3 font-mono uppercase text-[10px]">
                        {r.voucherType}
                        {r.isReversal && (
                          <span className="ml-1 px-1 py-0.5 bg-rose-500/10 text-rose-600 rounded-[2px]">
                            Reversal
                          </span>
                        )}
                        {r.isReversed && (
                          <span className="ml-1 px-1 py-0.5 bg-amber-500/15 text-amber-700 rounded-[2px]">
                            Reversed
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3">
                        <Link href={r.href} className="text-[#6B5B7B] hover:underline">
                          #{r.entryNumber} · {r.narration}
                        </Link>
                      </td>
                      <td className="py-2 px-3 text-right font-mono">{formatRupees(r.debit)}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatRupees(r.credit)}</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold">
                        {formatRupees(r.runningBalance)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs print:hidden">
              <span className="font-mono text-[#6C6877]">
                Page {data.pagination.page} of {data.pagination.totalPages}
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => Math.max(1, p - 1));
                  }}
                  className="p-1.5 border border-[#E3E0E8] rounded-[2px] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={page >= data.pagination.totalPages}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => p + 1);
                  }}
                  className="p-1.5 border border-[#E3E0E8] rounded-[2px] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Aging Summary as of end date */}
          {data.aging && (
            <div className="pt-4 border-t border-[#E3E0E8] space-y-2">
              <div className="text-[11px] font-mono uppercase text-[#6C6877]">
                Aging Summary as of {data.to}
              </div>
              <div className="grid grid-cols-5 gap-2 text-xs font-mono">
                <div className="p-2 bg-[#F8F7F9] rounded-[2px]">
                  <div className="text-[10px] text-[#6C6877]">Not yet due</div>
                  <div className="font-semibold">{formatRupees(data.aging.notDue)}</div>
                </div>
                <div className="p-2 bg-[#F8F7F9] rounded-[2px]">
                  <div className="text-[10px] text-[#6C6877]">1-30</div>
                  <div className="font-semibold">{formatRupees(data.aging.b1_30)}</div>
                </div>
                <div className="p-2 bg-[#F8F7F9] rounded-[2px]">
                  <div className="text-[10px] text-[#6C6877]">31-60</div>
                  <div className="font-semibold">{formatRupees(data.aging.b31_60)}</div>
                </div>
                <div className="p-2 bg-[#F8F7F9] rounded-[2px]">
                  <div className="text-[10px] text-[#6C6877]">61-90</div>
                  <div className="font-semibold">{formatRupees(data.aging.b61_90)}</div>
                </div>
                <div className="p-2 bg-[#F8F7F9] rounded-[2px]">
                  <div className="text-[10px] text-[#6C6877]">Over 90</div>
                  <div className="font-semibold text-rose-600">{formatRupees(data.aging.over90)}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
