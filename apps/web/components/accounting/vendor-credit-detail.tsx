"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AuditEntityHistory } from "@/components/accounting/accounting-audit";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Edit3,
  ExternalLink,
  IndianRupee,
  Loader2,
  Plus,
  Printer,
  Trash2,
  X,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import {
  AccountingSelect,
  DeleteConfirmModal,
} from "@/components/accounting/accounting-ui";
import {
  formatINR,
  formatIsoDate,
  localTodayIso,
} from "@/components/accounting/format";
import { RecordPaymentModal } from "@/components/accounting/payment-modal";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";

interface VendorCreditRecord {
  id: string;
  contact_id: string;
  contact_name: string | null;
  bill_id: string | null;
  bill_number: string | null;
  vendor_credit_number: string;
  vendor_reference: string | null;
  status: "draft" | "open" | "closed" | "cancelled";
  vendor_credit_date: string;
  reason: string | null;
  place_of_supply: string | null;
  vendor_gstin_snapshot: string | null;
  is_inter_state: boolean;
  subtotal: number;
  discount: number;
  discount_type: "flat" | "percent";
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  tax_total: number;
  total: number;
  amount_applied: number;
  amount_refunded: number;
  balance: number;
  notes: string | null;
  posted_entry_id: string | null;
}

interface VendorCreditLineRecord {
  id: string;
  description: string;
  hsn_code: string | null;
  quantity: number;
  unit_price: number;
  gst_rate: number;
  itc_eligible: boolean;
  return_to_stock: boolean;
  expense_account_name?: string | null;
  expense_account_code?: string | null;
  line_total: number;
}

interface AllocationRow {
  id: string;
  bill_id: string;
  bill_number: string;
  amount: number;
  allocation_date: string;
}

interface RefundRow {
  id: string;
  amount: number;
  payment_date: string;
  method: string;
  reference: string | null;
}

interface OpenBillOption {
  id: string;
  bill_number: string;
  amount_due: number;
  status: string;
}

