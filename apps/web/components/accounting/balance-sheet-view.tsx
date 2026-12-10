"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Download, Printer } from "lucide-react";
import { formatIsoDate } from "@/components/accounting/format";
import type {
  BalanceSheetResult,
  BalanceSheetRow,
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

export function BalanceSheetView({
  data,
  businessName,
}: {
  data: BalanceSheetResult;
  businessName?: string | null;
}) {
  const hasCompare = Boolean(data.compareAsof);

  const handleExportCsv = () => {
    const lines: string[] = [];
    lines.push(
      [
        "Balance Sheet",
        `As of ${data.asof}`,
        ...(hasCompare && data.compareAsof ? [`Compare: ${data.compareAsof}`] : []),
      ]
        .map(csvCell)
        .join(",")
    );
    lines.push("");
    lines.push(
      [
        "Group",
        "Code",
        "Account",
        "Balance (INR)",
        ...(hasCompare ? ["Compare (INR)"] : []),
        "Note",
      ]
        .map(csvCell)
        .join(",")
    );

    const pushRows = (group: string, rows: BalanceSheetRow[]) => {
      for (const r of rows) {
        lines.push(
          [
            group,
            r.code,
            r.name,
            r.balance,
            ...(hasCompare ? [r.compareBalance ?? "0.00"] : []),
            r.contraNote ?? "",
          ]
            .map(csvCell)
            .join(",")
        );
      }
    };

    pushRows("Assets", data.assets.rows);
    lines.push(
      [
        "Assets",
        "",
        "Total Assets",
        data.assets.total,
        ...(hasCompare ? [data.assets.compareTotal ?? "0.00"] : []),
        "",
      ]
        .map(csvCell)
        .join(",")
    );

    pushRows("Liabilities", data.liabilities.rows);
    lines.push(
      [
        "Liabilities",
        "",
        "Total Liabilities",
        data.liabilities.total,
        ...(hasCompare ? [data.liabilities.compareTotal ?? "0.00"] : []),
        "",
      ]
        .map(csvCell)
        .join(",")
    );

    pushRows("Equity", data.equity.rows);
    for (const c of data.equity.computedLines) {
      lines.push(
        [
          "Equity",
          "",
          c.label,
          c.balance,
          ...(hasCompare ? [c.compareBalance ?? "0.00"] : []),
          "Profit that has not yet been moved to retained earnings",
        ]
          .map(csvCell)
          .join(",")
      );
    }
    lines.push(
      [
        "Equity",
        "",
        "Total Equity",
        data.equity.total,
        ...(hasCompare ? [data.equity.compareTotal ?? "0.00"] : []),
        "",
      ]
        .map(csvCell)
        .join(",")
    );
    lines.push(
      [
        "Summary",
        "",
        "Total Liabilities & Equity",
        data.totalLiabilitiesAndEquity,
        ...(hasCompare ? [data.compareTotalLiabilitiesAndEquity ?? "0.00"] : []),
        "",
      ]
        .map(csvCell)
        .join(",")
    );

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `balance-sheet-${data.asof}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderAccountRows = (rows: BalanceSheetRow[]) =>
    rows.map((r) => (
      <tr
        key={r.accountId}
        className="border-b border-[var(--border-subtle)]/50 hover:bg-[var(--bg-elevated)]/30"
      >
        <td className="py-2 px-4 text-xs">
          <Link
            href={`/accounting/accounts/${r.accountId}/ledger?to=${data.asof}`}
            className="text-[var(--text-main)] hover:text-[#6B5B7B] hover:underline inline-flex items-center gap-2"
          >
            <span className="font-mono text-[11px] text-[var(--text-muted)]">
              {r.code}
            </span>
            <span>{r.name}</span>
          </Link>
          {r.isContra && r.contraNote && (
            <span className="ml-2 px-1.5 py-0.5 text-[10px] rounded-[2px] bg-[#FEF9EC] text-[#9A6E10] border border-[#F2C14E]/40">
              Contra ({r.contraNote})
            </span>
          )}
        </td>
        <td
          className={`py-2 px-4 text-right font-mono text-xs ${
            r.balancePaise < 0 ? "text-rose-600" : "text-[var(--text-main)]"
          }`}
        >
          {formatRupeeStr(r.balance)}
        </td>
        {hasCompare && (
          <td className="py-2 px-4 text-right font-mono text-xs text-[var(--text-muted)]">
            {formatRupeeStr(r.compareBalance ?? "0.00")}
          </td>
        )}
      </tr>
    ));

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
            Balance Sheet — As of {formatIsoDate(data.asof)}
          </h2>
          {hasCompare && data.compareAsof && (
            <p className="text-xs text-[var(--text-muted)]">
              Compared with {formatIsoDate(data.compareAsof)}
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

      {/* Balance Banner */}
      {data.balanced ? (
        <div className="px-4 py-3 rounded-[2px] border border-emerald-500/30 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-300">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Balanced — Assets equal Liabilities + Equity.</span>
          </div>
          <div className="font-mono font-semibold">
            {formatRupeeStr(data.assets.total)} ={" "}
            {formatRupeeStr(data.totalLiabilitiesAndEquity)}
          </div>
        </div>
      ) : (
        <div className="px-4 py-3 rounded-[2px] border border-rose-500/30 bg-rose-500/10 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Not balanced by {formatRupeeStr(data.difference)}.</span>
          </div>
          <div className="font-mono font-semibold">
            Assets {formatRupeeStr(data.assets.total)} vs L+E{" "}
            {formatRupeeStr(data.totalLiabilitiesAndEquity)}
          </div>
        </div>
      )}

      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-2.5 px-4">Account</th>
                <th className="py-2.5 px-4 text-right">Balance</th>
                {hasCompare && <th className="py-2.5 px-4 text-right">Compare</th>}
              </tr>
            </thead>
            <tbody>
              {/* Assets */}
              <tr className="bg-[var(--bg-elevated)]/60 border-b border-[var(--border-subtle)]">
                <td
                  colSpan={hasCompare ? 3 : 2}
                  className="py-2 px-4 text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--text-main)]"
                >
                  Assets
                </td>
              </tr>
              {data.assets.rows.length === 0 ? (
                <tr className="border-b border-[var(--border-subtle)]/50">
                  <td
                    colSpan={hasCompare ? 3 : 2}
                    className="py-2 px-4 text-xs text-[var(--text-muted)] italic"
                  >
                    No asset balances
                  </td>
                </tr>
              ) : (
                renderAccountRows(data.assets.rows)
              )}
              <tr className="border-b-2 border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-xs font-bold">
                <td className="py-2.5 px-4 text-[var(--text-main)]">Total Assets</td>
                <td className="py-2.5 px-4 text-right font-mono text-[var(--text-main)]">
                  {formatRupeeStr(data.assets.total)}
                </td>
                {hasCompare && (
                  <td className="py-2.5 px-4 text-right font-mono text-[var(--text-muted)]">
                    {formatRupeeStr(data.assets.compareTotal ?? "0.00")}
                  </td>
                )}
              </tr>

              {/* Liabilities */}
              <tr className="bg-[var(--bg-elevated)]/60 border-b border-[var(--border-subtle)]">
                <td
                  colSpan={hasCompare ? 3 : 2}
                  className="py-2 px-4 text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--text-main)]"
                >
                  Liabilities
                </td>
              </tr>
              {data.liabilities.rows.length === 0 ? (
                <tr className="border-b border-[var(--border-subtle)]/50">
                  <td
                    colSpan={hasCompare ? 3 : 2}
                    className="py-2 px-4 text-xs text-[var(--text-muted)] italic"
                  >
                    No liability balances
                  </td>
                </tr>
              ) : (
                renderAccountRows(data.liabilities.rows)
              )}
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-xs font-semibold">
                <td className="py-2 px-4 text-[var(--text-muted)]">
                  Total Liabilities
                </td>
                <td className="py-2 px-4 text-right font-mono text-[var(--text-main)]">
                  {formatRupeeStr(data.liabilities.total)}
                </td>
                {hasCompare && (
                  <td className="py-2 px-4 text-right font-mono text-[var(--text-muted)]">
                    {formatRupeeStr(data.liabilities.compareTotal ?? "0.00")}
                  </td>
                )}
              </tr>

              {/* Equity */}
              <tr className="bg-[var(--bg-elevated)]/60 border-b border-[var(--border-subtle)]">
                <td
                  colSpan={hasCompare ? 3 : 2}
                  className="py-2 px-4 text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--text-main)]"
                >
                  Equity
                </td>
              </tr>
              {renderAccountRows(data.equity.rows)}
              {data.equity.computedLines.map((c) => (
                <tr
                  key={c.key}
                  className="border-b border-[var(--border-subtle)]/50 bg-[var(--bg-elevated)]/20"
                >
                  <td className="py-2 px-4 text-xs">
                    <span className="font-medium text-[var(--text-main)]">
                      {c.label}
                    </span>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      Profit that has not yet been moved to retained earnings
                    </span>
                  </td>
                  <td
                    className={`py-2 px-4 text-right font-mono text-xs ${
                      c.balancePaise < 0
                        ? "text-rose-600"
                        : "text-[var(--text-main)]"
                    }`}
                  >
                    {formatRupeeStr(c.balance)}
                  </td>
                  {hasCompare && (
                    <td className="py-2 px-4 text-right font-mono text-xs text-[var(--text-muted)]">
                      {formatRupeeStr(c.compareBalance ?? "0.00")}
                    </td>
                  )}
                </tr>
              ))}
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-xs font-semibold">
                <td className="py-2 px-4 text-[var(--text-muted)]">Total Equity</td>
                <td className="py-2 px-4 text-right font-mono text-[var(--text-main)]">
                  {formatRupeeStr(data.equity.total)}
                </td>
                {hasCompare && (
                  <td className="py-2 px-4 text-right font-mono text-[var(--text-muted)]">
                    {formatRupeeStr(data.equity.compareTotal ?? "0.00")}
                  </td>
                )}
              </tr>

              <tr className="bg-[#6B5B7B]/10 text-xs font-bold">
                <td className="py-3 px-4 text-[var(--text-main)]">
                  Total Liabilities &amp; Equity
                </td>
                <td className="py-3 px-4 text-right font-mono text-[var(--text-main)]">
                  {formatRupeeStr(data.totalLiabilitiesAndEquity)}
                </td>
                {hasCompare && (
                  <td className="py-3 px-4 text-right font-mono text-[var(--text-muted)]">
                    {formatRupeeStr(
                      data.compareTotalLiabilitiesAndEquity ?? "0.00"
                    )}
                  </td>
                )}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
