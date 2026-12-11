"use client";

import React, { useEffect, useState } from "react";
import { AuditEntityHistory } from "@/components/accounting/accounting-audit";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  FilePlus2,
  Printer,
  RotateCcw,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import {
  AccountingSelect,
  DeleteConfirmModal,
} from "@/components/accounting/accounting-ui";
import { formatINR, formatIsoDate } from "@/components/accounting/format";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { getLocalTodayIso } from "@/lib/accounting/estimates";

type EstimateStatus = "draft" | "sent" | "accepted" | "declined" | "invoiced";

interface EstimateRecord {
  id: string;
  estimate_number: string;
  contact_id: string;
  contact_name: string | null;
  customer_gstin_snapshot: string | null;
  status: EstimateStatus;
  estimate_date: string;
  valid_until: string | null;
  reference: string | null;
  subject: string | null;
  place_of_supply: string | null;
  is_inter_state: boolean;
  subtotal: string;
  discount: string;
  discount_type: "flat" | "percent";
  taxable_total: string;
  cgst_total: string;
  sgst_total: string;
  igst_total: string;
  tax_total: string;
  total: string;
  terms: string | null;
  notes: string | null;
  is_expired: boolean;
  converted_invoice_id: string | null;
  converted_invoice_number: string | null;
}

interface EstimateItemRecord {
  id: string;
  description: string;
  hsn_code: string | null;
  quantity: number;
  unit_price: string;
  gst_rate: number;
  taxable_value: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  line_total: string;
}

interface BusinessSettings {
  business_name: string | null;
  business_address: string | null;
  business_gstin: string | null;
  business_phone: string | null;
  business_email: string | null;
}

