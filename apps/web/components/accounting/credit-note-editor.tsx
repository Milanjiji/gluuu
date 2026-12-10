"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { formatINR, localTodayIso } from "@/components/accounting/format";
import { INDIAN_STATES, normalizeStateCode } from "@/lib/accounting/indian-states";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";

interface ContactOption {
  id: string;
  name: string;
  type: "customer" | "vendor" | "both";
  state: string | null;
}

interface ItemOption {
  id: string;
  name: string;
  sale_price: number;
  gst_rate: number;
  hsn_code: string | null;
  track_stock: boolean;
}

interface CreditNoteLineInput {
  key: string;
  invoice_item_id: string | null;
  item_id: string | null;
  description: string;
  hsn_code: string;
  quantity: string;
  unit_price: string;
  gst_rate: string;
  return_to_stock: boolean;
  max_qty?: number | null;
}

export function CreditNoteEditor({ creditNoteId }: { creditNoteId?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const prefillInvoiceId = searchParams.get("invoiceId") || "";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [items, setItems] = useState<ItemOption[]>([]);
  const [businessState, setBusinessState] = useState<string | null>(null);

  const [contactId, setContactId] = useState("");
  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const [linkedInvoiceNumber, setLinkedInvoiceNumber] = useState<string | null>(null);
  const [cnDate, setCnDate] = useState(() => localTodayIso());
  const [reason, setReason] = useState("");
  const [placeOfSupply, setPlaceOfSupply] = useState("");
  const [isInterState, setIsInterState] = useState(false);
  const [discount, setDiscount] = useState("0");
  const [discountType, setDiscountType] = useState<"flat" | "percent">("flat");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<CreditNoteLineInput[]>([
    {
      key: "l-1",
      invoice_item_id: null,
      item_id: null,
      description: "",
      hsn_code: "",
      quantity: "1",
      unit_price: "0",
      gst_rate: "18",
      return_to_stock: false,
    },
  ]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetch("/api/accounting/contacts?type=customer,both&limit=200", {
        signal: controller.signal,
      }).then((r) => r.json()),
      fetch("/api/accounting/items?limit=200", { signal: controller.signal }).then(
        (r) => r.json()
      ),
      fetch("/api/accounting/settings", { signal: controller.signal }).then((r) =>
        r.json()
      ),
    ])
      .then(async ([cData, iData, sData]) => {
        setContacts(cData?.contacts ?? []);
        setItems(iData?.items ?? []);
        const bizSt = normalizeStateCode(sData?.settings?.business_state);
        setBusinessState(bizSt);

        if (creditNoteId) {
          const cnRes = await fetch(`/api/accounting/credit-notes/${creditNoteId}`, {
            signal: controller.signal,
          });
          const cnData = await cnRes.json();
          if (cnRes.ok && cnData.success && cnData.credit_note) {
            const cn = cnData.credit_note;
            setContactId(cn.contact_id);
            setInvoiceId(cn.invoice_id || null);
            setLinkedInvoiceNumber(cn.invoice_number || null);
            setCnDate(cn.credit_note_date);
            setReason(cn.reason || "");
            setPlaceOfSupply(cn.place_of_supply || "");
            setIsInterState(Boolean(cn.is_inter_state));
            setDiscount(String(cn.discount ?? 0));
            setDiscountType(cn.discount_type || "flat");
            setNotes(cn.notes || "");
            setLines(
              (cnData.items || []).map(
                (
                  l: {
                    id: string;
                    invoice_item_id: string | null;
                    item_id: string | null;
                    description: string;
                    hsn_code: string | null;
                    quantity: number;
                    unit_price: number;
                    gst_rate: number;
                    return_to_stock: boolean;
                  },
                  idx: number
                ) => ({
                  key: l.id || `l-${idx}`,
                  invoice_item_id: l.invoice_item_id,
                  item_id: l.item_id,
                  description: l.description,
                  hsn_code: l.hsn_code || "",
                  quantity: String(l.quantity),
                  unit_price: String(l.unit_price),
                  gst_rate: String(l.gst_rate),
                  return_to_stock: Boolean(l.return_to_stock),
                })
              )
            );
          }
        } else if (prefillInvoiceId) {
          const credRes = await fetch(
            `/api/accounting/invoices/${prefillInvoiceId}/creditable`,
            { signal: controller.signal }
          );
          const credData = await credRes.json();
          if (credRes.ok && credData.success && credData.invoice) {
            setInvoiceId(credData.invoice.id);
            setLinkedInvoiceNumber(credData.invoice.invoice_number);
            setContactId(credData.invoice.contact_id);
            setPlaceOfSupply(credData.invoice.place_of_supply || "");
            setIsInterState(Boolean(credData.invoice.is_inter_state));
            const availLines = (credData.lines || []).filter(
              (l: { qty_available: string }) => Number(l.qty_available) > 0
            );
            if (availLines.length > 0) {
              setLines(
                availLines.map(
                  (
                    l: {
                      invoice_item_id: string;
                      item_id: string | null;
                      description: string;
                      hsn_code: string | null;
                      qty_available: string;
                      unit_price: number;
                      gst_rate: number;
                      track_stock: boolean;
                    },
                    idx: number
                  ) => ({
                    key: l.invoice_item_id || `inv-${idx}`,
                    invoice_item_id: l.invoice_item_id,
                    item_id: l.item_id,
                    description: l.description,
                    hsn_code: l.hsn_code || "",
                    quantity: String(Number(l.qty_available)),
                    unit_price: String(l.unit_price),
                    gst_rate: String(l.gst_rate),
                    return_to_stock: Boolean(l.track_stock),
                    max_qty: Number(l.qty_available),
                  })
                )
              );
            }
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [creditNoteId, prefillInvoiceId]);

  const itemMap = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const computed = useMemo(() => {
    try {
      return computeInvoicePaise({
        items: lines.map((l) => ({
          item_id: l.item_id,
          description: l.description || "Item",
          quantity: Math.max(0, Number(l.quantity) || 0),
          unit_price: Math.max(0, Number(l.unit_price) || 0),
          gst_rate: Math.max(0, Number(l.gst_rate) || 0),
          hsn_code: l.hsn_code || null,
        })),
        discount: Math.max(0, Number(discount) || 0),
        discount_type: discountType,
        is_inter_state: isInterState,
      });
    } catch {
      return null;
    }
  }, [lines, discount, discountType, isInterState]);

  const handlePlaceChange = (val: string) => {
    setPlaceOfSupply(val);
    if (!invoiceId && businessState) {
      const s = normalizeStateCode(val);
      if (s) setIsInterState(s !== businessState);
    }
  };

  const handleSave = async (status: "draft" | "open") => {
    if (saving) return;
    if (!contactId) {
      toast.show({ title: "Select a customer", variant: "error" });
      return;
    }
    const validLines = lines.filter((l) => l.description.trim() && Number(l.quantity) > 0);
    if (validLines.length === 0) {
      toast.show({ title: "Add at least one valid line item", variant: "error" });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        contact_id: contactId,
        ...(creditNoteId ? {} : { invoice_id: invoiceId, status }),
        credit_note_date: cnDate,
        reason: reason.trim() || null,
        place_of_supply: placeOfSupply.trim() || null,
        is_inter_state: isInterState,
        discount: Number(discount) || 0,
        discount_type: discountType,
        notes: notes.trim() || null,
        items: validLines.map((l) => ({
          invoice_item_id: l.invoice_item_id,
          item_id: l.item_id,
          description: l.description.trim(),
          hsn_code: l.hsn_code.trim() || null,
          quantity: Number(l.quantity),
          unit_price: Number(l.unit_price) || 0,
          gst_rate: Number(l.gst_rate) || 0,
          return_to_stock: l.return_to_stock,
        })),
      };

      const url = creditNoteId
        ? `/api/accounting/credit-notes/${creditNoteId}`
        : "/api/accounting/credit-notes";
      const method = creditNoteId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to save credit note", variant: "error" });
        return;
      }
      toast.show({
        title: creditNoteId ? "Credit note updated" : "Credit note created",
        variant: "success",
      });
      router.push(`/accounting/credit-notes/${data.credit_note.id}`);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <main className="flex-1 p-8 flex items-center justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-[#6B5B7B]" />
      </main>
    );
  }

  return (
    <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-5 max-w-5xl mx-auto w-full">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/accounting/credit-notes"
            className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-[var(--text-main)]">
              {creditNoteId ? "Edit Credit Note" : "New Credit Note"}
            </h1>
            {linkedInvoiceNumber && (
              <p className="text-xs text-[#6B5B7B] font-mono">
                Linked to Invoice {linkedInvoiceNumber}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Customer *
            </label>
            <AccountingSelect
              value={contactId}
              disabled={Boolean(invoiceId)}
              onChange={(val) => {
                setContactId(val);
                const c = contacts.find((x) => x.id === val);
                if (c?.state) handlePlaceChange(c.state);
              }}
              options={[
                { value: "", label: "Select customer..." },
                ...contacts.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Credit Note Date *
            </label>
            <input
              type="date"
              value={cnDate}
              onChange={(e) => setCnDate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Place of Supply
            </label>
            <AccountingSelect
              value={placeOfSupply}
              disabled={Boolean(invoiceId)}
              onChange={handlePlaceChange}
              options={[
                { value: "", label: "Select state..." },
                ...INDIAN_STATES.map((s) => ({
                  value: s.code,
                  label: `${s.code} — ${s.name}`,
                })),
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Reason
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Damaged goods returned, rate difference..."
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
              <input
                type="checkbox"
                disabled={Boolean(invoiceId)}
                checked={isInterState}
                onChange={(e) => setIsInterState(e.target.checked)}
              />
              <span>Inter-state supply (IGST)</span>
            </label>
          </div>
        </div>

        {/* Line Items */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[var(--text-main)]">Items</div>
          <div className="overflow-x-auto border border-[var(--border-subtle)] rounded-[2px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                  <th className="py-2 px-3">Item / Description</th>
                  <th className="py-2 px-3 w-24 text-right">Qty</th>
                  <th className="py-2 px-3 w-28 text-right">Rate</th>
                  <th className="py-2 px-3 w-20 text-right">GST %</th>
                  <th className="py-2 px-3 w-28 text-center">Return Stock</th>
                  <th className="py-2 px-3 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {lines.map((line, idx) => {
                  const selectedItem = line.item_id ? itemMap.get(line.item_id) : null;
                  const canReturnStock = Boolean(selectedItem?.track_stock);
                  return (
                    <tr key={line.key}>
                      <td className="py-2 px-3 space-y-1.5">
                        {!line.invoice_item_id && (
                          <AccountingSelect
                            value={line.item_id || ""}
                            onChange={(itemId) => {
                              const it = items.find((x) => x.id === itemId);
                              setLines((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        item_id: itemId || null,
                                        description: it ? it.name : r.description,
                                        hsn_code: it?.hsn_code || "",
                                        unit_price: it ? String(it.sale_price) : r.unit_price,
                                        gst_rate: it ? String(it.gst_rate) : r.gst_rate,
                                        return_to_stock: Boolean(it?.track_stock),
                                      }
                                    : r
                                )
                              );
                            }}
                            options={[
                              { value: "", label: "Custom / Select item..." },
                              ...items.map((it) => ({
                                value: it.id,
                                label: it.name,
                              })),
                            ]}
                          />
                        )}
                        <input
                          type="text"
                          value={line.description}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, description: e.target.value } : r
                              )
                            )
                          }
                          placeholder="Description"
                          className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
                        />
                      </td>
                      <td className="py-2 px-3 align-top">
                        <input
                          type="number"
                          step="0.001"
                          min="0.001"
                          max={line.max_qty ?? undefined}
                          value={line.quantity}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, quantity: e.target.value } : r
                              )
                            )
                          }
                          className="w-full px-2 py-1.5 text-xs font-mono text-right rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                        />
                        {line.max_qty != null && (
                          <div className="text-[10px] font-mono text-[var(--text-muted)] text-right mt-0.5">
                            Max: {line.max_qty}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 align-top">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={line.unit_price}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, unit_price: e.target.value } : r
                              )
                            )
                          }
                          className="w-full px-2 py-1.5 text-xs font-mono text-right rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                        />
                      </td>
                      <td className="py-2 px-3 align-top">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max="100"
                          value={line.gst_rate}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, gst_rate: e.target.value } : r
                              )
                            )
                          }
                          className="w-full px-2 py-1.5 text-xs font-mono text-right rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                        />
                      </td>
                      <td className="py-2 px-3 align-top text-center pt-3">
                        <input
                          type="checkbox"
                          disabled={!canReturnStock}
                          checked={canReturnStock && line.return_to_stock}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, return_to_stock: e.target.checked }
                                  : r
                              )
                            )
                          }
                          title={
                            canReturnStock
                              ? "Return returned units back to inventory"
                              : "Only available for stock-tracked items"
                          }
                        />
                      </td>
                      <td className="py-2 px-3 align-top pt-2.5">
                        {lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setLines((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 text-[var(--text-muted)] hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!invoiceId && (
            <button
              type="button"
              onClick={() =>
                setLines((prev) => [
                  ...prev,
                  {
                    key: `l-${Date.now()}`,
                    invoice_item_id: null,
                    item_id: null,
                    description: "",
                    hsn_code: "",
                    quantity: "1",
                    unit_price: "0",
                    gst_rate: "18",
                    return_to_stock: false,
                  },
                ])
              }
              className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add line</span>
            </button>
          )}
        </div>

        {/* Totals & Notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-3 border-t border-[var(--border-subtle)]">
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                Discount
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-32 px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
                <div className="w-28">
                  <AccountingSelect
                    value={discountType}
                    onChange={(val) => setDiscountType(val as "flat" | "percent")}
                    options={[
                      { value: "flat", label: "₹ Flat" },
                      { value: "percent", label: "% Percent" },
                    ]}
                  />
                </div>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Subtotal</span>
              <span className="font-mono">
                {formatINR(Number(computed?.subtotal ?? 0))}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Taxable Total</span>
              <span className="font-mono">
                {formatINR(Number(computed?.taxable_total ?? 0))}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">
                {isInterState ? "IGST" : "CGST + SGST"}
              </span>
              <span className="font-mono">
                {formatINR(Number(computed?.tax_total ?? 0))}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[var(--border-subtle)] text-sm font-bold">
              <span>Credit Note Total</span>
              <span className="font-mono">
                {formatINR(Number(computed?.total ?? 0))}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
          {!creditNoteId && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave("draft")}
              className="px-4 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] cursor-pointer disabled:opacity-50"
            >
              Save as Draft
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave("open")}
            className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] cursor-pointer disabled:opacity-50"
          >
            {saving ? "Saving..." : creditNoteId ? "Save Changes" : "Issue Credit Note"}
          </button>
        </div>
      </div>
    </main>
  );
}
