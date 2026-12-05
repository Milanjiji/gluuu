"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Info } from "lucide-react";
import { InvoiceStatusBadge } from "@/components/accounting/accounting-ui";
import { formatINR, formatIsoDate } from "@/components/accounting/format";

export interface Gstr1RateRow {
  gst_rate: number;
  invoice_count: number;
  taxable_value: number;
  igst_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  total_tax: number;
}

export interface Gstr1RateInvoiceRow {
  invoice_id: string;
  invoice_number: string;
  issue_date: string;
  customer_name: string;
  status: string;
  taxable_value: number;
  tax_amount: number;
}

export interface Gstr1InvoiceDetailRow {
  invoice_id: string;
  invoice_number: string;
  issue_date: string;
  customer_name: string;
  customer_gstin: string | null;
  is_inter_state: boolean;
  taxable_value: number;
  tax_amount: number;
  total: number;
  place_of_supply: string;
}

export interface Gstr1Data {
  range: { from: string; to: string };
  summary_by_rate: Gstr1RateRow[];
  by_rate_invoices: Record<string, Gstr1RateInvoiceRow[]>;
  b2b: Gstr1InvoiceDetailRow[];
  b2c: Gstr1InvoiceDetailRow[];
  totals: {
    taxable_value: number;
    igst: number;
    cgst: number;
    sgst: number;
    total_tax: number;
    invoice_count: number;
    credit_notes_total: number;
  };
  nil_rated: {
    taxable_value: number;
  };
}

export interface Gstr3bData {
  range: { from: string; to: string };
  outward: {
    taxable_value: number;
    zero_rated: number;
    nil_exempt: number;
    total: number;
    igst: number;
    cgst: number;
    sgst: number;
    total_tax: number;
    cess: number;
  };
  outward_invoices: Array<{
    invoice_id: string;
    invoice_number: string;
    issue_date: string;
    customer_name: string;
    status: string;
    is_inter_state: boolean;
    taxable_value: number;
    tax_amount: number;
    total: number;
  }>;
  itc: {
    total: number;
    by_category: Record<string, number>;
  };
  net_payable: number;
  reverse_charge: {
    taxable: number;
    tax: number;
  };
}

function CaBanner({ text }: { text: string }) {
  return (
    <div className="p-4 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/10 flex items-start gap-3">
      <Info className="w-4 h-4 text-[#6B5B7B] mt-0.5 shrink-0" />
      <p className="text-xs text-[var(--text-main)]">{text}</p>
    </div>
  );
}

