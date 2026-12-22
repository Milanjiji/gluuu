"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  FileCheck2,
  Loader2,
  PackageCheck,
  Printer,
  X,
  XCircle,
} from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import {
  BusinessDetailsWarningBanner,
  getPoLineRemaining,
  PoReceiveAndBillModal,
  PoStatusBadge,
  type PoBusinessSettings,
} from "@/components/accounting/purchase-orders-shared";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";
import { useToast } from "@/components/ui/toast-provider";

interface PoDetailOrder {
  id: string;
  contact_id: string;
  order_number: string;
  status: string;
  order_date: string;
  expected_date: string | null;
  reference: string | null;
  vendor_gstin_snapshot: string | null;
  is_inter_state: boolean;
  subtotal: string | number;
  discount: string | number;
  discount_type: string;
  taxable_total: string | number;
  cgst_total: string | number;
  sgst_total: string | number;
  igst_total: string | number;
  tax_total: string | number;
  total: string | number;
  terms: string | null;
  notes: string | null;
  advance_details?: string | null;
  delivery_address?: string | null;
  contact_name: string;
  contact_address?: string | null;
  contact_phone?: string | null;
  contact_email?: string | null;
}

interface PoDetailLine {
  id: string;
  item_id?: string | null;
  description: string;
  hsn_code: string | null;
  quantity: string | number;
  unit_price: string | number;
  gst_rate: string | number;
  taxable_value: string | number;
  cgst_amount: string | number;
  sgst_amount: string | number;
  igst_amount: string | number;
  line_total: string | number;
  billed_quantity?: string | number;
  remaining_quantity?: string | number;
  invoiced_qty?: string | number;
}

const FIRST_PAGE_MAX_ITEMS = 5;
const NEXT_PAGE_MAX_ITEMS = 8;

function paginatePoLines<T>(
  items: T[],
  firstPageMax = FIRST_PAGE_MAX_ITEMS,
  nextPageMax = NEXT_PAGE_MAX_ITEMS
): Array<{ items: T[]; startIndex: number }> {
  if (items.length === 0) return [{ items: [], startIndex: 0 }];
  const pages: Array<{ items: T[]; startIndex: number }> = [];
  let cursor = 0;
  const firstSlice = items.slice(0, firstPageMax);
  pages.push({ items: firstSlice, startIndex: 0 });
  cursor = firstSlice.length;
  while (cursor < items.length) {
    const slice = items.slice(cursor, cursor + nextPageMax);
    pages.push({ items: slice, startIndex: cursor });
    cursor += slice.length;
  }
  return pages;
}

