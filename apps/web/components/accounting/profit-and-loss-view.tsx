"use client";

import React from "react";
import Link from "next/link";
import { Download, Printer } from "lucide-react";
import { formatIsoDate } from "@/components/accounting/format";
import type {
  PnlRow,
  PnlSection,
  PnlSummaryMetric,
  ProfitAndLossResult,
} from "@/lib/accounting/statements";

function formatRupeeStr(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return "—";
  const neg = num < 0;
  return `${neg ? "-" : ""}₹${Math.abs(num).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function csvCell(val: string | number): string {
  const s = String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function ProfitAndLossView({
  data,
  businessName,
}: {
  data: ProfitAndLossResult;
  businessName?: string | null;
}) {
  const hasCompare = Boolean(data.compareFrom && data.compareTo);

  const handleExportCsv = () => {
    const lines: string[] = [];
    lines.push(
      [
        "Profit and Loss",
        `${data.from} to ${data.to}`,
        ...(hasCompare ? [`Compare: ${data.compareFrom} to ${data.compareTo}`] : []),
      ]
        .map(csvCell)
        .join(",")
    );
    lines.push("");
    const header = [
      "Section",
      "Code",
      "Account",
      "Amount (INR)",
      ...(hasCompare ? ["Compare (INR)", "Change (INR)", "Change (%)"] : []),
    ];
    lines.push(header.map(csvCell).join(","));

    const pushSection = (sec: PnlSection) => {
      for (const r of sec.rows) {
        lines.push(
          [
            sec.label,
            r.code,
            r.name,
            r.amount,
            ...(hasCompare
              ? [r.compareAmount ?? "0.00", r.change ?? "0.00", r.changePercent ?? "-"]
              : []),
          ]
            .map(csvCell)
            .join(",")
        );
      }
      lines.push(
        [
          sec.label,
          "",
          `Total ${sec.label}`,
          sec.total,
          ...(hasCompare
            ? [
                sec.compareTotal ?? "0.00",
                sec.change ?? "0.00",
                sec.changePercent ?? "-",
              ]
            : []),
        ]
          .map(csvCell)
          .join(",")
      );
    };

    const pushSummary = (label: string, m: PnlSummaryMetric) => {
      lines.push(
        [
          "Summary",
          "",
          label,
          m.amount,
          ...(hasCompare
            ? [
                m.compareAmount ?? "0.00",
                m.change ?? "0.00",
                m.changePercent ?? "-",
              ]
            : []),
        ]
          .map(csvCell)
          .join(",")
      );
    };

    pushSection(data.operatingIncome);
    pushSection(data.cogs);
    pushSummary(`Gross Profit (Margin ${data.grossMargin}%)`, data.grossProfit);
    pushSection(data.operatingExpenses);
    pushSummary("Operating Profit", data.operatingProfit);
    pushSection(data.nonOperatingIncome);
    pushSection(data.nonOperatingExpenses);
    pushSummary(`Net Profit (Margin ${data.netMargin}%)`, data.netProfit);

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `profit-and-loss-${data.from}-to-${data.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderSection = (sec: PnlSection) => (
    <React.Fragment key={sec.key}>
      <tr className="bg-[var(--bg-elevated)]/60 border-b border-[var(--border-subtle)]">
        <td
          colSpan={hasCompare ? 5 : 2}
          className="py-2 px-4 text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--text-main)]"
        >
          {sec.label}
        </td>
      </tr>
      {sec.rows.length === 0 ? (
        <tr className="border-b border-[var(--border-subtle)]/50">
          <td
            colSpan={hasCompare ? 5 : 2}
            className="py-2 px-4 text-xs text-[var(--text-muted)] italic"
          >
            No activity in this period
          </td>
        </tr>
      ) : (
        sec.rows.map((r: PnlRow) => (
          <tr
            key={r.accountId}
            className="border-b border-[var(--border-subtle)]/50 hover:bg-[var(--bg-elevated)]/30"
          >
            <td className="py-2 px-4 text-xs">
              <Link
                href={`/accounting/accounts/${r.accountId}/ledger?from=${data.from}&to=${data.to}`}
                className="text-[var(--text-main)] hover:text-[#6B5B7B] hover:underline inline-flex items-center gap-2"
              >
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  {r.code}
                </span>
                <span>{r.name}</span>
              </Link>
            </td>
            <td className="py-2 px-4 text-right font-mono text-xs text-[var(--text-main)]">
              {formatRupeeStr(r.amount)}
            </td>
            {hasCompare && (
              <>
                <td className="py-2 px-4 text-right font-mono text-xs text-[var(--text-muted)]">
                  {formatRupeeStr(r.compareAmount ?? "0.00")}
                </td>
                <td className="py-2 px-4 text-right font-mono text-xs text-[var(--text-main)]">
                  {formatRupeeStr(r.change ?? "0.00")}
                </td>
                <td className="py-2 px-4 text-right font-mono text-xs text-[var(--text-muted)]">
                  {r.changePercent === "-" ? "—" : `${r.changePercent}%`}
                </td>
              </>
            )}
          </tr>
        ))
      )}
      <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 font-semibold text-xs">
        <td className="py-2 px-4 text-[var(--text-muted)]">Total {sec.label}</td>
        <td className="py-2 px-4 text-right font-mono text-[var(--text-main)]">
          {formatRupeeStr(sec.total)}
        </td>
        {hasCompare && (
          <>
            <td className="py-2 px-4 text-right font-mono text-[var(--text-muted)]">
              {formatRupeeStr(sec.compareTotal ?? "0.00")}
            </td>
            <td className="py-2 px-4 text-right font-mono text-[var(--text-main)]">
              {formatRupeeStr(sec.change ?? "0.00")}
            </td>
            <td className="py-2 px-4 text-right font-mono text-[var(--text-muted)]">
              {sec.changePercent === "-" ? "—" : `${sec.changePercent}%`}
            </td>
          </>
        )}
      </tr>
    </React.Fragment>
  );

  const renderHighlightRow = (
    label: string,
    metric: PnlSummaryMetric,
    margin?: string | null,
    compareMargin?: string | null,
    isNet?: boolean
  ) => (
    <tr
      className={`border-b-2 border-[var(--border-subtle)] ${
        isNet
          ? "bg-[#6B5B7B]/10 text-[var(--text-main)] font-bold"
          : "bg-[#F2C14E]/15 text-[var(--text-main)] font-bold"
      }`}
    >
      <td className="py-2.5 px-4 text-xs">
        <span>{label}</span>
        {margin !== undefined && margin !== null && (
          <span className="ml-2 px-2 py-0.5 text-[10px] font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
            Margin: {margin === "-" ? "—" : `${margin}%`}
          </span>
        )}
      </td>
      <td
        className={`py-2.5 px-4 text-right font-mono text-xs ${
          metric.amountPaise < 0 ? "text-rose-600" : ""
        }`}
      >
        {formatRupeeStr(metric.amount)}
      </td>
      {hasCompare && (
        <>
          <td className="py-2.5 px-4 text-right font-mono text-xs text-[var(--text-muted)]">
            {formatRupeeStr(metric.compareAmount ?? "0.00")}
            {compareMargin && compareMargin !== "-" ? (
              <span className="ml-1 text-[10px]">({compareMargin}%)</span>
            ) : null}
          </td>
          <td className="py-2.5 px-4 text-right font-mono text-xs">
            {formatRupeeStr(metric.change ?? "0.00")}
          </td>
          <td className="py-2.5 px-4 text-right font-mono text-xs text-[var(--text-muted)]">
            {metric.changePercent === "-" ? "—" : `${metric.changePercent}%`}
          </td>
        </>
      )}
    </tr>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {businessName && (
            <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              {businessName}
            </div>
          )}
          <h2 className="text-sm font-bold text-[var(--text-main)]">
            Profit and Loss — {formatIsoDate(data.from)} to {formatIsoDate(data.to)}
          </h2>
          {hasCompare && data.compareFrom && data.compareTo && (
            <p className="text-xs text-[var(--text-muted)]">
              Compared with {formatIsoDate(data.compareFrom)} to{" "}
              {formatIsoDate(data.compareTo)}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-2.5 px-4">Account</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
                {hasCompare && (
                  <>
                    <th className="py-2.5 px-4 text-right">Compare</th>
                    <th className="py-2.5 px-4 text-right">Change</th>
                    <th className="py-2.5 px-4 text-right">Change %</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {renderSection(data.operatingIncome)}
              {renderSection(data.cogs)}
              {renderHighlightRow(
                "Gross Profit",
                data.grossProfit,
                data.grossMargin,
                data.compareGrossMargin
              )}
              {renderSection(data.operatingExpenses)}
              {renderHighlightRow("Operating Profit", data.operatingProfit)}
              {renderSection(data.nonOperatingIncome)}
              {renderSection(data.nonOperatingExpenses)}
              {renderHighlightRow(
                "Net Profit",
                data.netProfit,
                data.netMargin,
                data.compareNetMargin,
                true
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
