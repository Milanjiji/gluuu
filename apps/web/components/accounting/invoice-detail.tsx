"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  Ban,
  Edit3,
  ExternalLink,
  IndianRupee,
  Printer,
  Repeat,
  Send,
  Trash2,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import {
  DeleteConfirmModal,
  InvoiceStatusBadge,
  type InvoiceStatus,
} from "@/components/accounting/accounting-ui";
import { RecordPaymentModal } from "@/components/accounting/payment-modal";
import { AuditEntityHistory } from "@/components/accounting/accounting-audit";
import {
  formatINR,
  formatIsoDate,
} from "@/components/accounting/format";
import {
  fromPaiseNumber,
  percentOfPaise,
  toPaise,
} from "@/lib/accounting/money";

interface InvoiceRecord {
  id: string;
  contact_id: string;
  contact_name: string | null;
  contact_gstin: string | null;
  customer_gstin_snapshot: string | null;
  place_of_supply: string | null;
  invoice_number: string;
  status: InvoiceStatus;
  issue_date: string;
  due_date: string | null;
  subtotal: number;
  discount: number;
  discount_type: "flat" | "percent";
  tax_total: number;
  total: number;
  amount_paid: number;
  credits_applied?: number;
  amount_due?: number;
  is_inter_state: boolean;
  notes: string | null;
  terms: string | null;
  estimate_id?: string | null;
  estimate_number?: string | null;
  sales_order_id?: string | null;
  sales_order_number?: string | null;
  recurring_profile_id?: string | null;
  recurring_profile_name?: string | null;
}

interface InvoiceLineRecord {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  gst_rate: number;
  line_total: number;
  tax_amount: number;
}

interface BusinessSettings {
  business_name: string | null;
  business_address: string | null;
  business_gstin: string | null;
  business_phone: string | null;
  business_email: string | null;
}

interface ContactDetails {
  name: string;
  billing_address: string | null;
  gstin: string | null;
  phone: string | null;
  email: string | null;
}

interface CogsEntrySummary {
  id: string;
  entry_number: number;
  entry_date: string;
  narration: string;
  amount_paise: number;
}

