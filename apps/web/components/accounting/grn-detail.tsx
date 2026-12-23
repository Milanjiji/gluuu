"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, FileCheck2, Loader2, PackageCheck, Printer, X } from "lucide-react";
import { formatINR, localTodayIso } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";
import { useToast } from "@/components/ui/toast-provider";

interface GrnDetailData {
  grn: {
    id: string;
    grn_number: string;
    challan_number: string | null;
    status: string;
    grn_date: string;
    notes: string | null;
    contact_name: string;
    contact_phone: string | null;
    contact_gstin: string | null;
    purchase_order_id: string | null;
    purchase_order_number: string | null;
    bill_id: string | null;
    bill_internal_number: string | null;
    bill_status: string | null;
  };
  lines: Array<{
    id: string;
    description: string;
    hsn_code: string | null;
    quantity_received: string | number;
    unit_price: string | number;
    line_total: string | number;
  }>;
}

export function GrnDetail({ grnId }: { grnId: string }) {
  const router = useRouter();
  const toast = useToast();
  const { role } = useActiveBusinessRole();
  const canEdit = role === "owner" || role === "accountant";

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<GrnDetailData | null>(null);
  const [billModalOpen, setBillModalOpen] = useState(false);
  const [billNumber, setBillNumber] = useState("");
  const [billDate, setBillDate] = useState(localTodayIso());
  const [converting, setConverting] = useState(false);

  const loadGrn = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/accounting/grns/${grnId}`, { cache: "no-store" });
      if (res.ok) {
        const d = (await res.json()) as GrnDetailData;
        setData(d);
        setBillNumber(`${d.grn.grn_number}-BILL`);
      }
    } finally {
      setLoading(false);
    }
  }, [grnId]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadGrn(), 0);
    return () => window.clearTimeout(t);
  }, [loadGrn]);

  const handleConvertToBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || converting || !billNumber.trim()) return;
    setConverting(true);
    try {
      const res = await fetch(`/api/accounting/grns/${grnId}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bill_number: billNumber.trim(),
          bill_date: billDate,
          status: "open",
        }),
      });
      const resData = (await res.json().catch(() => ({}))) as {
        bill?: { id: string };
        error?: string;
      };
      if (!res.ok || !resData.bill) {
        toast.show({ title: resData.error || "Could not create bill from GRN", variant: "error" });
        return;
      }
      toast.show({ title: "Bill created from GRN." });
      router.push(`/accounting/bills/${resData.bill.id}`);
    } finally {
      setConverting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading GRN...</span>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 space-y-2">
        <p className="text-sm text-[var(--text-main)]">GRN not found.</p>
        <Link href="/accounting/grns" className="text-xs text-[#6B5B7B] hover:underline">
          ← Back to GRNs
        </Link>
      </div>
    );
  }

  const { grn, lines } = data;
  const totalValue = lines.reduce((acc, l) => acc + Number(l.line_total || 0), 0);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/accounting/grns"
            className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <PackageCheck className="w-4 h-4 text-[#6B5B7B]" />
              <h1 className="text-lg font-semibold font-mono text-[var(--text-main)]">
                {grn.grn_number}
              </h1>
              <span
                className={`px-2 py-0.5 text-[10px] uppercase font-medium rounded-[2px] ${
                  grn.status === "billed"
                    ? "bg-emerald-500/10 text-emerald-700 border border-emerald-500/30"
                    : "bg-[#FEF9EC] text-[#28282E] border border-[#F2C14E]"
                }`}
              >
                {grn.status === "received" ? "Unbilled (Stock Added)" : grn.status}
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Received on {grn.grn_date}
              {grn.challan_number ? ` • Challan # ${grn.challan_number}` : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/accounting/items/labels?grnId=${grn.id}`}
            className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Labels</span>
          </Link>
          {grn.purchase_order_id && (
            <Link
              href={`/accounting/purchase-orders/${grn.purchase_order_id}`}
              className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium"
            >
              PO: {grn.purchase_order_number || "View"}
            </Link>
          )}
          {grn.status === "received" && canEdit && (
            <button
              type="button"
              onClick={() => setBillModalOpen(true)}
              className="px-3.5 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Create Bill from GRN</span>
            </button>
          )}
          {grn.bill_id && (
            <Link
              href={`/accounting/bills/${grn.bill_id}`}
              className="px-3.5 py-1.5 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <span>Open Bill ({grn.bill_internal_number || "View"}) →</span>
            </Link>
          )}
        </div>
      </div>

      <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
        <div className="flex flex-wrap justify-between gap-4 text-xs border-b border-[var(--border-subtle)] pb-4">
          <div>
            <p className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Supplier</p>
            <p className="text-sm font-semibold text-[var(--text-main)]">{grn.contact_name}</p>
            {grn.contact_gstin && (
              <p className="font-mono text-[11px] text-[var(--text-muted)]">
                GSTIN: {grn.contact_gstin}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="text-[10px] font-mono uppercase text-[var(--text-muted)]">
              Received Stock Value (Excl. GST)
            </p>
            <p className="text-lg font-mono font-bold text-[var(--text-main)]">
              {formatINR(totalValue)}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto border border-[var(--border-subtle)] rounded-[2px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                <th className="py-2 px-3 w-10">#</th>
                <th className="py-2 px-3">Item &amp; Description</th>
                <th className="py-2 px-3">HSN/SAC</th>
                <th className="py-2 px-3 text-right">Qty Received</th>
                <th className="py-2 px-3 text-right">Agreed Rate</th>
                <th className="py-2 px-3 text-right">Line Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {lines.map((l, idx) => (
                <tr key={l.id}>
                  <td className="py-2.5 px-3 font-mono text-[var(--text-muted)]">{idx + 1}</td>
                  <td className="py-2.5 px-3 font-medium text-[var(--text-main)]">{l.description}</td>
                  <td className="py-2.5 px-3 font-mono text-[var(--text-muted)]">
                    {l.hsn_code || "—"}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold">
                    {Number(l.quantity_received)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono">
                    {formatINR(Number(l.unit_price))}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold">
                    {formatINR(Number(l.line_total))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {grn.notes && (
          <p className="text-xs text-[var(--text-muted)]">
            <span className="font-semibold text-[var(--text-main)]">Notes:</span> {grn.notes}
          </p>
        )}
      </div>

      {billModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-main)]">
                  Create Bill from {grn.grn_number}
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Stock was already added by this GRN. Creating the Bill records GST and Amount Due without adding stock twice.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBillModalOpen(false)}
                className="p-1 text-[var(--text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConvertToBill} className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Supplier Invoice / Bill Number *
                </label>
                <input
                  type="text"
                  required
                  value={billNumber}
                  onChange={(e) => setBillNumber(e.target.value)}
                  placeholder="Enter supplier's tax invoice number"
                  className="w-full px-3 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Bill Date *
                </label>
                <input
                  type="date"
                  required
                  value={billDate}
                  onChange={(e) => setBillDate(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBillModalOpen(false)}
                  className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={converting}
                  className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {converting ? "Creating..." : "Create Bill"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