function PaginatedSupplyCard({
  title,
  rows,
  isB2b,
}: {
  title: string;
  rows: Gstr1InvoiceDetailRow[];
  isB2b: boolean;
}) {
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const slice = rows.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
          {title}
        </h2>
        <span className="text-[11px] font-mono text-[var(--text-muted)]">
          {rows.length} {rows.length === 1 ? "invoice" : "invoices"}
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)] py-6 text-center">
          No invoices in this category for the selected range.
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase text-[10px]">
                  <th className="py-2 pr-3">Invoice #</th>
                  <th className="py-2 px-2">Date</th>
                  <th className="py-2 px-2">Customer</th>
                  <th className="py-2 px-2">GSTIN</th>
                  <th className="py-2 px-2 text-right">Taxable</th>
                  <th className="py-2 px-2 text-right">Tax</th>
                  <th className="py-2 pl-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {slice.map((row) => (
                  <tr
                    key={row.invoice_id}
                    className="hover:bg-[var(--bg-elevated)]/40 transition-colors"
                  >
                    <td className="py-2 pr-3 font-mono font-semibold">
                      <Link
                        href={`/accounting/invoices/${row.invoice_id}`}
                        className="text-[#6B5B7B] hover:underline"
                      >
                        {row.invoice_number}
                      </Link>
                    </td>
                    <td className="py-2 px-2 font-mono text-[var(--text-muted)] whitespace-nowrap">
                      {formatIsoDate(row.issue_date)}
                    </td>
                    <td className="py-2 px-2 max-w-[140px] truncate">
                      <Link
                        href="/accounting/customers"
                        className="text-[var(--text-main)] hover:text-[#6B5B7B] hover:underline"
                      >
                        {row.customer_name}
                      </Link>
                    </td>
                    <td className="py-2 px-2 font-mono text-[var(--text-muted)]">
                      {isB2b ? row.customer_gstin || "—" : "—"}
                    </td>
                    <td className="py-2 px-2 font-mono text-right">
                      {formatINR(row.taxable_value)}
                    </td>
                    <td className="py-2 px-2 font-mono text-right text-[var(--text-muted)]">
                      {formatINR(row.tax_amount)}
                    </td>
                    <td className="py-2 pl-2 font-mono text-right font-semibold">
                      {formatINR(row.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                Page {safePage} of {totalPages}
              </span>
              <div className="flex items-center gap-1 font-mono">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function Gstr1View({ data }: { data: Gstr1Data }) {
  const [expandedRate, setExpandedRate] = useState<number | null>(null);

  const toggleRate = (rate: number) => {
    setExpandedRate((prev) => (prev === rate ? null : rate));
  };

  return (
    <div className="space-y-6">
      <CaBanner text="GSTR-1 summary for filing — verify with your CA before submission on the GST portal." />

      {/* Summary of outward supplies */}
      <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Summary of Outward Supplies
          </h2>
          <div className="flex items-center gap-3 text-[11px] font-mono text-[var(--text-muted)]">
            <span>Nil-rated: {formatINR(data.nil_rated.taxable_value)}</span>
            {data.totals.credit_notes_total > 0 && (
              <span className="text-rose-600">
                Cancelled / Credit Notes:{" "}
                {formatINR(data.totals.credit_notes_total)}
              </span>
            )}
          </div>
        </div>

        {data.summary_by_rate.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-8 text-center">
            No billable outward supplies in the selected date range.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase text-[10px]">
                  <th className="py-2.5 pr-3">Rate</th>
                  <th className="py-2.5 px-3 text-right">Taxable Value</th>
                  <th className="py-2.5 px-3 text-right">IGST</th>
                  <th className="py-2.5 px-3 text-right">CGST</th>
                  <th className="py-2.5 px-3 text-right">SGST</th>
                  <th className="py-2.5 px-3 text-right">Total Tax</th>
                  <th className="py-2.5 pl-3 text-right">Invoices</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {data.summary_by_rate.map((row) => {
                  const isOpen = expandedRate === row.gst_rate;
                  const bucketInvoices =
                    data.by_rate_invoices[String(row.gst_rate)] || [];

                  return (
                    <React.Fragment key={row.gst_rate}>
                      <tr className="hover:bg-[var(--bg-elevated)]/40 transition-colors">
                        <td className="py-3 pr-3">
                          <button
                            type="button"
                            onClick={() => toggleRate(row.gst_rate)}
                            className="inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {isOpen ? (
                              <ChevronDown className="w-3.5 h-3.5 text-[#6B5B7B]" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                            )}
                            <span className="px-2 py-0.5 rounded-[2px] text-[10px] font-mono font-semibold bg-[#6B5B7B]/10 text-[#6B5B7B]">
                              {row.gst_rate}%
                            </span>
                          </button>
                        </td>
                        <td className="py-3 px-3 text-right font-mono">
                          <button
                            type="button"
                            onClick={() => toggleRate(row.gst_rate)}
                            className="text-[#6B5B7B] hover:underline cursor-pointer"
                          >
                            {formatINR(row.taxable_value)}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-right font-mono">
                          <button
                            type="button"
                            onClick={() => toggleRate(row.gst_rate)}
                            className="text-[#6B5B7B] hover:underline cursor-pointer"
                          >
                            {formatINR(row.igst_amount)}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-right font-mono">
                          <button
                            type="button"
                            onClick={() => toggleRate(row.gst_rate)}
                            className="text-[#6B5B7B] hover:underline cursor-pointer"
                          >
                            {formatINR(row.cgst_amount)}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-right font-mono">
                          <button
                            type="button"
                            onClick={() => toggleRate(row.gst_rate)}
                            className="text-[#6B5B7B] hover:underline cursor-pointer"
                          >
                            {formatINR(row.sgst_amount)}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold">
                          <button
                            type="button"
                            onClick={() => toggleRate(row.gst_rate)}
                            className="text-[#6B5B7B] hover:underline cursor-pointer"
                          >
                            {formatINR(row.total_tax)}
                          </button>
                        </td>
                        <td className="py-3 pl-3 text-right font-mono">
                          <button
                            type="button"
                            onClick={() => toggleRate(row.gst_rate)}
                            className="text-[#6B5B7B] hover:underline font-semibold cursor-pointer"
                          >
                            {row.invoice_count}
                          </button>
                        </td>
                      </tr>

                      {isOpen && (
                        <tr>
                          <td
                            colSpan={7}
                            className="bg-[var(--bg-elevated)]/40 px-4 py-3 animate-slide-down"
                          >
                            <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead>
                                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase text-[10px]">
                                    <th className="py-2 px-3">Invoice #</th>
                                    <th className="py-2 px-3">Date</th>
                                    <th className="py-2 px-3">Customer</th>
                                    <th className="py-2 px-3 text-right">
                                      Taxable
                                    </th>
                                    <th className="py-2 px-3 text-right">
                                      Tax
                                    </th>
                                    <th className="py-2 px-3">Status</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--border-subtle)]">
                                  {bucketInvoices.map((inv) => (
                                    <tr key={inv.invoice_id}>
                                      <td className="py-2 px-3 font-mono font-semibold">
                                        <Link
                                          href={`/accounting/invoices/${inv.invoice_id}`}
                                          className="text-[#6B5B7B] hover:underline"
                                        >
                                          {inv.invoice_number}
                                        </Link>
                                      </td>
                                      <td className="py-2 px-3 font-mono text-[var(--text-muted)]">
                                        {formatIsoDate(inv.issue_date)}
                                      </td>
                                      <td className="py-2 px-3">
                                        <Link
                                          href="/accounting/customers"
                                          className="text-[var(--text-main)] hover:text-[#6B5B7B] hover:underline"
                                        >
                                          {inv.customer_name}
                                        </Link>
                                      </td>
                                      <td className="py-2 px-3 font-mono text-right">
                                        {formatINR(inv.taxable_value)}
                                      </td>
                                      <td className="py-2 px-3 font-mono text-right">
                                        {formatINR(inv.tax_amount)}
                                      </td>
                                      <td className="py-2 px-3">
                                        <InvoiceStatusBadge
                                          status={inv.status}
                                        />
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[var(--border-subtle)] font-bold text-xs">
                  <td className="py-3 pr-3 font-mono uppercase">Total</td>
                  <td className="py-3 px-3 text-right font-mono">
                    {formatINR(data.totals.taxable_value)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono">
                    {formatINR(data.totals.igst)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono">
                    {formatINR(data.totals.cgst)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono">
                    {formatINR(data.totals.sgst)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono">
                    {formatINR(data.totals.total_tax)}
                  </td>
                  <td className="py-3 pl-3 text-right font-mono">
                    {data.totals.invoice_count}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* B2B & B2C side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <PaginatedSupplyCard
          title="B2B Invoices (with GSTIN)"
          rows={data.b2b}
          isB2b
        />
        <PaginatedSupplyCard
          title="B2C Invoices"
          rows={data.b2c}
          isB2b={false}
        />
      </div>
    </div>
  );
}

export function Gstr3bView({ data }: { data: Gstr3bData }) {
  const [outwardExpanded, setOutwardExpanded] = useState(false);

  const itcRows = Object.entries(data.itc.by_category);

  return (
    <div className="space-y-6">
      <CaBanner text="GSTR-3B summary for filing — verify with your CA before submission on the GST portal." />

      {/* Net GST Payable Hero Card */}
      <section className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {data.net_payable < 0 ? "GST Credit" : "Net GST Payable"}
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1 font-mono">
            Output tax {formatINR(data.outward.total_tax)} − ITC{" "}
            {formatINR(data.itc.total)}
          </p>
        </div>
        <div
          className={`text-3xl font-bold font-mono ${
            data.net_payable > 0 ? "text-rose-600" : "text-emerald-600"
          }`}
        >
          {formatINR(Math.abs(data.net_payable))}
        </div>
      </section>

      {/* 3.1 Outward taxable supplies */}
      <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
            3.1 Outward Taxable Supplies
          </h2>
          <button
            type="button"
            onClick={() => setOutwardExpanded((p) => !p)}
            className="text-xs font-mono text-[#6B5B7B] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            {outwardExpanded ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
            <span>{data.outward_invoices.length} invoices</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase text-[10px]">
                <th className="py-2 pr-3">Particulars</th>
                <th className="py-2 pl-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {[
                { label: "Taxable Value", value: data.outward.taxable_value },
                { label: "Nil / Exempt", value: data.outward.nil_exempt },
                { label: "IGST", value: data.outward.igst },
                { label: "CGST", value: data.outward.cgst },
                { label: "SGST", value: data.outward.sgst },
                { label: "Total Tax", value: data.outward.total_tax },
              ].map((row) => (
                <tr key={row.label}>
                  <td className="py-2.5 pr-3 text-[var(--text-main)]">
                    {row.label}
                  </td>
                  <td className="py-2.5 pl-3 text-right font-mono">
                    <button
                      type="button"
                      onClick={() => setOutwardExpanded((p) => !p)}
                      className="text-[#6B5B7B] hover:underline cursor-pointer"
                    >
                      {formatINR(row.value)}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[var(--border-subtle)] font-bold text-xs">
                <td className="py-3 pr-3">Total Outward Value (Taxable + Tax)</td>
                <td className="py-3 pl-3 text-right font-mono text-emerald-600">
                  {formatINR(data.outward.total)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {outwardExpanded && (
          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 p-3 animate-slide-down">
            {data.outward_invoices.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] text-center py-4">
                No outward invoices in range.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase text-[10px]">
                      <th className="py-2 px-2">Invoice #</th>
                      <th className="py-2 px-2">Date</th>
                      <th className="py-2 px-2">Customer</th>
                      <th className="py-2 px-2 text-right">Taxable</th>
                      <th className="py-2 px-2 text-right">Tax</th>
                      <th className="py-2 px-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {data.outward_invoices.map((inv) => (
                      <tr key={inv.invoice_id}>
                        <td className="py-2 px-2 font-mono font-semibold">
                          <Link
                            href={`/accounting/invoices/${inv.invoice_id}`}
                            className="text-[#6B5B7B] hover:underline"
                          >
                            {inv.invoice_number}
                          </Link>
                        </td>
                        <td className="py-2 px-2 font-mono text-[var(--text-muted)]">
                          {formatIsoDate(inv.issue_date)}
                        </td>
                        <td className="py-2 px-2">
                          <Link
                            href="/accounting/customers"
                            className="text-[var(--text-main)] hover:text-[#6B5B7B] hover:underline"
                          >
                            {inv.customer_name}
                          </Link>
                        </td>
                        <td className="py-2 px-2 font-mono text-right">
                          {formatINR(inv.taxable_value)}
                        </td>
                        <td className="py-2 px-2 font-mono text-right">
                          {formatINR(inv.tax_amount)}
                        </td>
                        <td className="py-2 px-2">
                          <InvoiceStatusBadge status={inv.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4. Eligible ITC */}
      <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
        <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
          4. Eligible ITC
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase text-[10px]">
                <th className="py-2 pr-3">Expense Category</th>
                <th className="py-2 pl-3 text-right">GST Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {itcRows.map(([cat, amt]) => (
                <tr key={cat}>
                  <td className="py-2.5 pr-3 font-mono uppercase text-[11px] text-[var(--text-main)]">
                    {cat}
                  </td>
                  <td className="py-2.5 pl-3 text-right font-mono text-[var(--text-main)]">
                    {formatINR(amt)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[var(--border-subtle)] font-bold text-xs">
                <td className="py-3 pr-3">Total Eligible ITC</td>
                <td className="py-3 pl-3 text-right font-mono text-[#6B5B7B]">
                  {formatINR(data.itc.total)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <p className="text-[11px] text-[var(--text-muted)] pt-2 border-t border-[var(--border-subtle)]">
          Expenses without GST breakup are excluded — add GST amount when
          recording expenses.
        </p>
      </section>
    </div>
  );
}

export interface TrialBalanceData {
  asof: string;
  rows: Array<{
    account: string;
    debit: number;
    credit: number;
  }>;
  totals: {
    debit: number;
    credit: number;
  };
  difference: number;
  balanced: boolean;
  sources: {
    auto: number;
    journal: number;
  };
}

function getTrialBalanceAccountHref(account: string): string {
  switch (account) {
    case "Sales":
    case "Accounts Receivable":
    case "GST Output":
      return "/accounting/invoices";
    case "Rent":
    case "Salary":
    case "Travel":
    case "Office":
    case "Utilities":
    case "Other":
      return "/accounting/expenses";
    case "Cash":
    case "Bank":
    case "UPI":
      return "/accounting/payments";
    case "Customer Opening Balances":
    case "Vendor Opening Balances":
      return "/accounting/customers";
    default:
      return "/accounting/journal";
  }
}

export function TrialBalanceView({ data }: { data: TrialBalanceData }) {
  return (
    <div className="space-y-6">
      <CaBanner text="Auto-derived from invoices, payments, expenses and journal entries. Verify with your CA." />

      <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Trial Balance
            </h2>
            <span className="px-2 py-0.5 rounded-[2px] text-[10px] font-mono uppercase tracking-wider bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
              As of {formatIsoDate(data.asof)}
            </span>
          </div>
          <span className="text-[11px] font-mono text-[var(--text-muted)]">
            {data.rows.length} accounts ({data.sources.auto} auto ·{" "}
            {data.sources.journal} journal)
          </span>
        </div>

        {data.rows.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-8 text-center">
            No transactions recorded up to {formatIsoDate(data.asof)}.
          </p>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase text-[10px]">
                    <th className="py-2.5 pr-3">Account</th>
                    <th className="py-2.5 px-3 text-right">Debit (₹)</th>
                    <th className="py-2.5 pl-3 text-right">Credit (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.rows.map((row) => (
                    <tr
                      key={row.account}
                      className="hover:bg-[var(--bg-elevated)]/40 transition-colors"
                    >
                      <td className="py-2.5 pr-3 font-medium">
                        <Link
                          href={getTrialBalanceAccountHref(row.account)}
                          className="text-[#6B5B7B] hover:underline"
                        >
                          {row.account}
                        </Link>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[var(--text-main)]">
                        {row.debit > 0 ? formatINR(row.debit) : "—"}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono text-[var(--text-main)]">
                        {row.credit > 0 ? formatINR(row.credit) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[var(--border-strong)] font-bold text-xs">
                    <td className="py-3 pr-3 font-mono uppercase">Total</td>
                    <td className="py-3 px-3 text-right font-mono text-[var(--text-main)]">
                      {formatINR(data.totals.debit)}
                    </td>
                    <td className="py-3 pl-3 text-right font-mono text-[var(--text-main)]">
                      {formatINR(data.totals.credit)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden space-y-2.5">
              {data.rows.map((row) => (
                <div
                  key={row.account}
                  className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 flex items-center justify-between gap-2 text-xs"
                >
                  <Link
                    href={getTrialBalanceAccountHref(row.account)}
                    className="font-medium text-[#6B5B7B] hover:underline"
                  >
                    {row.account}
                  </Link>
                  <div className="text-right font-mono">
                    {row.debit > 0 && (
                      <div className="text-[var(--text-main)]">
                        Dr {formatINR(row.debit)}
                      </div>
                    )}
                    {row.credit > 0 && (
                      <div className="text-[var(--text-muted)]">
                        Cr {formatINR(row.credit)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div className="p-3 rounded-[2px] border-t-2 border-[var(--border-strong)] bg-[var(--bg-elevated)] flex items-center justify-between text-xs font-bold font-mono">
                <span>TOTAL</span>
                <span>
                  Dr {formatINR(data.totals.debit)} · Cr{" "}
                  {formatINR(data.totals.credit)}
                </span>
              </div>
            </div>

            {/* Balance Check Row */}
            {data.balanced ? (
              <div className="p-3 rounded-[2px] border border-emerald-500/30 bg-emerald-500/10 flex items-center gap-2 text-xs font-medium text-emerald-600">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Balanced — debits equal credits</span>
              </div>
            ) : (
              <div className="p-3 rounded-[2px] border border-[#F2C14E]/50 bg-[#F2C14E]/10 flex items-start gap-2 text-xs text-[#28282E] dark:text-[#F2C14E]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Difference {formatINR(Math.abs(data.difference))} (
                  {data.difference > 0 ? "Dr" : "Cr"}) — record Capital, Drawings
                  or Opening Balances via Journal entries to balance.
                </span>
              </div>
            )}

            <p className="text-[11px] text-[var(--text-muted)]">
              Expense category amounts include GST by design.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
