"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Download, Printer } from "lucide-react";
import { formatIsoDate } from "@/components/accounting/format";
import { fromPaise } from "@/lib/accounting/money";
import type { AccountType } from "@/lib/accounting/chart";
import type { TrialBalanceResult, TrialBalanceRow } from "@/lib/accounting/reports";

const TYPE_GROUPS: { type: AccountType; label: string }[] = [
  { type: "asset", label: "Assets" },
  { type: "liability", label: "Liabilities" },
  { type: "equity", label: "Equity" },
  { type: "income", label: "Income" },
  { type: "expense", label: "Expenses" },
];

function formatRupeeStr(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num) || num === 0) return "—";
  return `₹${num.toLocaleString("en-IN", {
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

export function TrialBalanceView({ data }: { data: TrialBalanceResult }) {
  const isPeriod = data.from !== null;

  const grouped = TYPE_GROUPS.map((g) => {
    const rows = data.rows.filter((r) => r.type === g.type);
    const debitPaise = rows.reduce((acc, r) => acc + r.debitPaise, 0);
    const creditPaise = rows.reduce((acc, r) => acc + r.creditPaise, 0);
    const periodDebitPaise = rows.reduce(
      (acc, r) => acc + (r.periodDebitPaise ?? 0),
      0
    );
    const periodCreditPaise = rows.reduce(
      (acc, r) => acc + (r.periodCreditPaise ?? 0),
      0
    );
    return {
      ...g,
      rows,
      debit: fromPaise(debitPaise),
      credit: fromPaise(creditPaise),
      periodDebit: fromPaise(periodDebitPaise),
      periodCredit: fromPaise(periodCreditPaise),
    };
  }).filter((g) => g.rows.length > 0);

  const ledgerHref = (row: TrialBalanceRow) => {
    const qs = new URLSearchParams();
    if (data.from) qs.set("from", data.from);
    qs.set("to", data.asof);
    return `/accounting/accounts/${row.accountId}/ledger?${qs.toString()}`;
  };

  const handleExportCsv = () => {
    const lines: string[] = [];
    if (isPeriod) {
      lines.push(
        "Type,Code,Account,Opening Balance,Opening Side,Period Debit,Period Credit,Closing Debit,Closing Credit,Closing Balance,Closing Side"
      );
      for (const r of data.rows) {
        lines.push(
          [
            r.type,
            csvCell(r.code),
            csvCell(r.name),
            r.openingBalance ?? "0.00",
            r.openingSide ?? "Dr",
            r.periodDebit ?? "0.00",
            r.periodCredit ?? "0.00",
            r.debit,
            r.credit,
            r.closingBalance,
            r.closingSide,
          ].join(",")
        );
      }
      lines.push(
        [
          "TOTAL",
          "",
          "",
          "",
          "",
          data.totals.periodDebit ?? "0.00",
          data.totals.periodCredit ?? "0.00",
          data.totals.debit,
          data.totals.credit,
          "",
          "",
        ].join(",")
      );
    } else {
      lines.push("Type,Code,Account,Debit,Credit,Closing Balance,Side");
      for (const r of data.rows) {
        lines.push(
          [
            r.type,
            csvCell(r.code),
            csvCell(r.name),
            r.debit,
            r.credit,
            r.closingBalance,
            r.closingSide,
          ].join(",")
        );
      }
      lines.push(
        ["TOTAL", "", "", data.totals.debit, data.totals.credit, "", ""].join(",")
      );
    }

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gluuu-trial-balance-${data.asof}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Balance Status Banner */}
      {data.balanced ? (
        <div className="p-3 rounded-[2px] border border-emerald-500/30 bg-emerald-500/10 flex items-center justify-between gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Balanced — total debits equal total credits.</span>
          </div>
          <span className="font-mono text-[11px]">
            ₹{Number(data.totals.debit).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
          </span>
        </div>
      ) : (
        <div className="p-3 rounded-[2px] border border-rose-500/40 bg-rose-500/10 flex items-center gap-2 text-xs font-medium text-rose-700 dark:text-rose-400">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Not balanced by ₹
            {Number(data.difference).toLocaleString("en-IN", {
              minimumFractionDigits: 2,
            })}
          </span>
        </div>
      )}

      <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Trial Balance
            </h2>
            <span className="px-2 py-0.5 rounded-[2px] text-[10px] font-mono uppercase tracking-wider bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
              {data.from
                ? `${formatIsoDate(data.from)} → ${formatIsoDate(data.asof)}`
                : `As of ${formatIsoDate(data.asof)}`}
            </span>
            <span className="text-[11px] font-mono text-[var(--text-muted)]">
              {data.rows.length} accounts
            </span>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={data.rows.length === 0}
              className="px-2.5 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-2.5 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {data.rows.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-8 text-center">
            No ledger postings recorded up to {formatIsoDate(data.asof)}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase text-[10px]">
                  <th className="py-2.5 pr-3 w-20">Code</th>
                  <th className="py-2.5 px-3">Account</th>
                  {isPeriod && (
                    <>
                      <th className="py-2.5 px-3 text-right">Opening</th>
                      <th className="py-2.5 px-3 text-right">Period Dr</th>
                      <th className="py-2.5 px-3 text-right">Period Cr</th>
                    </>
                  )}
                  <th className="py-2.5 px-3 text-right">Debit</th>
                  <th className="py-2.5 pl-3 text-right">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {grouped.map((group) => (
                  <React.Fragment key={group.type}>
                    <tr className="bg-[var(--bg-elevated)]/60">
                      <td
                        colSpan={isPeriod ? 7 : 4}
                        className="py-2 px-3 text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]"
                      >
                        {group.label}
                      </td>
                    </tr>
                    {group.rows.map((row) => (
                      <tr
                        key={row.accountId}
                        className="hover:bg-[var(--bg-elevated)]/30 transition-colors"
                      >
                        <td className="py-2 pr-3 font-mono text-[var(--text-muted)]">
                          {row.code}
                        </td>
                        <td className="py-2 px-3 font-medium">
                          <Link
                            href={ledgerHref(row)}
                            className="text-[#6B5B7B] hover:underline"
                          >
                            {row.name}
                          </Link>
                        </td>
                        {isPeriod && (
                          <>
                            <td className="py-2 px-3 text-right font-mono text-[var(--text-muted)]">
                              {Number(row.openingBalance ?? "0") > 0
                                ? `${formatRupeeStr(row.openingBalance ?? "0")} ${row.openingSide}`
                                : "—"}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-[var(--text-main)]">
                              {formatRupeeStr(row.periodDebit ?? "0")}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-[var(--text-main)]">
                              {formatRupeeStr(row.periodCredit ?? "0")}
                            </td>
                          </>
                        )}
                        <td className="py-2 px-3 text-right font-mono text-[var(--text-main)]">
                          {formatRupeeStr(row.debit)}
                        </td>
                        <td className="py-2 pl-3 text-right font-mono text-[var(--text-main)]">
                          {formatRupeeStr(row.credit)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-[var(--bg-elevated)]/25 font-semibold text-[11px]">
                      <td colSpan={2} className="py-2 px-3 text-right text-[var(--text-muted)]">
                        {group.label} Subtotal
                      </td>
                      {isPeriod && (
                        <>
                          <td className="py-2 px-3 text-right font-mono text-[var(--text-muted)]">
                            —
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-[var(--text-main)]">
                            {formatRupeeStr(group.periodDebit)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-[var(--text-main)]">
                            {formatRupeeStr(group.periodCredit)}
                          </td>
                        </>
                      )}
                      <td className="py-2 px-3 text-right font-mono text-[var(--text-main)]">
                        {formatRupeeStr(group.debit)}
                      </td>
                      <td className="py-2 pl-3 text-right font-mono text-[var(--text-main)]">
                        {formatRupeeStr(group.credit)}
                      </td>
                    </tr>
                  </React.Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[var(--border-strong)] font-bold text-xs bg-[var(--bg-elevated)]/40">
                  <td colSpan={2} className="py-3 px-3 font-mono uppercase">
                    Total
                  </td>
                  {isPeriod && (
                    <>
                      <td className="py-3 px-3 text-right font-mono text-[var(--text-muted)]">
                        —
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[var(--text-main)]">
                        {formatRupeeStr(data.totals.periodDebit ?? "0")}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[var(--text-main)]">
                        {formatRupeeStr(data.totals.periodCredit ?? "0")}
                      </td>
                    </>
                  )}
                  <td className="py-3 px-3 text-right font-mono text-[var(--text-main)]">
                    {formatRupeeStr(data.totals.debit)}
                  </td>
                  <td className="py-3 pl-3 text-right font-mono text-[var(--text-main)]">
                    {formatRupeeStr(data.totals.credit)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