export function PurchaseOrderDetail({
  orderId,
  autoPrint = false,
}: {
  orderId: string;
  autoPrint?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const { role } = useActiveBusinessRole();
  const canEdit = role === "owner" || role === "accountant";

  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [showBillModal, setShowBillModal] = useState(false);
  const [showGrnModal, setShowGrnModal] = useState(false);
  const [grnChallan, setGrnChallan] = useState("");
  const [grnDate, setGrnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [grnNotes, setGrnNotes] = useState("");
  const [grnQtys, setGrnQtys] = useState<Record<string, string>>({});
  const [submittingGrn, setSubmittingGrn] = useState(false);
  const [order, setOrder] = useState<PoDetailOrder | null>(null);
  const [lines, setLines] = useState<PoDetailLine[]>([]);
  const [settings, setSettings] = useState<PoBusinessSettings | null>(null);
  const [linkedBills, setLinkedBills] = useState<
    Array<{
      id: string;
      number: string;
      internal_number: string;
      status: string;
      date: string;
      total: string;
    }>
  >([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [poRes, setRes, docsRes] = await Promise.all([
        fetch(`/api/accounting/purchase-orders/${orderId}`, { cache: "no-store" }),
        fetch("/api/accounting/settings", { cache: "no-store" }),
        fetch(`/api/accounting/purchase-orders/${orderId}/documents`, { cache: "no-store" }),
      ]);
      if (poRes.ok) {
        const pd = (await poRes.json()) as {
          order?: PoDetailOrder;
          lines?: PoDetailLine[];
        };
        setOrder(pd.order ?? null);
        setLines(pd.lines ?? []);
      }
      if (setRes.ok) {
        const sd = (await setRes.json()) as { settings?: PoBusinessSettings };
        setSettings(sd.settings ?? null);
      }
      if (docsRes.ok) {
        const dd = (await docsRes.json()) as {
          documents?: Array<{
            id: string;
            number: string;
            internal_number: string;
            status: string;
            date: string;
            total: string;
          }>;
        };
        setLinkedBills(dd.documents ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(t);
  }, [loadData]);

  useEffect(() => {
    if (!autoPrint || loading || !order) return;
    const t = window.setTimeout(() => window.print(), 300);
    return () => window.clearTimeout(t);
  }, [autoPrint, loading, order]);

  const handleStatusChange = async (status: "confirmed" | "cancelled") => {
    if (!order || acting) return;
    setActing(true);
    try {
      const res = await fetch(`/api/accounting/purchase-orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.show({ title: data.error || "Could not update status", variant: "error" });
        return;
      }
      toast.show({ title: status === "confirmed" ? "Purchase Order confirmed." : "Purchase Order cancelled." });
      await loadData();
    } finally {
      setActing(false);
    }
  };

  const handleReviseAsNew = async () => {
    if (!order || acting) return;
    setActing(true);
    try {
      const res = await fetch(`/api/accounting/purchase-orders/${order.id}/duplicate`, {
        method: "POST",
      });
      const data = (await res.json().catch(() => ({}))) as {
        order?: { id: string; order_number?: string };
        error?: string;
      };
      if (!res.ok || !data.order) {
        toast.show({ title: data.error || "Could not create revised PO", variant: "error" });
        return;
      }
      toast.show({
        title: `Created new draft ${data.order.order_number || "PO"} from ${order.order_number}.`,
      });
      router.push(`/accounting/purchase-orders/${data.order.id}/edit`);
    } finally {
      setActing(false);
    }
  };

  const handleConvertToBill = () => {
    if (!order || acting) return;
    const hasRemaining = lines.some((l) => getPoLineRemaining(l) > 0);
    if (!hasRemaining) {
      toast.show({ title: "All items on this PO have already been billed.", variant: "error" });
      return;
    }
    setShowBillModal(true);
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading Purchase Order...</span>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="p-6 space-y-3">
        <p className="text-sm text-[var(--text-main)]">Purchase order not found.</p>
        <Link
          href="/accounting/purchase-orders"
          className="text-xs text-[#6B5B7B] hover:underline"
        >
          ← Back to Purchase Orders
        </Link>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl space-y-5 print:p-0 print:max-w-none">
      {/* Screen Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <Link
            href="/accounting/purchase-orders"
            className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold font-mono text-[var(--text-main)]">
              {order.order_number}
            </h1>
            <PoStatusBadge status={order.status} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save PDF</span>
          </button>

          {canEdit && order.status === "draft" && (
            <Link
              href={`/accounting/purchase-orders/${order.id}/edit`}
              className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit</span>
            </Link>
          )}

          {canEdit && order.status === "confirmed" && (
            <button
              type="button"
              disabled={acting}
              onClick={() => void handleReviseAsNew()}
              className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit as New PO</span>
            </button>
          )}

          {canEdit && order.status === "draft" && (
            <button
              type="button"
              disabled={acting}
              onClick={() => void handleStatusChange("confirmed")}
              className="px-3 py-1.5 rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Confirm PO</span>
            </button>
          )}

          {canEdit && order.status === "confirmed" && (
            <>
              <button
                type="button"
                disabled={acting}
                onClick={() => {
                  const init: Record<string, string> = {};
                  for (const ln of lines) {
                    init[ln.id] = String(getPoLineRemaining(ln));
                  }
                  setGrnQtys(init);
                  setGrnChallan("");
                  setGrnDate(new Date().toISOString().slice(0, 10));
                  setGrnNotes("");
                  setShowGrnModal(true);
                }}
                className="px-3.5 py-1.5 rounded-[2px] border border-[#6B5B7B] bg-[#F4F0F7] dark:bg-[#2C2535] text-[#6B5B7B] dark:text-[#C5B3D9] hover:bg-[#6B5B7B] hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <PackageCheck className="w-3.5 h-3.5" />
                <span>Receive Goods (GRN)</span>
              </button>
              <button
                type="button"
                disabled={acting}
                onClick={handleConvertToBill}
                className="px-3.5 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>Receive &amp; Create Bill</span>
              </button>
            </>
          )}

          {canEdit && order.status === "draft" && (
            <button
              type="button"
              disabled={acting}
              onClick={() => void handleStatusChange("cancelled")}
              className="px-3 py-1.5 rounded-[2px] border border-rose-300 text-rose-700 hover:bg-rose-500/10 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </button>
          )}
        </div>
      </div>

      <div className="print:hidden space-y-3">
        <BusinessDetailsWarningBanner settings={settings} />
        {linkedBills.length > 0 && (
          <div className="p-3.5 rounded-[2px] border border-[#6B5B7B]/40 bg-[#F4F0F7] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#28282E]">
              <p className="font-semibold">
                {linkedBills.length === 1
                  ? "Purchase Bill created from this PO"
                  : `${linkedBills.length} Purchase Bills created from this PO`}
              </p>
              <p className="text-[11px] text-[#555562]">
                Open the linked bill to review received stock, record payment, or check Amount Due.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {linkedBills.map((b) => (
                <Link
                  key={b.id}
                  href={`/accounting/bills/${b.id}`}
                  className="px-3 py-1.5 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white text-xs font-medium inline-flex items-center gap-2 transition-colors"
                >
                  <span className="font-mono">{b.internal_number || b.number}</span>
                  <span className="px-1.5 py-0.5 text-[10px] uppercase rounded-[2px] bg-[#F2C14E] text-[#28282E] font-semibold">
                    {b.status}
                  </span>
                  <span>· ₹{b.total} →</span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Printable A4 Purchase Order Pages */}
      {(() => {
        const pages = paginatePoLines(lines);
        const totalPages = pages.length;

        return (
          <div className="space-y-6 print:space-y-0">
            {pages.map((page, pageIdx) => {
              const isFirstPage = pageIdx === 0;
              const isLastPage = pageIdx === totalPages - 1;

              return (
                <div
                  key={pageIdx}
                  className={`w-full max-w-[210mm] mx-auto bg-white text-[#28282E] border border-[#E3E0E8] rounded-[2px] p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-xs print:border-0 print:shadow-none print:p-0 print:min-h-[275mm] ${
                    !isLastPage ? "print:break-after-page" : ""
                  }`}
                >
                  <div className="space-y-5">
                    {isFirstPage ? (
                      <>
                        {/* Full Document Header on Page 1 */}
                        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E3E0E8] pb-5">
                          <div className="flex items-start gap-4 min-w-0">
                            {settings?.business_logo_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={settings.business_logo_url}
                                alt={settings.business_name || "Company Logo"}
                                className="w-16 h-16 object-contain rounded-[2px] border border-[#E3E0E8] p-1 shrink-0 bg-white"
                              />
                            ) : null}
                            <div className="space-y-1 text-xs">
                              <h2 className="text-base font-bold text-[#28282E]">
                                {settings?.business_name?.trim() || "Your Business Name"}
                              </h2>
                              {settings?.business_address ? (
                                <p className="text-[#555562] whitespace-pre-line max-w-sm">
                                  {settings.business_address}
                                </p>
                              ) : null}
                              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[#555562]">
                                {settings?.business_phone && <span>Ph: {settings.business_phone}</span>}
                                {settings?.business_email && <span>{settings.business_email}</span>}
                                {settings?.business_gstin && (
                                  <span className="font-mono">GSTIN: {settings.business_gstin}</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="text-right space-y-1">
                            <p className="text-lg font-bold tracking-wider uppercase text-[#6B5B7B]">
                              Purchase Order
                            </p>
                            <p className="text-sm font-mono font-semibold text-[#28282E]">
                              {order.order_number}
                            </p>
                            <div className="text-[11px] text-[#555562] space-y-0.5 pt-1">
                              <p>
                                PO Date:{" "}
                                <span className="font-mono text-[#28282E]">
                                  {String(order.order_date).slice(0, 10)}
                                </span>
                              </p>
                              {order.expected_date && (
                                <p>
                                  Expected Delivery:{" "}
                                  <span className="font-mono text-[#28282E]">
                                    {String(order.expected_date).slice(0, 10)}
                                  </span>
                                </p>
                              )}
                              {order.reference && (
                                <p>
                                  Ref: <span className="text-[#28282E]">{order.reference}</span>
                                </p>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Supplier & Delivery Location */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                          <div className="p-3.5 rounded-[2px] border border-[#E3E0E8] bg-[#F8F7F9] space-y-1">
                            <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                              Supplier (To)
                            </p>
                            <p className="font-semibold text-sm text-[#28282E]">{order.contact_name}</p>
                            {order.contact_address && (
                              <p className="text-[#555562] whitespace-pre-line">{order.contact_address}</p>
                            )}
                            <div className="text-[11px] text-[#555562] space-y-0.5">
                              {order.vendor_gstin_snapshot && (
                                <p className="font-mono">GSTIN: {order.vendor_gstin_snapshot}</p>
                              )}
                              {order.contact_phone && <p>Ph: {order.contact_phone}</p>}
                              {order.contact_email && <p>{order.contact_email}</p>}
                            </div>
                          </div>

                          <div className="p-3.5 rounded-[2px] border border-[#E3E0E8] bg-[#F8F7F9] space-y-1">
                            <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                              Deliver To (Delivery Location)
                            </p>
                            <p className="font-semibold text-sm text-[#28282E]">
                              {settings?.business_name?.trim() || "Store Address"}
                            </p>
                            {order.delivery_address || settings?.business_address ? (
                              <p className="text-[#555562] whitespace-pre-line">
                                {order.delivery_address || settings?.business_address}
                              </p>
                            ) : (
                              <p className="text-[#8E7D9F] italic">No delivery address configured</p>
                            )}
                            {settings?.business_phone && (
                              <p className="text-[11px] text-[#555562]">Ph: {settings.business_phone}</p>
                            )}
                          </div>
                        </div>
                      </>
                    ) : (
                      /* Compact Continuation Header on Page 2+ */
                      <div className="flex items-center justify-between gap-4 border-b border-[#E3E0E8] pb-3 text-xs">
                        <div>
                          <p className="font-semibold text-[#28282E]">
                            {settings?.business_name?.trim() || "Purchase Order"}
                          </p>
                          <p className="text-[11px] text-[#555562]">
                            Supplier: {order.contact_name}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono font-semibold text-[#6B5B7B]">
                            {order.order_number} (Continued)
                          </p>
                          <p className="text-[11px] text-[#555562]">
                            Page {pageIdx + 1} of {totalPages}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Items Table for this A4 Page */}
                    <div className="overflow-x-auto border border-[#E3E0E8] rounded-[2px]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#28282E] text-white text-[10px] font-mono uppercase tracking-wider">
                            <th className="py-2 px-3 w-10">#</th>
                            <th className="py-2 px-3">Item &amp; Description</th>
                            <th className="py-2 px-3">HSN/SAC</th>
                            <th className="py-2 px-3 text-right">Qty</th>
                            <th className="py-2 px-3 text-right">Rate</th>
                            <th className="py-2 px-3 text-right">GST</th>
                            <th className="py-2 px-3 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E3E0E8]">
                          {page.items.map((line, idx) => (
                            <tr key={line.id}>
                              <td className="py-2.5 px-3 font-mono text-[#555562]">
                                {page.startIndex + idx + 1}
                              </td>
                              <td className="py-2.5 px-3 font-medium text-[#28282E]">
                                {line.description}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[#555562]">
                                {line.hsn_code || "—"}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono">
                                {Number(line.quantity)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono">
                                {formatINR(Number(line.unit_price))}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-[#555562]">
                                {Number(line.gst_rate)}%
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono">
                                <span className="font-semibold block">
                                  {formatINR(Number(line.line_total))}
                                </span>
                                <span className="text-[10px] text-[#555562]">
                                  Excl. {formatINR(Number(line.taxable_value))}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Totals & Terms on Final Page Only */}
                    {isLastPage && (
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 pt-2">
                        <div className="sm:col-span-7 space-y-3 text-xs">
                          {order.advance_details && (
                            <div className="p-2.5 rounded-[2px] border border-[#E3E0E8] bg-[#FEF9EC]">
                              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B] mb-0.5">
                                Advance / Payment Arrangement
                              </p>
                              <p className="text-[#28282E] whitespace-pre-line">
                                {order.advance_details}
                              </p>
                            </div>
                          )}
                          {order.terms && (
                            <div>
                              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B] mb-1">
                                Payment &amp; Delivery Terms
                              </p>
                              <p className="text-[#555562] whitespace-pre-line">{order.terms}</p>
                            </div>
                          )}
                          {order.notes && (
                            <div>
                              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B] mb-1">
                                Notes
                              </p>
                              <p className="text-[#555562] whitespace-pre-line">{order.notes}</p>
                            </div>
                          )}
                        </div>

                        <div className="sm:col-span-5 space-y-1.5 text-xs border border-[#E3E0E8] rounded-[2px] p-3.5 bg-[#F8F7F9]">
                          <div className="flex justify-between text-[#555562]">
                            <span>Subtotal</span>
                            <span className="font-mono">{formatINR(Number(order.subtotal))}</span>
                          </div>
                          {Number(order.discount) > 0 && (
                            <div className="flex justify-between text-[#555562]">
                              <span>Discount</span>
                              <span className="font-mono">
                                -
                                {order.discount_type === "percent"
                                  ? `${order.discount}%`
                                  : formatINR(Number(order.discount))}
                              </span>
                            </div>
                          )}
                          {Number(order.cgst_total) > 0 && (
                            <div className="flex justify-between text-[#555562]">
                              <span>CGST</span>
                              <span className="font-mono">
                                {formatINR(Number(order.cgst_total))}
                              </span>
                            </div>
                          )}
                          {Number(order.sgst_total) > 0 && (
                            <div className="flex justify-between text-[#555562]">
                              <span>SGST</span>
                              <span className="font-mono">
                                {formatINR(Number(order.sgst_total))}
                              </span>
                            </div>
                          )}
                          {Number(order.igst_total) > 0 && (
                            <div className="flex justify-between text-[#555562]">
                              <span>IGST</span>
                              <span className="font-mono">
                                {formatINR(Number(order.igst_total))}
                              </span>
                            </div>
                          )}
                          <div className="flex justify-between font-bold text-sm text-[#28282E] pt-2 border-t border-[#E3E0E8]">
                            <span>Order Total</span>
                            <span className="font-mono">{formatINR(Number(order.total))}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Page Footer */}
                  {isLastPage ? (
                    <div className="pt-6 border-t border-[#E3E0E8] flex items-end justify-between gap-4">
                      <div className="text-xs text-[#555562]">
                        <div className="w-44 border-b border-[#E3E0E8] mb-1.5 h-8" />
                        <p className="font-medium text-[#28282E]">Authorized Signatory</p>
                        <p className="text-[11px]">
                          {settings?.business_name?.trim() || "For Store"}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        {totalPages > 1 && (
                          <span className="text-[10px] font-mono text-[#555562]">
                            Page {pageIdx + 1} of {totalPages}
                          </span>
                        )}
                        <div className="px-2.5 py-1 rounded-[2px] border border-[#E3E0E8] bg-[#F4F0F7] text-[10px] font-mono font-medium text-[#6B5B7B]">
                          Made with Gluuu
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-4 border-t border-[#E3E0E8] flex items-center justify-between text-[10px] font-mono text-[#555562]">
                      <span>Continued on next page...</span>
                      <span>
                        Page {pageIdx + 1} of {totalPages}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })()}

      {showBillModal && (
        <PoReceiveAndBillModal
          orderId={order.id}
          orderNumber={order.order_number}
          lines={lines}
          existingBillCount={linkedBills.length}
          onClose={() => setShowBillModal(false)}
          onSuccess={(billId) => {
            setShowBillModal(false);
            router.push(`/accounting/bills/${billId}`);
          }}
        />
      )}

      {showGrnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
          <div className="w-full max-w-2xl rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Receive Goods (GRN) — {order.order_number}
                </h2>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Adds stock immediately without waiting for the supplier bill. You can create the bill from this GRN later.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGrnModal(false)}
                className="p-1 rounded-[2px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const payloadLines = lines
                  .map((ln) => ({
                    purchase_order_item_id: ln.id,
                    item_id: ln.item_id ?? null,
                    description: ln.description,
                    hsn_code: ln.hsn_code ?? null,
                    quantity_received: Number(grnQtys[ln.id] ?? 0),
                    unit_price: Number(ln.unit_price),
                  }))
                  .filter((ln) => Number.isFinite(ln.quantity_received) && ln.quantity_received > 0);
                if (payloadLines.length === 0) {
                  toast.show({
                    title: "Enter a positive received quantity for at least one item",
                    variant: "error",
                  });
                  return;
                }
                setSubmittingGrn(true);
                try {
                  const res = await fetch("/api/accounting/grns", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      contact_id: order.contact_id,
                      purchase_order_id: order.id,
                      challan_number: grnChallan.trim() || null,
                      grn_date: grnDate,
                      notes: grnNotes.trim() || null,
                      lines: payloadLines,
                    }),
                  });
                  const data = (await res.json().catch(() => ({}))) as {
                    error?: string;
                    grn?: { id: string; grn_number: string };
                  };
                  if (!res.ok || !data.grn) {
                    throw new Error(data.error ?? "Failed to create GRN");
                  }
                  toast.show({ title: `GRN ${data.grn.grn_number} recorded — stock updated` });
                  setShowGrnModal(false);
                  router.push(`/accounting/grns/${data.grn.id}`);
                } catch (err) {
                  toast.show({
                    title: err instanceof Error ? err.message : "Failed to create GRN",
                    variant: "error",
                  });
                } finally {
                  setSubmittingGrn(false);
                }
              }}
              className="p-4 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    GRN Date
                  </label>
                  <input
                    type="date"
                    required
                    value={grnDate}
                    onChange={(e) => setGrnDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Supplier Challan / Delivery Note #
                  </label>
                  <input
                    type="text"
                    value={grnChallan}
                    onChange={(e) => setGrnChallan(e.target.value)}
                    placeholder="Optional delivery challan number"
                    className="w-full px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
              </div>

              <div className="border border-[var(--border-subtle)] rounded-[2px] overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[var(--bg-canvas)] border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">Item</th>
                      <th className="text-right px-3 py-2 font-medium">Ordered</th>
                      <th className="text-right px-3 py-2 font-medium w-32">Qty Received</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {lines.map((ln) => (
                      <tr key={ln.id}>
                        <td className="px-3 py-2 text-[var(--text-primary)]">{ln.description}</td>
                        <td className="px-3 py-2 text-right font-mono text-[var(--text-secondary)]">
                          {ln.quantity}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={grnQtys[ln.id] ?? ""}
                            onKeyDown={(e) => {
                              if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                                e.preventDefault();
                                const cur = Number(grnQtys[ln.id] ?? 0) || 0;
                                const next = Math.max(0, cur + (e.key === "ArrowUp" ? 1 : -1));
                                setGrnQtys((prev) => ({ ...prev, [ln.id]: String(next) }));
                              }
                            }}
                            onChange={(e) =>
                              setGrnQtys((prev) => ({ ...prev, [ln.id]: e.target.value }))
                            }
                            className="w-24 px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-right font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[#6B5B7B]"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={grnNotes}
                  onChange={(e) => setGrnNotes(e.target.value)}
                  placeholder="Optional inspection or receiving remarks"
                  className="w-full px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] outline-none focus:border-[#6B5B7B]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setShowGrnModal(false)}
                  className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] hover:border-[#6B5B7B] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingGrn}
                  className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submittingGrn && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirm Receipt &amp; Update Stock</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
