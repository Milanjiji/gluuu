"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { formatIsoDate } from "@/components/accounting/format";
import type { InventoryValuationResult } from "@/lib/accounting/reports";

function formatRupeeStr(val: string | null): string {
  if (val === null) return "—";
  const num = Number(val);
  if (!Number.isFinite(num)) return "—";
  const neg = num < 0;
  return `${neg ? "-" : ""}₹${Math.abs(num).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function InventoryValuationView({
  data,
}: {
  data: InventoryValuationResult;
}) {
  return (
    <div className="space-y-4">
      {/* Match status banner */}
      {data.matches ? (
        <div className="px-4 py-3 rounded-[2px] border border-emerald-500/30 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-300">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Inventory valuation matches the Inventory ledger account as of{" "}
              {formatIsoDate(data.asof)}.
            </span>
          </div>
          <div className="font-mono font-semibold">
            Total: {formatRupeeStr(data.totalValue)} = Ledger:{" "}
            {formatRupeeStr(data.ledgerInventory)}
          </div>
        </div>
      ) : (
        <div className="px-4 py-3 rounded-[2px] border border-rose-500/30 bg-rose-500/10 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Inventory valuation ({formatRupeeStr(data.totalValue)}) does not
              match the Inventory ledger balance ({formatRupeeStr(data.ledgerInventory)}).
            </span>
          </div>
          <div className="font-mono font-semibold">
            Difference: {formatRupeeStr(data.difference)}
          </div>
        </div>
      )}

      {/* Valuation table */}
      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-2.5 px-4">Item</th>
                <th className="py-2.5 px-4 text-right">Quantity</th>
                <th className="py-2.5 px-4 text-right">Average Cost</th>
                <th className="py-2.5 px-4 text-right">Stock Value</th>
                <th className="py-2.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {data.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-8 px-4 text-center text-[var(--text-muted)]"
                  >
                    No stock-tracked items found as of {formatIsoDate(data.asof)}.
                  </td>
                </tr>
              ) : (
                data.rows.map((row) => (
                  <tr
                    key={row.itemId}
                    className="hover:bg-[var(--bg-elevated)]/60 transition-colors"
                  >
                    <td className="py-2.5 px-4 font-medium text-[var(--text-main)]">
                      <Link
                        href="/accounting/items"
                        className="hover:text-[#6B5B7B] transition-colors"
                      >
                        {row.name}
                      </Link>
                      {!row.isActive && (
                        <span className="ml-2 px-1.5 py-0.5 text-[10px] rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                          Inactive
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-[var(--text-main)]">
                      {row.quantity} {row.unit}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-[var(--text-main)]">
                      {formatRupeeStr(row.averageCost)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-[var(--text-main)]">
                      {formatRupeeStr(row.value)}
                    </td>
                    <td className="py-2.5 px-4">
                      {row.hasEstimated ? (
                        <span className="px-2 py-0.5 text-[10px] font-medium rounded-[2px] bg-[#FEF9EC] text-[#9A6E10] border border-[#F2C14E]/40">
                          Estimated
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 text-[10px] font-medium rounded-[2px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                          Actual
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {data.rows.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-bold">
                  <td className="py-3 px-4 text-[var(--text-main)]">
                    Total Inventory Valuation
                  </td>
                  <td className="py-3 px-4" />
                  <td className="py-3 px-4" />
                  <td className="py-3 px-4 text-right font-mono text-[var(--text-main)]">
                    {formatRupeeStr(data.totalValue)}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-[var(--text-muted)]">
                    Ledger: {formatRupeeStr(data.ledgerInventory)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