export function EstimateDetail({
  estimateId,
  printMode = false,
}: {
  estimateId: string;
  printMode?: boolean;
}) {
  const router = useRouter();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canWrite = role === "owner" || role === "accountant";
  const canDelete = role === "owner";
  const toast = useToast();

  const [estimate, setEstimate] = useState<EstimateRecord | null>(null);
  const [items, setItems] = useState<EstimateItemRecord[]>([]);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const [convertOpen, setConvertOpen] = useState(false);
  const [convertIssueDate, setConvertIssueDate] = useState(() => getLocalTodayIso());
  const [convertDueDate, setConvertDueDate] = useState("");
  const [convertStatus, setConvertStatus] = useState<"draft" | "sent">("draft");

  useEffect(() => {
    let active = true;
    async function run() {
      try {
        const [estRes, setRes] = await Promise.all([
          fetch(`/api/accounting/estimates/${estimateId}`),
          fetch("/api/accounting/settings"),
        ]);
        if (!active) return;
        if (estRes.status === 401 || setRes.status === 401) {
          router.push("/login");
          return;
        }
        const estJson = (await estRes.json()) as {
          success?: boolean;
          estimate?: EstimateRecord;
          items?: EstimateItemRecord[];
          error?: string;
        };
        const setJson = (await setRes.json()) as {
          settings?: BusinessSettings;
        };
        if (!active) return;
        if (!estRes.ok || !estJson.success || !estJson.estimate) {
          setError(estJson.error || "Estimate not found");
          setLoading(false);
          return;
        }
        setEstimate(estJson.estimate);
        setItems(estJson.items || []);
        if (setJson.settings) setSettings(setJson.settings);
      } catch {
        if (active) setError("Unable to reach server");
      } finally {
        if (active) setLoading(false);
      }
    }
    void run();
    return () => {
      active = false;
    };
  }, [estimateId, router]);

  const handleStatusChange = async (nextStatus: EstimateStatus) => {
    if (!estimate || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/accounting/estimates/${estimate.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        estimate?: EstimateRecord;
        error?: string;
      };
      if (!res.ok || !data.success || !data.estimate) {
        toast.show({
          title: data.error || "Failed to update status",
          variant: "error",
        });
        return;
      }
      setEstimate((prev) =>
        prev
          ? {
              ...prev,
              status: data.estimate!.status,
              is_expired: data.estimate!.is_expired,
            }
          : prev
      );
      toast.show({ title: `Estimate marked as ${nextStatus}`, variant: "success" });
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = async () => {
    if (!estimate || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/accounting/estimates/${estimate.id}/duplicate`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        success?: boolean;
        estimate?: { id: string; estimate_number: string };
        error?: string;
      };
      if (!res.ok || !data.success || !data.estimate) {
        toast.show({
          title: data.error || "Failed to duplicate estimate",
          variant: "error",
        });
        setBusy(false);
        return;
      }
      toast.show({
        title: `Created duplicate ${data.estimate.estimate_number}`,
        variant: "success",
      });
      router.push(`/accounting/estimates/${data.estimate.id}`);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setBusy(false);
    }
  };

  const handleConvert = async () => {
    if (!estimate || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/accounting/estimates/${estimate.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          issue_date: convertIssueDate || undefined,
          due_date: convertDueDate || null,
          status: convertStatus,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        invoice_id?: string;
        warnings?: Array<{ message: string }>;
        error?: string;
      };
      if (!res.ok || !data.success || !data.invoice_id) {
        toast.show({
          title: data.error || "Failed to convert estimate",
          variant: "error",
        });
        setBusy(false);
        return;
      }
      if (data.warnings && data.warnings.length > 0) {
        toast.show({
          title: `Converted to invoice (${data.warnings[0].message})`,
          variant: "success",
        });
      } else {
        toast.show({ title: "Converted to invoice", variant: "success" });
      }
      router.push(`/accounting/invoices/${data.invoice_id}`);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!estimate || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/accounting/estimates/${estimate.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to delete estimate",
          variant: "error",
        });
        setBusy(false);
        return;
      }
      toast.show({ title: "Estimate deleted", variant: "success" });
      router.push("/accounting/estimates");
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="p-8 text-center text-xs text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[2px] bg-[var(--bg-surface)]">
          Loading estimate...
        </div>
      </main>
    );
  }

  if (error || !estimate) {
    return (
      <main className="max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="p-6 text-center text-xs text-rose-600 border border-rose-500/30 rounded-[2px] bg-rose-500/5">
          {error || "Estimate not found"}
        </div>
      </main>
    );
  }

  const canModify = canWrite && estimate.status !== "invoiced";
  const canConvert =
    canWrite && (estimate.status === "accepted" || estimate.status === "sent");

  return (
    <main
      className={`${
        printMode ? "max-w-3xl" : "max-w-4xl"
      } w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5`}
    >
      {!printMode && role === "owner" && (
        <AuditEntityHistory entityType="estimate" entityId={estimateId} />
      )}
      {printMode ? (
        <div className="no-print flex items-center justify-between gap-3">
          <Link
            href={`/accounting/estimates/${estimate.id}`}
            className="px-3.5 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] inline-flex items-center gap-1.5 min-h-[40px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Estimate</span>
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
              href="/accounting/estimates"
              className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Back to estimates"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <span className="px-2.5 py-1 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] capitalize">
              {estimate.status}
            </span>
            {estimate.is_expired && (
              <span className="px-2 py-0.5 text-[11px] font-medium rounded-[2px] border bg-amber-500/15 text-amber-700 border-amber-500/30">
                Expired
              </span>
            )}
            {estimate.converted_invoice_id && (
              <Link
                href={`/accounting/invoices/${estimate.converted_invoice_id}`}
                className="px-2.5 py-1 text-xs font-mono rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/10 text-[#6B5B7B] inline-flex items-center gap-1"
              >
                <span>Invoice {estimate.converted_invoice_number || "View"}</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canModify && (
              <Link
                href={`/accounting/estimates/${estimate.id}/edit`}
                className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] inline-flex items-center gap-1.5 min-h-[40px]"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </Link>
            )}
            {canWrite && estimate.status === "draft" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleStatusChange("sent")}
                className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Mark Sent</span>
              </button>
            )}
            {canWrite && estimate.status === "sent" && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleStatusChange("accepted")}
                  className="px-3 py-2 text-xs font-medium rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Mark Accepted</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleStatusChange("declined")}
                  className="px-3 py-2 text-xs font-medium rounded-[2px] border border-rose-500/30 text-rose-600 hover:bg-rose-500/10 inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Decline</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleStatusChange("draft")}
                  className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Back to Draft</span>
                </button>
              </>
            )}
            {canWrite && estimate.status === "accepted" && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleStatusChange("sent")}
                  className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Re-open</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleStatusChange("declined")}
                  className="px-3 py-2 text-xs font-medium rounded-[2px] border border-rose-500/30 text-rose-600 hover:bg-rose-500/10 inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Decline</span>
                </button>
              </>
            )}
            {canWrite && estimate.status === "declined" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleStatusChange("draft")}
                className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reopen as Draft</span>
              </button>
            )}
            {canConvert && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConvertOpen(true)}
                className="px-3.5 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Convert to Invoice</span>
              </button>
            )}
            {canWrite && (
              <button
                type="button"
                disabled={busy}
                onClick={handleDuplicate}
                className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplicate</span>
              </button>
            )}
            <Link
              href={`/accounting/estimates/${estimate.id}?print=1`}
              className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] inline-flex items-center gap-1.5 min-h-[40px]"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </Link>
            {canDelete && estimate.status !== "invoiced" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeleteOpen(true)}
                className="px-3 py-2 text-xs font-medium rounded-[2px] border border-rose-500/30 text-rose-600 hover:bg-rose-500/10 inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Document Sheet */}
      <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div className="space-y-1">
            <div className="text-base font-semibold text-[var(--text-main)]">
              {settings?.business_name || "Your Business"}
            </div>
            {settings?.business_address && (
              <div className="text-xs text-[var(--text-muted)] whitespace-pre-line">
                {settings.business_address}
              </div>
            )}
            {settings?.business_gstin && (
              <div className="text-xs font-mono text-[var(--text-muted)]">
                GSTIN: {settings.business_gstin}
              </div>
            )}
          </div>
          <div className="text-right space-y-1">
            <div className="text-lg font-bold tracking-wide uppercase text-[#6B5B7B]">
              ESTIMATE
            </div>
            <div className="text-sm font-mono font-semibold text-[var(--text-main)]">
              {estimate.estimate_number}
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Date: <span className="font-mono">{formatIsoDate(estimate.estimate_date)}</span>
            </div>
            {estimate.valid_until && (
              <div className="text-xs text-[var(--text-muted)]">
                Valid Until: <span className="font-mono">{formatIsoDate(estimate.valid_until)}</span>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              Prepared For
            </div>
            <div className="font-semibold text-[var(--text-main)]">
              {estimate.contact_name || "—"}
            </div>
            {estimate.customer_gstin_snapshot && (
              <div className="font-mono text-[var(--text-muted)]">
                GSTIN: {estimate.customer_gstin_snapshot}
              </div>
            )}
            {estimate.place_of_supply && (
              <div className="text-[var(--text-muted)]">
                Place of Supply: {estimate.place_of_supply}
              </div>
            )}
          </div>
          <div className="space-y-1 sm:text-right">
            {estimate.subject && (
              <div>
                <span className="text-[var(--text-muted)]">Subject: </span>
                <span className="font-medium text-[var(--text-main)]">{estimate.subject}</span>
              </div>
            )}
            {estimate.reference && (
              <div>
                <span className="text-[var(--text-muted)]">Reference: </span>
                <span className="font-mono text-[var(--text-main)]">{estimate.reference}</span>
              </div>
            )}
          </div>
        </div>

        <div className="overflow-x-auto border border-[var(--border-subtle)] rounded-[2px]">
          <table className="w-full text-xs">
            <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
              <tr>
                <th className="text-left px-3 py-2 font-medium">Description</th>
                <th className="text-left px-3 py-2 font-medium">HSN</th>
                <th className="text-right px-3 py-2 font-medium">Qty</th>
                <th className="text-right px-3 py-2 font-medium">Rate</th>
                <th className="text-right px-3 py-2 font-medium">GST</th>
                <th className="text-right px-3 py-2 font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {items.map((it) => (
                <tr key={it.id}>
                  <td className="px-3 py-2 text-[var(--text-main)]">{it.description}</td>
                  <td className="px-3 py-2 font-mono text-[var(--text-muted)]">
                    {it.hsn_code || "—"}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">{it.quantity}</td>
                  <td className="px-3 py-2 text-right font-mono">
                    {formatINR(fromPaiseNumber(toPaise(it.unit_price)))}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">{it.gst_rate}%</td>
                  <td className="px-3 py-2 text-right font-mono font-medium">
                    {formatINR(fromPaiseNumber(toPaise(it.line_total)))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col sm:flex-row justify-between gap-4">
          <div className="space-y-2 text-xs max-w-md">
            {estimate.terms && (
              <div>
                <div className="font-medium text-[var(--text-main)]">Terms & Conditions</div>
                <div className="text-[var(--text-muted)] whitespace-pre-line">
                  {estimate.terms}
                </div>
              </div>
            )}
            {estimate.notes && (
              <div>
                <div className="font-medium text-[var(--text-main)]">Notes</div>
                <div className="text-[var(--text-muted)] whitespace-pre-line">
                  {estimate.notes}
                </div>
              </div>
            )}
          </div>

          <div className="w-full sm:w-64 space-y-1.5 text-xs font-mono">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Subtotal</span>
              <span>{formatINR(fromPaiseNumber(toPaise(estimate.subtotal)))}</span>
            </div>
            {toPaise(estimate.discount) > 0 && (
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Discount</span>
                <span>-{formatINR(fromPaiseNumber(toPaise(estimate.discount)))}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Taxable Value</span>
              <span>{formatINR(fromPaiseNumber(toPaise(estimate.taxable_total)))}</span>
            </div>
            {estimate.is_inter_state ? (
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">IGST</span>
                <span>{formatINR(fromPaiseNumber(toPaise(estimate.igst_total)))}</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">CGST</span>
                  <span>{formatINR(fromPaiseNumber(toPaise(estimate.cgst_total)))}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">SGST</span>
                  <span>{formatINR(fromPaiseNumber(toPaise(estimate.sgst_total)))}</span>
                </div>
              </>
            )}
            <div className="flex justify-between text-sm font-semibold pt-2 border-t border-[var(--border-subtle)]">
              <span>Estimated Total</span>
              <span>{formatINR(fromPaiseNumber(toPaise(estimate.total)))}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Convert to Invoice Modal */}
      {convertOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[var(--text-main)]">
              Convert {estimate.estimate_number} to Invoice
            </h2>
            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="block font-medium text-[var(--text-main)]">
                  Invoice Status
                </label>
                <AccountingSelect
                  ariaLabel="Invoice status"
                  value={convertStatus}
                  options={[
                    { value: "draft", label: "Draft (no ledger posting yet)" },
                    { value: "sent", label: "Sent (posts to ledger & stock)" },
                  ]}
                  onChange={(v) => setConvertStatus(v as "draft" | "sent")}
                />
              </div>
              <div className="space-y-1">
                <label className="block font-medium text-[var(--text-main)]">
                  Issue Date
                </label>
                <input
                  type="date"
                  value={convertIssueDate}
                  onChange={(e) => setConvertIssueDate(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-medium text-[var(--text-main)]">
                  Due Date (optional)
                </label>
                <input
                  type="date"
                  value={convertDueDate}
                  onChange={(e) => setConvertDueDate(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConvertOpen(false)}
                className="px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConvert}
                className="px-4 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] cursor-pointer"
              >
                {busy ? "Converting..." : "Create Invoice"}
              </button>
            </div>
          </div>
        </div>
      )}

      <DeleteConfirmModal
        open={deleteOpen}
        title="Delete Estimate"
        description={`Delete estimate ${estimate.estimate_number}? This action cannot be undone.`}
        deleting={busy}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
      />
    </main>
  );
}
