"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Loader2, Settings, X } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";

export interface PoBusinessSettings {
  business_name?: string | null;
  business_address?: string | null;
  business_gstin?: string | null;
  business_phone?: string | null;
  business_email?: string | null;
  business_state?: string | null;
  business_logo_url?: string | null;
  order_default_terms?: string | null;
}

export function getMissingBusinessDetails(settings: PoBusinessSettings | null): string[] {
  if (!settings) return ["Business Name", "Business Address", "Company Logo"];
  const missing: string[] = [];
  if (!settings.business_name?.trim()) missing.push("Business Name");
  if (!settings.business_address?.trim()) missing.push("Business Address");
  if (!settings.business_logo_url?.trim()) missing.push("Company Logo");
  return missing;
}

export function BusinessDetailsWarningBanner({
  settings,
}: {
  settings: PoBusinessSettings | null;
}) {
  const missing = getMissingBusinessDetails(settings);
  if (missing.length === 0) return null;

  return (
    <div className="p-3.5 rounded-[2px] border border-[#F2C14E] bg-[#FEF9EC] text-[#28282E] flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <AlertTriangle className="w-4 h-4 text-[#B8891B] shrink-0 mt-0.5" />
        <div className="text-xs space-y-0.5">
          <p className="font-semibold">
            Your business details haven&apos;t been set up completely yet
          </p>
          <p className="text-[#555562]">
            Missing: <span className="font-medium">{missing.join(", ")}</span>. Add them in Business Settings so your logo, name, and address appear automatically on Purchase Orders.
          </p>
        </div>
      </div>
      <Link
        href="/accounting/settings"
        className="px-3 py-1.5 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors"
      >
        <Settings className="w-3.5 h-3.5" />
        <span>Set up Business Details</span>
      </Link>
    </div>
  );
}

export function PoStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    draft: "bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)]",
    confirmed: "bg-[#F4F0F7] text-[#6B5B7B] border border-[#6B5B7B]/40",
    closed: "bg-emerald-500/10 text-emerald-700 border border-emerald-500/30",
    cancelled: "bg-rose-500/10 text-rose-700 border border-rose-500/30",
  };
  return (
    <span
      className={`px-2 py-0.5 text-[11px] font-medium uppercase rounded-[2px] ${
        styles[status] || styles.draft
      }`}
    >
      {status}
    </span>
  );
}

export interface PoConvertLine {
  id: string;
  description: string;
  quantity: string | number;
  billed_quantity?: string | number;
  remaining_quantity?: string | number;
  invoiced_qty?: string | number;
}

export function getPoLineRemaining(ln: {
  quantity: string | number;
  billed_quantity?: string | number;
  remaining_quantity?: string | number;
  invoiced_qty?: string | number;
}): number {
  if (ln.remaining_quantity !== undefined && ln.remaining_quantity !== null) {
    return Math.max(0, Number(ln.remaining_quantity));
  }
  const already = Number(ln.billed_quantity ?? ln.invoiced_qty ?? 0);
  return Math.max(0, Number(ln.quantity) - already);
}

export function PoReceiveAndBillModal({
  orderId,
  orderNumber,
  lines,
  existingBillCount = 0,
  onClose,
  onSuccess,
}: {
  orderId: string;
  orderNumber: string;
  lines: PoConvertLine[];
  existingBillCount?: number;
  onClose: () => void;
  onSuccess: (billId: string) => void;
}) {
  const toast = useToast();
  const defaultSeq =
    existingBillCount > 0
      ? existingBillCount + 1
      : lines.some((l) => Number(l.billed_quantity ?? 0) > 0)
        ? 2
        : 1;
  const [billNumber, setBillNumber] = useState(
    defaultSeq > 1 ? `${orderNumber}-BILL-${defaultSeq}` : `${orderNumber}-BILL`
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [qtys, setQtys] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const ln of lines) {
      init[ln.id] = String(getPoLineRemaining(ln));
    }
    return init;
  });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billNumber.trim()) {
      toast.show({ title: "Enter a supplier bill number", variant: "error" });
      return;
    }
    const convertLines = lines
      .map((ln) => ({
        order_item_id: ln.id,
        quantity: Number(qtys[ln.id] ?? 0),
      }))
      .filter((ln) => Number.isFinite(ln.quantity) && ln.quantity > 0);

    if (convertLines.length === 0) {
      toast.show({ title: "Enter a positive quantity for at least one item", variant: "error" });
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const res = await fetch(`/api/accounting/purchase-orders/${orderId}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: convertLines,
          bill_number: billNumber.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        bill?: { id: string };
        error?: string;
      };
      if (!res.ok || !data.bill) {
        const msg = data.error || "Could not create bill";
        setFormError(msg);
        toast.show({ title: msg, variant: "error" });
        return;
      }
      toast.show({ title: "Draft bill created from Purchase Order." });
      onSuccess(data.bill.id);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
      <div className="w-full max-w-2xl rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Receive &amp; Create Bill — {orderNumber}
            </h2>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Enter the quantities received on this delivery. Any unbilled quantity stays open on the PO.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-[2px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={(e) => void handleSubmit(e)} className="p-4 space-y-4">
          {formError && (
            <div className="p-2.5 rounded-[2px] border border-rose-300 bg-rose-500/10 text-rose-700 text-xs">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
              Supplier Bill Number
            </label>
            <input
              type="text"
              required
              value={billNumber}
              onChange={(e) => setBillNumber(e.target.value)}
              placeholder="Supplier invoice / bill number"
              className="w-full sm:w-72 px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] outline-none focus:border-[#6B5B7B]"
            />
          </div>

          <div className="border border-[var(--border-subtle)] rounded-[2px] overflow-x-auto max-h-64 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-canvas)] border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <tr>
                  <th className="text-left px-3 py-2 font-medium">Item</th>
                  <th className="text-right px-3 py-2 font-medium">Ordered</th>
                  <th className="text-right px-3 py-2 font-medium">Remaining</th>
                  <th className="text-right px-3 py-2 font-medium w-32">Qty to Bill</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {lines.map((ln) => {
                  const ordered = Number(ln.quantity);
                  const rem = getPoLineRemaining(ln);
                  return (
                    <tr key={ln.id}>
                      <td className="px-3 py-2 text-[var(--text-primary)]">{ln.description}</td>
                      <td className="px-3 py-2 text-right font-mono text-[var(--text-secondary)]">
                        {ordered}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[var(--text-secondary)]">
                        {rem}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          max={rem}
                          disabled={rem <= 0}
                          value={qtys[ln.id] ?? ""}
                          onKeyDown={(e) => {
                            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                              e.preventDefault();
                              const cur = Number(qtys[ln.id] ?? 0) || 0;
                              const next = Math.min(
                                rem,
                                Math.max(0, cur + (e.key === "ArrowUp" ? 1 : -1))
                              );
                              setQtys((prev) => ({ ...prev, [ln.id]: String(next) }));
                            }
                          }}
                          onChange={(e) =>
                            setQtys((prev) => ({ ...prev, [ln.id]: e.target.value }))
                          }
                          className="w-24 px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-right font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[#6B5B7B] disabled:opacity-50"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] hover:border-[#6B5B7B] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Create Draft Bill</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
