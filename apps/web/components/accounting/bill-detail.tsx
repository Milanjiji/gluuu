"use client";

import React, { useCallback, useEffect, useState } from "react";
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
  Printer,
  Trash2,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { DeleteConfirmModal } from "@/components/accounting/accounting-ui";
import { BillStatusBadge, type BillStatus } from "@/components/accounting/bills-manager";
import { formatINR, formatIsoDate } from "@/components/accounting/format";
import { RecordPaymentModal } from "@/components/accounting/payment-modal";
import { AuditEntityHistory } from "@/components/accounting/accounting-audit";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";

interface BillRecord {
  id: string;
  contact_id: string;
  contact_name: string | null;
  vendor_gstin_snapshot: string | null;
  place_of_supply: string | null;
  bill_number: string;
  internal_number: string;
  status: BillStatus;
  bill_date: string;
  due_date: string | null;
  subtotal: number;
  discount: number;
  discount_type: "flat" | "percent";
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  tax_total: number;
  total: number;
  amount_paid: number;
  credits_applied?: number;
  amount_due?: number;
  overdue?: boolean;
  is_inter_state: boolean;
  notes: string | null;
  posted_entry_id: string | null;
  purchase_order_id?: string | null;
  purchase_order_number?: string | null;
}

interface BillLineRecord {
  id: string;
  description: string;
  hsn_code: string | null;
  quantity: number;
  unit_price: number;
  gst_rate: number;
  itc_eligible: boolean;
  taxable_value: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  line_total: number;
  expense_account_name?: string | null;
  expense_account_code?: string | null;
}

interface BillPaymentRow {
  id: string;
  payment_date: string;
  amount: number;
  method: string;
  reference: string | null;
}

interface BillAllocationRow {
  id: string;
  vendor_credit_id: string;
  vendor_credit_number: string;
  amount: string;
  allocation_date: string;
}