export function InvoiceDetail({
  invoiceId,
  printMode = false,
}: {
  invoiceId: string;
  printMode?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canWrite = role === "owner" || role === "accountant";
  const canDelete = role === "owner";

  const [loading, setLoading] = useState(true);
  const [invoice, setInvoice] = useState<InvoiceRecord | null>(null);
  const [items, setItems] = useState<InvoiceLineRecord[]>([]);
  const [cogsEntry, setCogsEntry] = useState<CogsEntrySummary | null>(null);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [contact, setContact] = useState<ContactDetails | null>(null);

  const [markingSent, setMarkingSent] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  const reloadInvoice = async () => {
    try {
      const res = await fetch(`/api/accounting/invoices/${invoiceId}`);
      const data = (await res.json()) as {
        success?: boolean;
        invoice?: InvoiceRecord;
        items?: InvoiceLineRecord[];
        cogs_entry?: CogsEntrySummary | null;
      };
      if (res.ok && data.success && data.invoice) {
        setInvoice(data.invoice);
        setItems(data.items || []);
        setCogsEntry(data.cogs_entry ?? null);
      }
    } catch {}
  };

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;

    Promise.all([
      fetch(`/api/accounting/invoices/${invoiceId}`, { signal }),
      fetch("/api/accounting/settings", { signal }),
    ])
      .then(async ([invRes, setRes]) => {
        if (invRes.status === 401 || setRes.status === 401) {
          router.push(
            `/login?callbackUrl=${encodeURIComponent(
              `/accounting/invoices/${invoiceId}`
            )}`
          );
          return;
        }
        const [invData, setData] = await Promise.all([
          invRes.json(),
          setRes.json(),
        ]);

        if (!invRes.ok || !invData?.success || !invData.invoice) {
          toast.show({
            title: invData?.error || "Invoice not found",
            variant: "error",
          });
          router.push("/accounting/invoices");
          return;
        }

        const inv = invData.invoice as InvoiceRecord;
        setInvoice(inv);
        setItems((invData.items || []) as InvoiceLineRecord[]);
        setCogsEntry((invData.cogs_entry ?? null) as CogsEntrySummary | null);
        if (setData?.success && setData.settings) {
          setSettings(setData.settings as BusinessSettings);
        }

        if (inv.contact_id) {
          fetch(`/api/accounting/contacts/${inv.contact_id}`, { signal })
            .then((r) => r.json())
            .then((cData) => {
              if (cData?.success && cData.contact) {
                setContact(cData.contact as ContactDetails);
              }
            })
            .catch(() => {});
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        toast.show({ title: "Unable to load invoice", variant: "error" });
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [invoiceId, router, toast]);

  const handleMarkAsSent = async () => {
    if (!invoice || markingSent) return;
    setMarkingSent(true);
    try {
      const res = await fetch(`/api/accounting/invoices/${invoice.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "sent" }),
      });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = (await res.json()) as {
        success?: boolean;
        invoice?: InvoiceRecord;
        error?: string;
      };
      if (!res.ok || !data.success || !data.invoice) {
        toast.show({
          title: data.error || "Failed to update status",
          variant: "error",
        });
        return;
      }
      setInvoice((prev) =>
        prev ? { ...prev, status: data.invoice!.status } : prev
      );
      toast.show({
        title: `${invoice.invoice_number} marked as sent`,
        variant: "success",
      });
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setMarkingSent(false);
    }
  };

  const handleCancel = async () => {
    if (!invoice || cancelling) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/accounting/invoices/${invoice.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = (await res.json()) as {
        success?: boolean;
        invoice?: InvoiceRecord;
        error?: string;
      };
      if (!res.ok || !data.success || !data.invoice) {
        toast.show({
          title: data.error || "Failed to cancel invoice",
          variant: "error",
        });
        setCancelling(false);
        return;
      }
      setInvoice((prev) =>
        prev ? { ...prev, status: data.invoice!.status } : prev
      );
      setCancelOpen(false);
      setCancelling(false);
      toast.show({ title: "Invoice cancelled", variant: "success" });
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setCancelling(false);
    }
  };

  const handleDelete = async () => {
    if (!invoice || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/accounting/invoices/${invoice.id}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to delete invoice",
          variant: "error",
        });
        setDeleting(false);
        return;
      }
      toast.show({ title: "Invoice deleted", variant: "success" });
      router.push("/accounting/invoices");
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
        <div className="h-10 w-64 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
        <div className="h-[520px] rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
      </main>
    );
  }

  if (!invoice) return null;

  const subtotalPaise = toPaise(invoice.subtotal);
  const discountPaise =
    invoice.discount > 0
      ? invoice.discount_type === "percent"
        ? percentOfPaise(subtotalPaise, Math.min(invoice.discount, 100))
        : Math.min(toPaise(invoice.discount), subtotalPaise)
      : 0;
  const discountAmount = fromPaiseNumber(discountPaise);
  const taxTotalPaise = toPaise(invoice.tax_total);
  const halfTaxPaise = Math.trunc(taxTotalPaise / 2);
  const halfTax = fromPaiseNumber(halfTaxPaise);
  const sgstTax = fromPaiseNumber(taxTotalPaise - halfTaxPaise);
  const balanceDue =
    invoice.amount_due !== undefined
      ? invoice.amount_due
      : fromPaiseNumber(
          Math.max(
            0,
            toPaise(invoice.total) -
              toPaise(invoice.amount_paid) -
              toPaise(invoice.credits_applied ?? 0)
          )
        );
  const canEdit =
    canWrite && (invoice.status === "draft" || invoice.status === "cancelled");

  return (
    <main
      className={`${
        printMode ? "max-w-3xl" : "max-w-4xl"
      } w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5`}
    >
      {/* Toolbar (hidden in print) */}
      {printMode ? (
        <div className="no-print flex items-center justify-between gap-3">
          <Link
            href={`/accounting/invoices/${invoice.id}`}
            className="px-3.5 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] inline-flex items-center gap-1.5 min-h-[40px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Invoice</span>
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save as PDF</span>
          </button>
        </div>
      ) : (
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/accounting/invoices"
              className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Back to invoices"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <InvoiceStatusBadge
              status={invoice.status}
              dueDate={invoice.due_date}
            />
            {balanceDue > 0 && invoice.status !== "cancelled" && (
              <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded-[2px] bg-rose-500/10 text-rose-600">
                Balance Due: {formatINR(balanceDue)}
              </span>
            )}
            {invoice.estimate_id && (
              <Link
                href={`/accounting/estimates/${invoice.estimate_id}`}
                className="px-2 py-0.5 text-[11px] font-mono font-medium rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/10 text-[#6B5B7B] hover:bg-[#6B5B7B]/20 inline-flex items-center gap-1"
              >
                <span>Created from estimate {invoice.estimate_number || "View"}</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            )}
            {invoice.sales_order_id && (
              <Link
                href={`/accounting/sales-orders/${invoice.sales_order_id}`}
                className="px-2 py-0.5 text-[11px] font-mono font-medium rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/10 text-[#6B5B7B] hover:bg-[#6B5B7B]/20 inline-flex items-center gap-1"
              >
                <span>Created from order {invoice.sales_order_number || "View"}</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            )}
            {invoice.recurring_profile_id && (
              <Link
                href={`/accounting/recurring/${invoice.recurring_profile_id}`}
                className="px-2 py-0.5 text-[11px] font-mono font-medium rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/10 text-[#6B5B7B] hover:bg-[#6B5B7B]/20 inline-flex items-center gap-1"
              >
                <span>
                  Created by recurring profile{" "}
                  {invoice.recurring_profile_name || "View"}
                </span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canWrite && (
              <Link
                href={`/accounting/recurring/new?fromInvoice=${invoice.id}`}
                className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] inline-flex items-center gap-1.5 min-h-[40px]"
              >
                <Repeat className="w-3.5 h-3.5" />
                <span>Make recurring</span>
              </Link>
            )}
            {canEdit && (
              <Link
                href={`/accounting/invoices/${invoice.id}/edit`}
                className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] inline-flex items-center gap-1.5 min-h-[40px]"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </Link>
            )}
            {canWrite && invoice.status === "draft" && (
              <button
                type="button"
                disabled={markingSent}
                onClick={handleMarkAsSent}
                className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 min-h-[40px]"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Mark as Sent</span>
              </button>
            )}
            {canWrite &&
              (invoice.status === "sent" || invoice.status === "partially_paid") &&
              balanceDue > 0 && (
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(true)}
                  className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                >
                  <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Record Payment</span>
                </button>
              )}
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
            <Link
              href={`/accounting/invoices/${invoice.id}/print`}
              className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] inline-flex items-center gap-1.5 min-h-[40px]"
              title="Open clean print view"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Print View</span>
            </Link>
            {canWrite && invoice.status !== "cancelled" && (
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

      {/* Printable Invoice Sheet (Always crisp black on white) */}
      <article className="bg-white text-[#28282E] border border-[#E3E0E8] rounded-[2px] p-6 sm:p-8 space-y-6 shadow-xs print:border-none print:shadow-none print:p-0">
        {/* Top Business + Invoice Heading */}
        <div className="flex flex-col sm:flex-row justify-between gap-6 border-b border-[#E3E0E8] pb-6">
          <div className="space-y-1">
            <h2 className="text-lg font-bold tracking-tight text-[#28282E]">
              {settings?.business_name || "Your Business Name"}
            </h2>
            {settings?.business_address && (
              <p className="text-xs text-[#6C6877] whitespace-pre-line max-w-xs">
                {settings.business_address}
              </p>
            )}
            {settings?.business_gstin && (
              <p className="text-xs font-mono text-[#28282E]">
                GSTIN: {settings.business_gstin}
              </p>
            )}
            {(settings?.business_phone || settings?.business_email) && (
              <p className="text-xs text-[#6C6877]">
                {[settings.business_phone, settings.business_email]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>

          <div className="sm:text-right space-y-1">
            <div className="text-xs font-mono font-bold uppercase tracking-widest text-[#6B5B7B] print:text-black">
              TAX INVOICE
            </div>
            <div className="text-xl font-bold font-mono text-[#28282E]">
              {invoice.invoice_number}
            </div>
            <div className="text-xs text-[#6C6877] font-mono space-y-0.5 pt-1">
              <div>Issue Date: {formatIsoDate(invoice.issue_date)}</div>
              <div>Due Date: {formatIsoDate(invoice.due_date)}</div>
              {(invoice as unknown as { last_reminded_at?: string | null }).last_reminded_at && (
                <div>
                  Last reminded on{" "}
                  <Link
                    href={`/accounting/reminders?tab=history&invoiceId=${invoice.id}`}
                    className="text-[#6B5B7B] underline"
                  >
                    {String(
                      (invoice as unknown as { last_reminded_at?: string | null }).last_reminded_at
                    ).slice(0, 10)}
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bill To */}
        <div className="space-y-1">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#6C6877]">
            Bill To
          </div>
          <div className="text-sm font-semibold text-[#28282E]">
            {contact?.name || invoice.contact_name || "Customer"}
          </div>
          {contact?.billing_address && (
            <p className="text-xs text-[#6C6877] whitespace-pre-line max-w-sm">
              {contact.billing_address}
            </p>
          )}
          {invoice.customer_gstin_snapshot && (
            <p className="text-xs font-mono text-[#28282E]">
              GSTIN: {invoice.customer_gstin_snapshot}
            </p>
          )}
          {invoice.place_of_supply && (
            <p className="text-xs text-[#6C6877]">
              Place of Supply: {invoice.place_of_supply}
            </p>
          )}
          {(contact?.phone || contact?.email) && (
            <p className="text-xs text-[#6C6877]">
              {[contact.phone, contact.email].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>

        {/* Items Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-y border-[#E3E0E8] bg-[#F8F7F9] print:bg-transparent text-[#6C6877] font-mono uppercase text-[10px]">
                <th className="py-2.5 px-3 w-10">#</th>
                <th className="py-2.5 px-3">Description</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Rate</th>
                <th className="py-2.5 px-3 text-right">GST %</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E0E8]">
              {items.map((item, idx) => (
                <tr key={item.id}>
                  <td className="py-2.5 px-3 font-mono text-[#6C6877]">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-[#28282E]">
                    {item.description}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-right text-[#28282E]">
                    {item.quantity}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-right text-[#28282E]">
                    {formatINR(item.unit_price)}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-right text-[#6C6877]">
                    {item.gst_rate}%
                  </td>
                  <td className="py-2.5 px-3 font-mono text-right font-medium text-[#28282E]">
                    {formatINR(item.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Right-aligned Totals */}
        <div className="flex justify-end">
          <div className="w-full sm:w-72 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#6C6877]">Subtotal</span>
              <span className="font-mono">{formatINR(invoice.subtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between">
                <span className="text-[#6C6877]">
                  Discount
                  {invoice.discount_type === "percent"
                    ? ` (${invoice.discount}%)`
                    : ""}
                </span>
                <span className="font-mono">-{formatINR(discountAmount)}</span>
              </div>
            )}
            {invoice.is_inter_state ? (
              <div className="flex justify-between">
                <span className="text-[#6C6877]">IGST</span>
                <span className="font-mono">{formatINR(invoice.tax_total)}</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between">
                  <span className="text-[#6C6877]">CGST</span>
                  <span className="font-mono">{formatINR(halfTax)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6C6877]">SGST</span>
                  <span className="font-mono">
                    {formatINR(sgstTax)}
                  </span>
                </div>
              </>
            )}
            <div className="flex justify-between pt-2 border-t border-[#E3E0E8] text-sm font-bold">
              <span>Total</span>
              <span className="font-mono">{formatINR(invoice.total)}</span>
            </div>
            {invoice.amount_paid > 0 && (
              <div className="flex justify-between text-[#6C6877]">
                <span>Amount Paid</span>
                <span className="font-mono">
                  -{formatINR(invoice.amount_paid)}
                </span>
              </div>
            )}
            {(invoice.credits_applied ?? 0) > 0 && (
              <div className="flex justify-between text-[#6C6877]">
                <span>Credits Applied</span>
                <span className="font-mono">
                  -{formatINR(invoice.credits_applied ?? 0)}
                </span>
              </div>
            )}
            {balanceDue > 0 && (
              <div className="flex justify-between font-semibold text-[#28282E]">
                <span>Balance Due</span>
                <span className="font-mono">{formatINR(balanceDue)}</span>
              </div>
            )}
            {!printMode &&
              canWrite &&
              invoice.status !== "draft" &&
              invoice.status !== "cancelled" && (
                <div className="pt-2 flex justify-end">
                  <Link
                    href={`/accounting/credit-notes/new?invoiceId=${invoice.id}`}
                    className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[#E3E0E8] hover:border-[#6B5B7B] text-[#6B5B7B] transition-colors"
                  >
                    Create credit note
                  </Link>
                </div>
              )}
          </div>
        </div>

        {/* Notes & Terms */}
        {(invoice.notes || invoice.terms) && (
          <div className="pt-4 border-t border-[#E3E0E8] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {invoice.notes && (
              <div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#6C6877] mb-1">
                  Notes
                </div>
                <p className="text-[#6C6877] whitespace-pre-line">
                  {invoice.notes}
                </p>
              </div>
            )}
            {invoice.terms && (
              <div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#6C6877] mb-1">
                  Terms &amp; Conditions
                </div>
                <p className="text-[#6C6877] whitespace-pre-line">
                  {invoice.terms}
                </p>
              </div>
            )}
          </div>
        )}
      </article>

      {!printMode && role === "owner" && (
        <AuditEntityHistory entityType="invoice" entityId={invoice.id} />
      )}

      {!printMode && cogsEntry && (
        <section className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-semibold">
            Accounting entries
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5">
              <div className="font-medium text-[var(--text-main)]">
                {cogsEntry.narration}
              </div>
              <div className="text-[11px] font-mono text-[var(--text-muted)]">
                Entry #{cogsEntry.entry_number} · {formatIsoDate(cogsEntry.entry_date)}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono font-semibold text-[var(--text-main)]">
                {formatINR(fromPaiseNumber(cogsEntry.amount_paise))}
              </span>
              <Link
                href={`/accounting/journal/${cogsEntry.id}`}
                className="text-xs text-[#6B5B7B] hover:underline inline-flex items-center gap-1"
              >
                <span>View</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
          </div>
        </section>
      )}

      {!printMode && (
        <>
          <DeleteConfirmModal
            open={cancelOpen}
            title="Cancel invoice?"
            description={`Mark invoice "${invoice.invoice_number}" as cancelled?`}
            deleting={cancelling}
            onCancel={() => setCancelOpen(false)}
            onConfirm={handleCancel}
          />
          <DeleteConfirmModal
            open={deleteOpen}
            title="Delete invoice?"
            description={`Are you sure you want to delete "${invoice.invoice_number}"?`}
            deleting={deleting}
            onCancel={() => setDeleteOpen(false)}
            onConfirm={handleDelete}
          />
          <RecordPaymentModal
            open={paymentModalOpen}
            preset={{
              direction: "received",
              contact_id: invoice.contact_id,
              invoice_id: invoice.id,
              amount: balanceDue,
            }}
            onClose={() => setPaymentModalOpen(false)}
            onSaved={() => void reloadInvoice()}
          />
        </>
      )}
    </main>
  );
}
