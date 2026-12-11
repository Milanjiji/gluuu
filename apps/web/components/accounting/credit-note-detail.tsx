"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AuditEntityHistory } from "@/components/accounting/accounting-audit";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  Ban,
  Edit3,
  ExternalLink,
  IndianRupee,
  Loader2,
  Printer,
  RotateCcw,
  Send,
  Trash2,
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

type CreditNoteStatus = "draft" | "open" | "closed" | "cancelled";

interface CreditNoteRecord {
  id: string;
  contact_id: string;
  contact_name: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  credit_note_number: string;
  status: CreditNoteStatus;
  credit_note_date: string;
  reason: string | null;
  place_of_supply: string | null;
  customer_gstin_snapshot: string | null;
  is_inter_state: boolean;
  subtotal: number;
  discount: number;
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
}

interface CreditNoteItem {
  id: string;
  description: string;
  hsn_code: string | null;
  quantity: number;
  unit_price: number;
  gst_rate: number;
  return_to_stock: boolean;
  taxable_value: number;
  line_total: number;
}

interface AllocationRow {
  id: string;
  invoice_id: string;
  invoice_number: string;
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

interface LedgerSummaryRow {
  id: string;
  entry_number: number;
  entry_date: string;
  narration: string;
  source_type: string;
}

interface OpenInvoiceOption {
  id: string;
  invoice_number: string;
  amount_due: number;
}

export function CreditNoteDetail({
  creditNoteId,
  printMode = false,
}: {
  creditNoteId: string;
  printMode?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canWrite = role === "owner" || role === "accountant";
  const canDelete = role === "owner";

  const [loading, setLoading] = useState(true);
  const [cn, setCn] = useState<CreditNoteRecord | null>(null);
  const [items, setItems] = useState<CreditNoteItem[]>([]);
  const [allocations, setAllocations] = useState<AllocationRow[]>([]);
  const [refunds, setRefunds] = useState<RefundRow[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerSummaryRow[]>([]);
  const [businessName, setBusinessName] = useState<string | null>(null);

  const [statusBusy, setStatusBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [refundModalOpen, setRefundModalOpen] = useState(false);

  // Apply to invoice modal
  const [applyOpen, setApplyOpen] = useState(false);
  const [openInvoices, setOpenInvoices] = useState<OpenInvoiceOption[]>([]);
  const [applyInvId, setApplyInvId] = useState("");
  const [applyAmount, setApplyAmount] = useState("");
  const [applyDate, setApplyDate] = useState(() => localTodayIso());
  const [applying, setApplying] = useState(false);

  const loadDetail = useCallback(async () => {
    try {
      const [cnRes, setRes] = await Promise.all([
        fetch(`/api/accounting/credit-notes/${creditNoteId}`),
        fetch("/api/accounting/settings"),
      ]);
      if (cnRes.status === 401) {
        router.push(`/login?callbackUrl=/accounting/credit-notes/${creditNoteId}`);
        return;
      }
      const [cnData, setData] = await Promise.all([cnRes.json(), setRes.json()]);
      if (!cnRes.ok || !cnData.success || !cnData.credit_note) {
        toast.show({ title: cnData?.error || "Credit note not found", variant: "error" });
        router.push("/accounting/credit-notes");
        return;
      }
      setCn(cnData.credit_note);
      setItems(cnData.items ?? []);
      setAllocations(cnData.allocations ?? []);
      setRefunds(cnData.refunds ?? []);
      setLedgerEntries(cnData.ledger_entries ?? []);
      setBusinessName(setData?.settings?.business_name ?? null);
    } catch {
      toast.show({ title: "Unable to load credit note", variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [creditNoteId, router, toast]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetch(`/api/accounting/credit-notes/${creditNoteId}`, {
        signal: controller.signal,
      }),
      fetch("/api/accounting/settings", { signal: controller.signal }),
    ])
      .then(async ([cnRes, setRes]) => {
        if (cnRes.status === 401) {
          router.push(`/login?callbackUrl=/accounting/credit-notes/${creditNoteId}`);
          return;
        }
        const [cnData, setData] = await Promise.all([cnRes.json(), setRes.json()]);
        if (!cnRes.ok || !cnData.success || !cnData.credit_note) {
          toast.show({
            title: cnData?.error || "Credit note not found",
            variant: "error",
          });
          router.push("/accounting/credit-notes");
          return;
        }
        setCn(cnData.credit_note);
        setItems(cnData.items ?? []);
        setAllocations(cnData.allocations ?? []);
        setRefunds(cnData.refunds ?? []);
        setLedgerEntries(cnData.ledger_entries ?? []);
        setBusinessName(setData?.settings?.business_name ?? null);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        toast.show({ title: "Unable to load credit note", variant: "error" });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [creditNoteId, router, toast]);

  const handleStatusChange = async (nextStatus: "draft" | "open" | "cancelled") => {
    if (!cn || statusBusy) return;
    setStatusBusy(true);
    try {
      const res = await fetch(`/api/accounting/credit-notes/${cn.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to update status", variant: "error" });
        return;
      }
      toast.show({ title: `Credit note marked as ${nextStatus}`, variant: "success" });
      await loadDetail();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setStatusBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!cn || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/accounting/credit-notes/${cn.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to delete credit note", variant: "error" });
        return;
      }
      toast.show({ title: "Credit note deleted", variant: "success" });
      router.push("/accounting/credit-notes");
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setDeleting(false);
    }
  };

  const openApplyModal = async () => {
    if (!cn) return;
    setApplyOpen(true);
    try {
      const res = await fetch(
        `/api/accounting/invoices?contactId=${encodeURIComponent(cn.contact_id)}&limit=100`
      );
      const data = await res.json();
      const eligible = (data?.invoices ?? []).filter(
        (inv: { status: string; amount_due?: number }) =>
          (inv.status === "sent" || inv.status === "partially_paid") &&
          Number(inv.amount_due ?? 0) > 0
      );
      setOpenInvoices(eligible);
      if (eligible.length > 0) {
        const defaultInv =
          eligible.find((x: OpenInvoiceOption) => x.id === cn.invoice_id) ||
          eligible[0];
        setApplyInvId(defaultInv.id);
        setApplyAmount(
          String(Math.min(cn.balance, Number(defaultInv.amount_due)))
        );
      } else {
        setApplyInvId("");
        setApplyAmount("");
      }
    } catch {
      setOpenInvoices([]);
    }
  };

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cn || !applyInvId || applying) return;
    setApplying(true);
    try {
      const res = await fetch(`/api/accounting/credit-notes/${cn.id}/allocations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoice_id: applyInvId,
          amount: Number(applyAmount),
          date: applyDate || localTodayIso(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to apply credit", variant: "error" });
        return;
      }
      toast.show({ title: "Credit applied to invoice", variant: "success" });
      setApplyOpen(false);
      await loadDetail();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setApplying(false);
    }
  };

  const handleRemoveAllocation = async (allocationId: string) => {
    if (!cn) return;
    try {
      const res = await fetch(
        `/api/accounting/credit-notes/${cn.id}/allocations/${allocationId}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to remove allocation", variant: "error" });
        return;
      }
      toast.show({ title: "Allocation removed", variant: "success" });
      await loadDetail();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    }
  };

  if (loading || !cn) {
    return (
      <main className="flex-1 p-8 flex items-center justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-[#6B5B7B]" />
      </main>
    );
  }

  return (
    <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-5 max-w-5xl mx-auto w-full">
      {!printMode && role === "owner" && (
        <AuditEntityHistory entityType="credit_note" entityId={creditNoteId} />
      )}
      {!printMode && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/accounting/credit-notes"
              className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)]"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-lg font-bold font-mono text-[var(--text-main)]">
                {cn.credit_note_number}
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                {cn.contact_name} · {formatIsoDate(cn.credit_note_date)}
                {cn.invoice_id && cn.invoice_number && (
                  <>
                    {" · "}
                    <Link
                      href={`/accounting/invoices/${cn.invoice_id}`}
                      className="text-[#6B5B7B] hover:underline"
                    >
                      Invoice {cn.invoice_number}
                    </Link>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/accounting/credit-notes/${cn.id}/print`}
              className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </Link>

            {canWrite && cn.status !== "cancelled" && (
              <Link
                href={`/accounting/credit-notes/${cn.id}/edit`}
                className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] inline-flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </Link>
            )}

            {canWrite && cn.status === "draft" && (
              <button
                type="button"
                disabled={statusBusy}
                onClick={() => void handleStatusChange("open")}
                className="px-3 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Issue</span>
              </button>
            )}

            {canWrite && cn.status === "open" && cn.balance > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => void openApplyModal()}
                  className="px-3 py-1.5 text-xs font-semibold rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Apply to Invoice</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRefundModalOpen(true)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <IndianRupee className="w-3.5 h-3.5" />
                  <span>Refund</span>
                </button>
              </>
            )}

            {canWrite &&
              cn.status === "open" &&
              cn.amount_applied === 0 &&
              cn.amount_refunded === 0 && (
                <button
                  type="button"
                  disabled={statusBusy}
                  onClick={() => void handleStatusChange("cancelled")}
                  className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-rose-500/30 text-rose-600 hover:bg-rose-500/10 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
              )}

            {canWrite && cn.status === "cancelled" && (
              <button
                type="button"
                disabled={statusBusy}
                onClick={() => void handleStatusChange("draft")}
                className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Move to Draft</span>
              </button>
            )}

            {canDelete &&
              cn.amount_applied === 0 &&
              cn.amount_refunded === 0 && (
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-rose-500/30 text-rose-600 hover:bg-rose-500/10 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}
          </div>
        </div>
      )}

      {/* Main Document Card */}
      <article className="rounded-[2px] border border-[#E3E0E8] bg-white text-[#28282E] p-6 space-y-6">
        <div className="flex flex-wrap justify-between gap-4 border-b border-[#E3E0E8] pb-4">
          <div>
            {businessName && (
              <div className="text-xs font-semibold uppercase tracking-wider text-[#6C6877]">
                {businessName}
              </div>
            )}
            <h2 className="text-xl font-bold tracking-tight">CREDIT NOTE</h2>
            <div className="text-xs font-mono text-[#6C6877]">
              {cn.credit_note_number} · Status: {cn.status.toUpperCase()}
            </div>
          </div>
          <div className="text-right text-xs space-y-1">
            <div className="font-semibold">{cn.contact_name}</div>
            {cn.customer_gstin_snapshot && (
              <div className="font-mono text-[#6C6877]">
                GSTIN: {cn.customer_gstin_snapshot}
              </div>
            )}
            <div className="text-[#6C6877]">
              Date: {formatIsoDate(cn.credit_note_date)}
            </div>
            {cn.reason && (
              <div className="text-[#6C6877]">Reason: {cn.reason}</div>
            )}
          </div>
        </div>

        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E3E0E8] text-[10px] font-mono uppercase text-[#6C6877]">
              <th className="py-2 pr-3">Description</th>
              <th className="py-2 px-3 text-right">Qty</th>
              <th className="py-2 px-3 text-right">Rate</th>
              <th className="py-2 px-3 text-right">GST %</th>
              <th className="py-2 px-3 text-center">Stock Return</th>
              <th className="py-2 pl-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E3E0E8]">
            {items.map((it) => (
              <tr key={it.id}>
                <td className="py-2 pr-3 font-medium">{it.description}</td>
                <td className="py-2 px-3 text-right font-mono">{it.quantity}</td>
                <td className="py-2 px-3 text-right font-mono">
                  {formatINR(it.unit_price)}
                </td>
                <td className="py-2 px-3 text-right font-mono">{it.gst_rate}%</td>
                <td className="py-2 px-3 text-center">
                  {it.return_to_stock ? "Yes" : "No"}
                </td>
                <td className="py-2 pl-3 text-right font-mono font-semibold">
                  {formatINR(it.line_total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex justify-end">
          <div className="w-full max-w-xs space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[#6C6877]">Taxable Total</span>
              <span className="font-mono">{formatINR(cn.taxable_total)}</span>
            </div>
            {cn.is_inter_state ? (
              <div className="flex justify-between">
                <span className="text-[#6C6877]">IGST</span>
                <span className="font-mono">{formatINR(cn.igst_total)}</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between">
                  <span className="text-[#6C6877]">CGST</span>
                  <span className="font-mono">{formatINR(cn.cgst_total)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6C6877]">SGST</span>
                  <span className="font-mono">{formatINR(cn.sgst_total)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between pt-2 border-t border-[#E3E0E8] text-sm font-bold">
              <span>Total</span>
              <span className="font-mono">{formatINR(cn.total)}</span>
            </div>
            {cn.amount_applied > 0 && (
              <div className="flex justify-between text-[#6C6877]">
                <span>Applied to Invoices</span>
                <span className="font-mono">-{formatINR(cn.amount_applied)}</span>
              </div>
            )}
            {cn.amount_refunded > 0 && (
              <div className="flex justify-between text-[#6C6877]">
                <span>Refunded</span>
                <span className="font-mono">-{formatINR(cn.amount_refunded)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-[#6B5B7B]">
              <span>Remaining Balance</span>
              <span className="font-mono">{formatINR(cn.balance)}</span>
            </div>
          </div>
        </div>
      </article>

      {/* Allocations, Refunds, and Ledger Entries */}
      {!printMode && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-semibold">
              Invoice Allocations
            </div>
            {allocations.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No invoice allocations yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] text-xs">
                {allocations.map((a) => (
                  <div
                    key={a.id}
                    className="py-2 flex items-center justify-between gap-2"
                  >
                    <div>
                      <Link
                        href={`/accounting/invoices/${a.invoice_id}`}
                        className="font-mono font-medium text-[#6B5B7B] hover:underline"
                      >
                        {a.invoice_number}
                      </Link>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {formatIsoDate(a.allocation_date)}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold">
                        {formatINR(a.amount)}
                      </span>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveAllocation(a.id)}
                          className="text-rose-600 hover:underline text-[11px] cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-semibold">
              Customer Refunds
            </div>
            {refunds.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No refunds recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] text-xs">
                {refunds.map((r) => (
                  <div
                    key={r.id}
                    className="py-2 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-medium capitalize">
                        {r.method.replace("_", " ")}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {formatIsoDate(r.payment_date)}
                        {r.reference ? ` · ${r.reference}` : ""}
                      </div>
                    </div>
                    <span className="font-mono font-semibold">
                      {formatINR(r.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {!printMode && ledgerEntries.length > 0 && (
        <section className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-semibold">
            Accounting Entries
          </div>
          <div className="divide-y divide-[var(--border-subtle)] text-xs">
            {ledgerEntries.map((e) => (
              <div
                key={e.id}
                className="py-2 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="font-medium text-[var(--text-main)]">
                    {e.narration}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--text-muted)]">
                    Entry #{e.entry_number} · {formatIsoDate(e.entry_date)}
                  </div>
                </div>
                <Link
                  href={`/accounting/journal/${e.id}`}
                  className="text-xs text-[#6B5B7B] hover:underline inline-flex items-center gap-1"
                >
                  <span>View</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Apply to Invoice Modal */}
      {applyOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 shadow-xl">
            <h3 className="text-sm font-bold text-[var(--text-main)]">
              Apply Credit Note to Invoice
            </h3>
            {openInvoices.length === 0 ? (
              <div className="space-y-4">
                <p className="text-xs text-[var(--text-muted)]">
                  No unpaid invoices found for {cn.contact_name}.
                </p>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setApplyOpen(false)}
                    className="px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleApplySubmit(e)} className="space-y-3">
                <div>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                    Invoice
                  </label>
                  <AccountingSelect
                    value={applyInvId}
                    onChange={(val) => {
                      setApplyInvId(val);
                      const inv = openInvoices.find((x) => x.id === val);
                      if (inv) {
                        setApplyAmount(
                          String(Math.min(cn.balance, Number(inv.amount_due)))
                        );
                      }
                    }}
                    options={openInvoices.map((inv) => ({
                      value: inv.id,
                      label: `${inv.invoice_number} (Due ${formatINR(inv.amount_due)})`,
                    }))}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                      Amount (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={applyAmount}
                      onChange={(e) => setApplyAmount(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                      Date
                    </label>
                    <input
                      type="date"
                      required
                      value={applyDate}
                      onChange={(e) => setApplyDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setApplyOpen(false)}
                    className="px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={applying}
                    className="px-3 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] cursor-pointer disabled:opacity-50"
                  >
                    {applying ? "Applying..." : "Apply Credit"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {refundModalOpen && (
        <RecordPaymentModal
          open={refundModalOpen}
          preset={{
            direction: "paid",
            contact_id: cn.contact_id,
            credit_note_id: cn.id,
            amount: cn.balance,
          }}
          onClose={() => setRefundModalOpen(false)}
          onSaved={() => {
            setRefundModalOpen(false);
            void loadDetail();
          }}
        />
      )}

      <DeleteConfirmModal
        open={deleteOpen}
        title="Delete Credit Note"
        description={`Are you sure you want to delete ${cn.credit_note_number}?`}
        deleting={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void handleDelete()}
      />
    </main>
  );
}