export function VendorCreditDetail({
  vendorCreditId,
  printMode = false,
}: {
  vendorCreditId: string;
  printMode?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canWrite = role === "owner" || role === "accountant";
  const canDelete = role === "owner";

  const [vc, setVc] = useState<VendorCreditRecord | null>(null);
  const [items, setItems] = useState<VendorCreditLineRecord[]>([]);
  const [allocations, setAllocations] = useState<AllocationRow[]>([]);
  const [refunds, setRefunds] = useState<RefundRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [markingOpen, setMarkingOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [applyOpen, setApplyOpen] = useState(false);
  const [openBills, setOpenBills] = useState<OpenBillOption[]>([]);
  const [selectedBillId, setSelectedBillId] = useState("");
  const [applyAmount, setApplyAmount] = useState("");
  const [applyDate, setApplyDate] = useState(localTodayIso());
  const [applying, setApplying] = useState(false);

  const [refundModalOpen, setRefundModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/accounting/vendor-credits/${encodeURIComponent(vendorCreditId)}`
      );
      if (res.status === 401) {
        router.push(`/login?callbackUrl=/accounting/vendor-credits/${vendorCreditId}`);
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success || !data.vendor_credit) {
        toast.show({
          title: data.error || "Vendor credit not found",
          variant: "error",
        });
        router.push("/accounting/vendor-credits");
        return;
      }
      setVc(data.vendor_credit);
      setItems(data.items || []);
      setAllocations(data.allocations || []);
      setRefunds(data.refunds || []);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [vendorCreditId, router, toast]);

  useEffect(() => {
    const t = setTimeout(() => void loadData(), 0);
    return () => clearTimeout(t);
  }, [loadData]);

  const handleStatusChange = async (nextStatus: "open" | "cancelled") => {
    if (!vc) return;
    if (nextStatus === "open") setMarkingOpen(true);
    else setCancelling(true);
    try {
      const res = await fetch(`/api/accounting/vendor-credits/${vc.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to update status", variant: "error" });
        return;
      }
      toast.show({
        title: nextStatus === "open" ? "Vendor credit opened" : "Vendor credit cancelled",
        variant: "success",
      });
      setCancelOpen(false);
      await loadData();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setMarkingOpen(false);
      setCancelling(false);
    }
  };

  const handleDelete = async () => {
    if (!vc) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/accounting/vendor-credits/${vc.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to delete", variant: "error" });
        return;
      }
      toast.show({ title: "Vendor credit deleted", variant: "success" });
      router.push("/accounting/vendor-credits");
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  const openApplyModal = async () => {
    if (!vc) return;
    setApplyOpen(true);
    setSelectedBillId("");
    setApplyAmount("");
    try {
      const res = await fetch(
        `/api/accounting/bills?contactId=${encodeURIComponent(vc.contact_id)}&limit=100`
      );
      const data = await res.json();
      if (res.ok && data.success) {
        const eligible: OpenBillOption[] = (data.bills || []).filter(
          (b: OpenBillOption) =>
            (b.status === "open" || b.status === "partially_paid") && b.amount_due > 0
        );
        setOpenBills(eligible);
      }
    } catch {
      toast.show({ title: "Failed to load vendor bills", variant: "error" });
    }
  };

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vc || !selectedBillId) return;
    const amt = Number(applyAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.show({ title: "Enter a valid positive amount", variant: "error" });
      return;
    }
    setApplying(true);
    try {
      const res = await fetch(
        `/api/accounting/vendor-credits/${vc.id}/allocations`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bill_id: selectedBillId,
            amount: amt,
            date: applyDate,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to apply credit", variant: "error" });
        return;
      }
      toast.show({ title: "Vendor credit applied to bill", variant: "success" });
      setApplyOpen(false);
      await loadData();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setApplying(false);
    }
  };

  const handleRemoveAllocation = async (allocationId: string) => {
    if (!vc) return;
    try {
      const res = await fetch(
        `/api/accounting/vendor-credits/${vc.id}/allocations/${allocationId}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to remove allocation", variant: "error" });
        return;
      }
      toast.show({ title: "Allocation removed", variant: "success" });
      await loadData();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    }
  };

  if (loading || !vc) {
    return (
      <main className="max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="h-48 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
      </main>
    );
  }

  const hasSettlements = vc.amount_applied > 0 || vc.amount_refunded > 0;
  const canEdit = canWrite && vc.status !== "cancelled";

  return (
    <main
      className={`${
        printMode ? "max-w-3xl" : "max-w-4xl"
      } w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5`}
    >
      {!printMode && role === "owner" && (
        <AuditEntityHistory entityType="vendor_credit" entityId={vendorCreditId} />
      )}
      {printMode ? (
        <div className="no-print flex items-center justify-between gap-3">
          <Link
            href={`/accounting/vendor-credits/${vc.id}`}
            className="px-3.5 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] inline-flex items-center gap-1.5 min-h-[40px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Vendor Credit</span>
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save as PDF</span>
          </button>
        </div>
      ) : (
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/accounting/vendor-credits"
              className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Back to vendor credits"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <span className="px-2 py-0.5 rounded-[2px] text-[10px] font-mono uppercase tracking-wider bg-[#F4F0F7] text-[#6B5B7B] border border-[#6B5B7B]/30">
              {vc.status}
            </span>
            {vc.balance > 0 && vc.status === "open" && (
              <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded-[2px] bg-emerald-500/10 text-emerald-600">
                Available Balance: {formatINR(vc.balance)}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {vc.posted_entry_id && (
              <Link
                href={`/accounting/journal/${vc.posted_entry_id}`}
                className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[#6B5B7B] hover:border-[#6B5B7B] inline-flex items-center gap-1.5 min-h-[40px]"
              >
                <span>Ledger Entry</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}
            {canEdit && (
              <Link
                href={`/accounting/vendor-credits/${vc.id}/edit`}
                className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] inline-flex items-center gap-1.5 min-h-[40px]"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </Link>
            )}
            {canWrite && vc.status === "draft" && (
              <button
                type="button"
                disabled={markingOpen}
                onClick={() => void handleStatusChange("open")}
                className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 min-h-[40px]"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Mark as Open</span>
              </button>
            )}
            {canWrite && vc.status === "open" && vc.balance > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => void openApplyModal()}
                  className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                >
                  <Plus className="w-3.5 h-3.5 text-[#6B5B7B]" />
                  <span>Apply to Bill</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRefundModalOpen(true)}
                  className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                >
                  <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Record Refund</span>
                </button>
              </>
            )}
            <Link
              href={`/accounting/vendor-credits/${vc.id}/print`}
              className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] inline-flex items-center gap-1.5 min-h-[40px]"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print View</span>
            </Link>
            {canWrite && vc.status === "open" && !hasSettlements && (
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="px-3 py-2 text-xs font-medium rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            )}
            {canDelete && !hasSettlements && (
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="px-3 py-2 text-xs font-medium rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Document Card */}
      <div className="p-6 sm:p-8 rounded-[2px] border border-[#E3E0E8] bg-white text-[#28282E] shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#E3E0E8] pb-5">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#6C6877]">
              Vendor Credit / Debit Note
            </div>
            <h1 className="text-xl font-bold font-mono text-[#28282E] mt-1">
              {vc.vendor_credit_number}
            </h1>
            {vc.vendor_reference && (
              <p className="text-xs font-mono text-[#6C6877]">
                Vendor Ref: {vc.vendor_reference}
              </p>
            )}
            {vc.bill_id && vc.bill_number && (
              <p className="text-xs font-mono text-[#6B5B7B] mt-1">
                Against Bill:{" "}
                <Link
                  href={`/accounting/bills/${vc.bill_id}`}
                  className="hover:underline"
                >
                  {vc.bill_number}
                </Link>
              </p>
            )}
          </div>
          <div className="text-left sm:text-right text-xs space-y-1">
            <div>
              <span className="text-[#6C6877]">Date: </span>
              <span className="font-mono font-medium">
                {formatIsoDate(vc.vendor_credit_date)}
              </span>
            </div>
            <div>
              <span className="text-[#6C6877]">Vendor: </span>
              <span className="font-semibold">{vc.contact_name}</span>
            </div>
            {vc.vendor_gstin_snapshot && (
              <div className="font-mono text-[#6C6877]">
                GSTIN: {vc.vendor_gstin_snapshot}
              </div>
            )}
            {vc.place_of_supply && (
              <div className="text-[#6C6877]">
                Place of Supply: {vc.place_of_supply}
              </div>
            )}
          </div>
        </div>

        {vc.reason && (
          <div className="text-xs text-[#6C6877]">
            <strong className="text-[#28282E]">Reason:</strong> {vc.reason}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-y border-[#E3E0E8] bg-[#F8F7F9] print:bg-transparent text-[#6C6877] font-mono uppercase text-[10px]">
                <th className="py-2.5 px-3 w-10">#</th>
                <th className="py-2.5 px-3">Description</th>
                <th className="py-2.5 px-3">Account / Stock</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Rate</th>
                <th className="py-2.5 px-3 text-right">GST %</th>
                <th className="py-2.5 px-3 text-center">ITC</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E0E8]">
              {items.map((item, idx) => (
                <tr key={item.id}>
                  <td className="py-2.5 px-3 font-mono text-[#6C6877]">{idx + 1}</td>
                  <td className="py-2.5 px-3 font-medium text-[#28282E]">
                    {item.description}
                    {item.hsn_code && (
                      <div className="text-[10px] font-mono text-[#6C6877]">
                        HSN: {item.hsn_code}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-[#6C6877]">
                    {item.return_to_stock
                      ? "Inventory (Returned)"
                      : item.expense_account_name || "Purchase Returns"}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-right">{item.quantity}</td>
                  <td className="py-2.5 px-3 font-mono text-right">
                    {formatINR(item.unit_price)}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-right text-[#6C6877]">
                    {item.gst_rate}%
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono text-[10px]">
                    {item.itc_eligible ? "Yes" : "No"}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-right font-medium">
                    {formatINR(item.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end">
          <div className="w-full sm:w-72 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#6C6877]">Subtotal</span>
              <span className="font-mono">{formatINR(vc.subtotal)}</span>
            </div>
            {vc.discount > 0 && (
              <div className="flex justify-between">
                <span className="text-[#6C6877]">Discount</span>
                <span className="font-mono">
                  -{formatINR(Math.max(0, vc.subtotal - vc.taxable_total))}
                </span>
              </div>
            )}
            {vc.is_inter_state ? (
              <div className="flex justify-between">
                <span className="text-[#6C6877]">IGST</span>
                <span className="font-mono">{formatINR(vc.igst_total)}</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between">
                  <span className="text-[#6C6877]">CGST</span>
                  <span className="font-mono">{formatINR(vc.cgst_total)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6C6877]">SGST</span>
                  <span className="font-mono">{formatINR(vc.sgst_total)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between pt-2 border-t border-[#E3E0E8] text-sm font-bold">
              <span>Total</span>
              <span className="font-mono">{formatINR(vc.total)}</span>
            </div>
            {vc.amount_applied > 0 && (
              <div className="flex justify-between text-[#6C6877]">
                <span>Applied to Bills</span>
                <span className="font-mono">-{formatINR(vc.amount_applied)}</span>
              </div>
            )}
            {vc.amount_refunded > 0 && (
              <div className="flex justify-between text-[#6C6877]">
                <span>Refunded by Vendor</span>
                <span className="font-mono">-{formatINR(vc.amount_refunded)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-[#28282E]">
              <span>Remaining Balance</span>
              <span className="font-mono">{formatINR(vc.balance)}</span>
            </div>
          </div>
        </div>

        {vc.notes && (
          <div className="pt-4 border-t border-[#E3E0E8] text-xs text-[#6C6877]">
            <strong className="text-[#28282E]">Notes:</strong> {vc.notes}
          </div>
        )}
      </div>

      {/* Allocations & Refunds */}
      {!printMode && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 no-print">
          <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Applied to Bills ({allocations.length})
            </h2>
            {allocations.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Not applied to any bill yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]/60">
                {allocations.map((a) => (
                  <div
                    key={a.id}
                    className="py-2 flex items-center justify-between text-xs gap-2"
                  >
                    <div>
                      <Link
                        href={`/accounting/bills/${a.bill_id}`}
                        className="font-mono font-medium text-[#6B5B7B] hover:underline"
                      >
                        {a.bill_number}
                      </Link>
                      <div className="text-[10px] font-mono text-[var(--text-muted)]">
                        {formatIsoDate(a.allocation_date)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-[var(--text-main)]">
                        {formatINR(a.amount)}
                      </span>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveAllocation(a.id)}
                          className="p-1 text-rose-500 hover:bg-rose-500/10 rounded-[2px] cursor-pointer"
                          title="Remove allocation"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Refunds Received ({refunds.length})
            </h2>
            {refunds.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No vendor refunds recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]/60">
                {refunds.map((r) => (
                  <div
                    key={r.id}
                    className="py-2 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-mono text-[var(--text-main)] uppercase text-[11px]">
                        {r.method} {r.reference ? `· ${r.reference}` : ""}
                      </div>
                      <div className="text-[10px] font-mono text-[var(--text-muted)]">
                        {formatIsoDate(r.payment_date)}
                      </div>
                    </div>
                    <span className="font-mono font-semibold text-emerald-600">
                      {formatINR(r.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Apply to Bill Modal */}
      {applyOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-main)]">
                Apply Vendor Credit to Bill
              </h3>
              <button
                type="button"
                onClick={() => setApplyOpen(false)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleApplySubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                  Bill *
                </label>
                <AccountingSelect
                  value={selectedBillId}
                  onChange={(val) => {
                    setSelectedBillId(val);
                    const b = openBills.find((x) => x.id === val);
                    if (b) {
                      const maxAmt = fromPaiseNumber(
                        Math.min(toPaise(vc.balance), toPaise(b.amount_due))
                      );
                      setApplyAmount(String(maxAmt));
                    }
                  }}
                  options={[
                    { value: "", label: "Select open bill..." },
                    ...openBills.map((b) => ({
                      value: b.id,
                      label: `${b.bill_number} (Due: ${formatINR(b.amount_due)})`,
                    })),
                  ]}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Amount *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={applyAmount}
                    onChange={(e) => setApplyAmount(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Date *
                  </label>
                  <input
                    type="date"
                    value={applyDate}
                    onChange={(e) => setApplyDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApplyOpen(false)}
                  className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={applying || !selectedBillId}
                  className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {applying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Apply Credit</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Refund Modal */}
      {refundModalOpen && (
        <RecordPaymentModal
          open={refundModalOpen}
          preset={{
            direction: "received",
            contact_id: vc.contact_id,
            vendor_credit_id: vc.id,
            amount: vc.balance,
          }}
          onClose={() => setRefundModalOpen(false)}
          onSaved={() => {
            setRefundModalOpen(false);
            void loadData();
          }}
        />
      )}

      {/* Cancel Confirm */}
      <DeleteConfirmModal
        open={cancelOpen}
        title="Cancel Vendor Credit"
        description={`Cancel ${vc.vendor_credit_number}? Its ledger posting and stock movements will be reversed.`}
        deleting={cancelling}
        onCancel={() => setCancelOpen(false)}
        onConfirm={() => void handleStatusChange("cancelled")}
      />

      {/* Delete Confirm */}
      <DeleteConfirmModal
        open={deleteOpen}
        title="Delete Vendor Credit"
        description={`Are you sure you want to delete ${vc.vendor_credit_number}?`}
        deleting={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void handleDelete()}
      />
    </main>
  );
}