export function BillDetail({
  billId,
  printMode = false,
}: {
  billId: string;
  printMode?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canWrite = role === "owner" || role === "accountant";
  const canDelete = role === "owner";

  const [bill, setBill] = useState<BillRecord | null>(null);
  const [items, setItems] = useState<BillLineRecord[]>([]);
  const [payments, setPayments] = useState<BillPaymentRow[]>([]);
  const [allocations, setAllocations] = useState<BillAllocationRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [markingOpen, setMarkingOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  const loadBill = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/accounting/bills/${encodeURIComponent(billId)}`);
      if (res.status === 401) {
        router.push(`/login?callbackUrl=/accounting/bills/${billId}`);
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Bill not found", variant: "error" });
        router.push("/accounting/bills");
        return;
      }
      setBill(data.bill);
      setItems(data.items || []);
      setPayments(data.payments || []);
      setAllocations(data.allocations || []);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [billId, router, toast]);

  useEffect(() => {
    const t = setTimeout(() => void loadBill(), 0);
    return () => clearTimeout(t);
  }, [loadBill]);

  const handleMarkOpen = async () => {
    if (!bill || markingOpen) return;
    setMarkingOpen(true);
    try {
      const res = await fetch(`/api/accounting/bills/${bill.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "open" }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to open bill", variant: "error" });
        return;
      }
      toast.show({ title: `Bill ${bill.bill_number} opened`, variant: "success" });
      await loadBill();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setMarkingOpen(false);
    }
  };

  const handleCancel = async () => {
    if (!bill || cancelling) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/accounting/bills/${bill.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to cancel bill", variant: "error" });
        setCancelling(false);
        return;
      }
      toast.show({ title: "Bill cancelled", variant: "success" });
      setCancelOpen(false);
      setCancelling(false);
      await loadBill();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setCancelling(false);
    }
  };

  const handleDelete = async () => {
    if (!bill || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/accounting/bills/${bill.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to delete bill", variant: "error" });
        setDeleting(false);
        return;
      }
      toast.show({ title: "Bill deleted", variant: "success" });
      router.push("/accounting/bills");
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setDeleting(false);
    }
  };

  if (loading || !bill) {
    return (
      <main className="max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="h-48 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
      </main>
    );
  }

  const balanceDue =
    bill.amount_due !== undefined
      ? bill.amount_due
      : fromPaiseNumber(
          Math.max(
            0,
            toPaise(bill.total) -
              toPaise(bill.amount_paid) -
              toPaise(bill.credits_applied ?? 0)
          )
        );
  const canEdit = canWrite && (bill.status === "draft" || bill.status === "open");

  return (
    <main
      className={`${
        printMode ? "max-w-3xl" : "max-w-4xl"
      } w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5`}
    >
      {printMode ? (
        <div className="no-print flex items-center justify-between gap-3">
          <Link
            href={`/accounting/bills/${bill.id}`}
            className="px-3.5 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] inline-flex items-center gap-1.5 min-h-[40px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Bill</span>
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
              href="/accounting/bills"
              className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Back to bills"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <BillStatusBadge status={bill.status} overdue={bill.overdue} />
            {balanceDue > 0 && bill.status !== "cancelled" && (
              <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded-[2px] bg-rose-500/10 text-rose-600">
                Amount Due: {formatINR(balanceDue)}
              </span>
            )}
            {bill.purchase_order_id && (
              <Link
                href={`/accounting/purchase-orders/${bill.purchase_order_id}`}
                className="px-2 py-0.5 text-[11px] font-mono font-medium rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/10 text-[#6B5B7B] hover:bg-[#6B5B7B]/20 inline-flex items-center gap-1"
              >
                <span>Created from order {bill.purchase_order_number || "View"}</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {bill.posted_entry_id && (
              <Link
                href={`/accounting/journal/${bill.posted_entry_id}`}
                className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[#6B5B7B] hover:border-[#6B5B7B] inline-flex items-center gap-1.5 min-h-[40px]"
              >
                <span>Ledger Entry</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}
            {canEdit && (
              <Link
                href={`/accounting/bills/${bill.id}/edit`}
                className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] inline-flex items-center gap-1.5 min-h-[40px]"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </Link>
            )}
            {canWrite && bill.status === "draft" && (
              <button
                type="button"
                disabled={markingOpen}
                onClick={() => void handleMarkOpen()}
                className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 min-h-[40px]"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Mark as Open</span>
              </button>
            )}
            {canWrite &&
              (bill.status === "open" || bill.status === "partially_paid") &&
              balanceDue > 0 && (
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(true)}
                  className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                >
                  <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Record Payment</span>
                </button>
              )}
            {canWrite &&
              (bill.status === "open" ||
                bill.status === "partially_paid" ||
                bill.status === "paid") && (
                <Link
                  href={`/accounting/vendor-credits/new?billId=${bill.id}`}
                  className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center gap-1.5 min-h-[40px]"
                >
                  <span>Create Vendor Credit</span>
                </Link>
              )}
            <Link
              href={`/accounting/bills/${bill.id}/print`}
              className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] inline-flex items-center gap-1.5 min-h-[40px]"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print View</span>
            </Link>
            {canWrite && bill.status === "open" && (
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="px-3 py-2 text-xs font-medium rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            )}
            {canDelete && (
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

      {/* Bill Document */}
      <div className="p-6 sm:p-8 rounded-[2px] border border-[#E3E0E8] bg-white text-[#28282E] shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#E3E0E8] pb-5">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#6C6877]">
              Purchase Bill
            </div>
            <h1 className="text-xl font-bold font-mono text-[#28282E] mt-1">
              {bill.bill_number}
            </h1>
            <p className="text-xs font-mono text-[#6C6877]">
              Internal Ref: {bill.internal_number}
            </p>
          </div>
          <div className="text-left sm:text-right text-xs space-y-1">
            <div>
              <span className="text-[#6C6877]">Bill Date: </span>
              <span className="font-mono font-medium">{formatIsoDate(bill.bill_date)}</span>
            </div>
            {bill.due_date && (
              <div>
                <span className="text-[#6C6877]">Due Date: </span>
                <span className="font-mono font-medium">{formatIsoDate(bill.due_date)}</span>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#6C6877]">
            Vendor
          </div>
          <div className="text-sm font-semibold text-[#28282E]">
            {bill.contact_name || "Vendor"}
          </div>
          {bill.vendor_gstin_snapshot && (
            <p className="text-xs font-mono text-[#28282E]">
              GSTIN: {bill.vendor_gstin_snapshot}
            </p>
          )}
          {bill.place_of_supply && (
            <p className="text-xs text-[#6C6877]">
              Place of Supply: {bill.place_of_supply}
            </p>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-y border-[#E3E0E8] bg-[#F8F7F9] print:bg-transparent text-[#6C6877] font-mono uppercase text-[10px]">
                <th className="py-2.5 px-3 w-10">#</th>
                <th className="py-2.5 px-3">Description</th>
                <th className="py-2.5 px-3">Account</th>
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
                  </td>
                  <td className="py-2.5 px-3 text-[#6C6877]">
                    {item.expense_account_name || "Inventory"}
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
              <span className="font-mono">{formatINR(bill.subtotal)}</span>
            </div>
            {bill.discount > 0 && (
              <div className="flex justify-between">
                <span className="text-[#6C6877]">Discount</span>
                <span className="font-mono">
                  -{formatINR(Math.max(0, bill.subtotal - bill.taxable_total))}
                </span>
              </div>
            )}
            {bill.is_inter_state ? (
              <div className="flex justify-between">
                <span className="text-[#6C6877]">IGST</span>
                <span className="font-mono">{formatINR(bill.igst_total)}</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between">
                  <span className="text-[#6C6877]">CGST</span>
                  <span className="font-mono">{formatINR(bill.cgst_total)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6C6877]">SGST</span>
                  <span className="font-mono">{formatINR(bill.sgst_total)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between pt-2 border-t border-[#E3E0E8] text-sm font-bold">
              <span>Total</span>
              <span className="font-mono">{formatINR(bill.total)}</span>
            </div>
            {bill.amount_paid > 0 && (
              <div className="flex justify-between text-[#6C6877]">
                <span>Amount Paid</span>
                <span className="font-mono">-{formatINR(bill.amount_paid)}</span>
              </div>
            )}
            {(bill.credits_applied ?? 0) > 0 && (
              <div className="flex justify-between text-[#6C6877]">
                <span>Credits Applied</span>
                <span className="font-mono">-{formatINR(bill.credits_applied ?? 0)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-[#28282E]">
              <span>Balance Due</span>
              <span className="font-mono">{formatINR(balanceDue)}</span>
            </div>
          </div>
        </div>

        {bill.notes && (
          <div className="pt-4 border-t border-[#E3E0E8] text-xs text-[#6C6877]">
            <strong className="text-[#28282E]">Notes:</strong> {bill.notes}
          </div>
        )}
      </div>

      {!printMode && allocations.length > 0 && (
        <section className="no-print p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Vendor Credits Applied ({allocations.length})
          </h2>
          <div className="divide-y divide-[var(--border-subtle)]/60">
            {allocations.map((a) => (
              <div
                key={a.id}
                className="py-2 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2">
                  <Link
                    href={`/accounting/vendor-credits/${a.vendor_credit_id}`}
                    className="font-mono font-medium text-[#6B5B7B] hover:underline"
                  >
                    {a.vendor_credit_number}
                  </Link>
                  <span className="text-[var(--text-muted)] font-mono">
                    {formatIsoDate(a.allocation_date)}
                  </span>
                </div>
                <span className="font-mono font-semibold text-emerald-600">
                  {formatINR(Number(a.amount))}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {!printMode && role === "owner" && (
        <AuditEntityHistory entityType="bill" entityId={bill.id} />
      )}

      {!printMode && (
        <section className="no-print p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Payments Recorded ({payments.length})
          </h2>
          {payments.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No payments recorded against this bill yet.
            </p>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 px-3">Method</th>
                  <th className="py-2 px-3">Reference</th>
                  <th className="py-2 pl-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 pr-3 font-mono text-[var(--text-muted)]">
                      {formatIsoDate(p.payment_date)}
                    </td>
                    <td className="py-2 px-3 uppercase font-mono text-[10px]">
                      {p.method.replace("_", " ")}
                    </td>
                    <td className="py-2 px-3 text-[var(--text-muted)]">
                      {p.reference || "—"}
                    </td>
                    <td className="py-2 pl-3 text-right font-mono font-semibold text-emerald-600">
                      {formatINR(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      <DeleteConfirmModal
        open={cancelOpen}
        title="Cancel bill?"
        description={`Cancel bill "${bill.bill_number}"? This reverses its ledger posting and stock movements.`}
        deleting={cancelling}
        confirmLabel="Cancel Bill"
        onCancel={() => setCancelOpen(false)}
        onConfirm={handleCancel}
      />

      <DeleteConfirmModal
        open={deleteOpen}
        title="Delete bill?"
        description={`Delete bill "${bill.bill_number}"?`}
        deleting={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
      />

      <RecordPaymentModal
        open={paymentModalOpen}
        preset={{
          direction: "paid",
          contact_id: bill.contact_id,
          bill_id: bill.id,
          amount: balanceDue,
        }}
        onClose={() => setPaymentModalOpen(false)}
        onSaved={() => {
          setPaymentModalOpen(false);
          void loadBill();
        }}
      />
    </main>
  );
}
