"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Save, Send, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { formatINR } from "@/components/accounting/format";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import { INDIAN_STATES, normalizeStateCode } from "@/lib/accounting/indian-states";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { addCalendarDays, getLocalTodayIso } from "@/lib/accounting/estimates";

interface ContactOption {
  id: string;
  name: string;
  type: "customer" | "vendor" | "both";
  gstin: string | null;
  billing_state: string | null;
  is_active: boolean;
}

interface ItemOption {
  id: string;
  name: string;
  sku: string | null;
  hsn_code: string | null;
  sale_price: number;
  gst_rate: number;
  track_stock: boolean;
  stock_qty: number;
  is_active: boolean;
}

interface EditorLine {
  key: string;
  item_id: string;
  description: string;
  hsn_code: string;
  quantity: string;
  unit_price: string;
  gst_rate: string;
}

const STATE_OPTIONS = [
  { value: "", label: "Select state..." },
  ...INDIAN_STATES.map((s) => ({ value: s.name, label: `${s.code} — ${s.name}` })),
];

const GST_OPTIONS = [
  { value: "0", label: "0%" },
  { value: "5", label: "5%" },
  { value: "12", label: "12%" },
  { value: "18", label: "18%" },
  { value: "28", label: "28%" },
];

export function EstimateEditor({ estimateId }: { estimateId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const isEdit = Boolean(estimateId);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [items, setItems] = useState<ItemOption[]>([]);
  const [businessState, setBusinessState] = useState<string | null>(null);
  const [validityDays, setValidityDays] = useState(15);

  const [contactId, setContactId] = useState("");
  const [subject, setSubject] = useState("");
  const [reference, setReference] = useState("");
  const [estimateDate, setEstimateDate] = useState(() => getLocalTodayIso());
  const [validUntil, setValidUntil] = useState(() =>
    addCalendarDays(getLocalTodayIso(), 15)
  );
  const [placeOfSupply, setPlaceOfSupply] = useState("");
  const [interStateOverride, setInterStateOverride] = useState(false);
  const [isInterState, setIsInterState] = useState(false);
  const [discount, setDiscount] = useState("0");
  const [discountType, setDiscountType] = useState<"flat" | "percent">("flat");
  const [terms, setTerms] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<EditorLine[]>([
    {
      key: "line-0",
      item_id: "",
      description: "",
      hsn_code: "",
      quantity: "1",
      unit_price: "0",
      gst_rate: "18",
    },
  ]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [cRes, iRes, sRes] = await Promise.all([
          fetch("/api/accounting/contacts?limit=500"),
          fetch("/api/accounting/items?limit=500"),
          fetch("/api/accounting/settings"),
        ]);
        if (cRes.status === 401 || iRes.status === 401 || sRes.status === 401) {
          router.push("/login");
          return;
        }
        const cJson = (await cRes.json()) as { contacts?: ContactOption[] };
        const iJson = (await iRes.json()) as { items?: ItemOption[] };
        const sJson = (await sRes.json()) as {
          settings?: {
            business_state?: string | null;
            estimate_validity_days?: number;
            estimate_default_terms?: string | null;
          };
        };

        if (!active) return;

        const custs = (cJson.contacts || []).filter(
          (c) => (c.type === "customer" || c.type === "both") && c.is_active !== false
        );
        const activeItems = (iJson.items || []).filter((it) => it.is_active !== false);
        setContacts(custs);
        setItems(activeItems);

        const bState = sJson.settings?.business_state ?? null;
        const vDays = sJson.settings?.estimate_validity_days ?? 15;
        setBusinessState(bState);
        setValidityDays(vDays);

        if (estimateId) {
          const estRes = await fetch(`/api/accounting/estimates/${estimateId}`);
          if (estRes.status === 401) {
            router.push("/login");
            return;
          }
          const estJson = (await estRes.json()) as {
            success?: boolean;
            estimate?: {
              contact_id: string;
              status: string;
              estimate_date: string;
              valid_until: string | null;
              subject: string | null;
              reference: string | null;
              place_of_supply: string | null;
              is_inter_state: boolean;
              discount: string;
              discount_type: "flat" | "percent";
              terms: string | null;
              notes: string | null;
            };
            items?: Array<{
              item_id: string | null;
              description: string;
              hsn_code: string | null;
              quantity: number;
              unit_price: string;
              gst_rate: number;
            }>;
            error?: string;
          };
          if (!estRes.ok || !estJson.success || !estJson.estimate) {
            toast.show({
              title: estJson.error || "Estimate not found",
              variant: "error",
            });
            router.push("/accounting/estimates");
            return;
          }
          if (estJson.estimate.status === "invoiced") {
            toast.show({
              title: "This estimate has been converted to an invoice.",
              variant: "error",
            });
            router.push(`/accounting/estimates/${estimateId}`);
            return;
          }
          const e = estJson.estimate;
          setContactId(e.contact_id);
          setSubject(e.subject || "");
          setReference(e.reference || "");
          setEstimateDate(e.estimate_date.slice(0, 10));
          setValidUntil(e.valid_until ? e.valid_until.slice(0, 10) : "");
          setPlaceOfSupply(e.place_of_supply || "");
          setIsInterState(Boolean(e.is_inter_state));
          setInterStateOverride(true);
          setDiscount(String(fromPaiseNumber(toPaise(e.discount))));
          setDiscountType(e.discount_type);
          setTerms(e.terms || "");
          setNotes(e.notes || "");
          if (estJson.items && estJson.items.length > 0) {
            setLines(
              estJson.items.map((l, idx) => ({
                key: `line-${idx}`,
                item_id: l.item_id || "",
                description: l.description,
                hsn_code: l.hsn_code || "",
                quantity: String(l.quantity),
                unit_price: String(fromPaiseNumber(toPaise(l.unit_price))),
                gst_rate: String(l.gst_rate),
              }))
            );
          }
        } else {
          const today = getLocalTodayIso();
          setEstimateDate(today);
          setValidUntil(addCalendarDays(today, vDays));
          if (bState) setPlaceOfSupply(bState);
          if (sJson.settings?.estimate_default_terms) {
            setTerms(sJson.settings.estimate_default_terms);
          }
        }
      } catch {
        toast.show({ title: "Unable to load editor data", variant: "error" });
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [estimateId, router, toast]);

  const computeAutoInterState = (pos: string, biz: string | null): boolean => {
    if (!pos || !biz) return false;
    const posCode = normalizeStateCode(pos);
    const bizCode = normalizeStateCode(biz);
    if (posCode && bizCode) return posCode !== bizCode;
    return false;
  };

  const computed = useMemo(() => {
    const cleanItems = lines.map((l) => ({
      item_id: l.item_id || null,
      description: l.description || "Item",
      hsn_code: l.hsn_code || null,
      quantity: Math.max(0.001, Number(l.quantity) || 0),
      unit_price: Math.max(0, Number(l.unit_price) || 0),
      gst_rate: Math.max(0, Math.min(100, Number(l.gst_rate) || 0)),
    }));
    return computeInvoicePaise({
      items: cleanItems,
      discount: Math.max(0, Number(discount) || 0),
      discount_type: discountType,
      is_inter_state: isInterState,
    });
  }, [lines, discount, discountType, isInterState]);

  const handleSelectItem = (idx: number, itemId: string) => {
    const found = items.find((it) => it.id === itemId);
    setLines((prev) =>
      prev.map((line, i) => {
        if (i !== idx) return line;
        if (!found) return { ...line, item_id: "" };
        return {
          ...line,
          item_id: found.id,
          description: found.name,
          hsn_code: found.hsn_code || "",
          unit_price: String(found.sale_price),
          gst_rate: String(found.gst_rate),
        };
      })
    );
  };

  const handleSave = async (status: "draft" | "sent") => {
    if (!contactId) {
      toast.show({ title: "Select a customer", variant: "error" });
      return;
    }
    if (lines.some((l) => !l.description.trim() || Number(l.quantity) <= 0)) {
      toast.show({
        title: "Every line needs a description and quantity > 0",
        variant: "error",
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        contact_id: contactId,
        ...(isEdit ? {} : { status }),
        estimate_date: estimateDate,
        valid_until: validUntil || null,
        reference: reference.trim() || null,
        subject: subject.trim() || null,
        place_of_supply: placeOfSupply.trim() || null,
        is_inter_state: isInterState,
        discount: Number(discount) || 0,
        discount_type: discountType,
        terms: terms.trim() || null,
        notes: notes.trim() || null,
        items: lines.map((l) => ({
          item_id: l.item_id || null,
          description: l.description.trim(),
          hsn_code: l.hsn_code.trim() || null,
          quantity: Number(l.quantity),
          unit_price: Number(l.unit_price) || 0,
          gst_rate: Number(l.gst_rate) || 0,
        })),
      };

      const res = await fetch(
        isEdit ? `/api/accounting/estimates/${estimateId}` : "/api/accounting/estimates",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = (await res.json()) as {
        success?: boolean;
        estimate?: { id: string };
        error?: string;
      };
      if (!res.ok || !data.success || !data.estimate) {
        toast.show({
          title: data.error || "Failed to save estimate",
          variant: "error",
        });
        setSaving(false);
        return;
      }

      toast.show({
        title: isEdit ? "Estimate updated" : "Estimate saved",
        variant: "success",
      });
      router.push(`/accounting/estimates/${data.estimate.id}`);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="p-8 text-center text-xs text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[2px] bg-[var(--bg-surface)]">
          Loading estimate editor...
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Link
            href={isEdit ? `/accounting/estimates/${estimateId}` : "/accounting/estimates"}
            className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <h1 className="text-lg font-semibold text-[var(--text-main)]">
            {isEdit ? "Edit Estimate" : "New Estimate"}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave("draft")}
            className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 min-h-[40px]"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isEdit ? "Save Changes" : "Save Draft"}</span>
          </button>
          {!isEdit && (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave("sent")}
              className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 min-h-[40px]"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Save & Mark Sent</span>
            </button>
          )}
        </div>
      </div>

      <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Customer *
            </label>
            <AccountingSelect
              ariaLabel="Customer"
              value={contactId}
              options={[
                { value: "", label: "Select customer..." },
                ...contacts.map((c) => ({ value: c.id, label: c.name })),
              ]}
              onChange={(val) => {
                setContactId(val);
                const found = contacts.find((c) => c.id === val);
                if (found?.billing_state && !interStateOverride) {
                  setPlaceOfSupply(found.billing_state);
                  setIsInterState(computeAutoInterState(found.billing_state, businessState));
                }
              }}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Estimate Date *
            </label>
            <input
              type="date"
              value={estimateDate}
              onChange={(e) => {
                const v = e.target.value;
                setEstimateDate(v);
                if (!isEdit && v) {
                  setValidUntil(addCalendarDays(v, validityDays));
                }
              }}
              className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Valid Until
            </label>
            <input
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Subject
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Quote for..."
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Reference / PO
            </label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="RFQ-102"
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Place of Supply
            </label>
            <AccountingSelect
              ariaLabel="Place of supply"
              value={placeOfSupply}
              options={STATE_OPTIONS}
              onChange={(val) => {
                setPlaceOfSupply(val);
                if (!interStateOverride) {
                  setIsInterState(computeAutoInterState(val, businessState));
                }
              }}
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
              <input
                type="checkbox"
                checked={isInterState}
                onChange={(e) => {
                  setInterStateOverride(true);
                  setIsInterState(e.target.checked);
                }}
                className="rounded-[2px]"
              />
              <span>Inter-state (IGST)</span>
            </label>
          </div>
        </div>
      </div>

      {/* Line items */}
      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between bg-[var(--bg-elevated)]">
          <span className="text-xs font-semibold text-[var(--text-main)]">
            Line Items
          </span>
          <button
            type="button"
            onClick={() =>
              setLines((prev) => [
                ...prev,
                {
                  key: `line-${Date.now()}`,
                  item_id: "",
                  description: "",
                  hsn_code: "",
                  quantity: "1",
                  unit_price: "0",
                  gst_rate: "18",
                },
              ])
            }
            className="px-2.5 py-1 text-xs font-medium rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add Line</span>
          </button>
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
          {lines.map((line, idx) => {
            const selectedItem = items.find((it) => it.id === line.item_id);
            const qtyNum = Number(line.quantity) || 0;
            const lowStock =
              selectedItem &&
              selectedItem.track_stock &&
              qtyNum > selectedItem.stock_qty;
            const computedLine = computed.items[idx];

            return (
              <div key={line.key} className="p-3 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
                  <div className="sm:col-span-3">
                    <AccountingSelect
                      ariaLabel="Item"
                      value={line.item_id}
                      options={[
                        { value: "", label: "Free text line" },
                        ...items.map((it) => ({ value: it.id, label: it.name })),
                      ]}
                      onChange={(val) => handleSelectItem(idx, val)}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      value={line.description}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, description: e.target.value } : l
                          )
                        )
                      }
                      placeholder="Description *"
                      className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <input
                      type="text"
                      value={line.hsn_code}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, hsn_code: e.target.value } : l
                          )
                        )
                      }
                      placeholder="HSN"
                      className="w-full px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <input
                      type="number"
                      step="0.001"
                      min="0.001"
                      value={line.quantity}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, quantity: e.target.value } : l
                          )
                        )
                      }
                      className="w-full px-2 py-1.5 text-xs font-mono text-right rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={line.unit_price}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, unit_price: e.target.value } : l
                          )
                        )
                      }
                      className="w-full px-2 py-1.5 text-xs font-mono text-right rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <AccountingSelect
                      ariaLabel="GST rate"
                      value={line.gst_rate}
                      options={GST_OPTIONS}
                      onChange={(val) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, gst_rate: val } : l
                          )
                        )
                      }
                    />
                  </div>
                  <div className="sm:col-span-1 flex items-center justify-end gap-1.5 pt-1">
                    <span className="text-xs font-mono font-medium text-[var(--text-main)]">
                      {formatINR(computedLine ? fromPaiseNumber(computedLine.total_paise) : 0)}
                    </span>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setLines((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-1 text-rose-600 hover:bg-rose-500/10 rounded-[2px] cursor-pointer"
                        aria-label="Remove line"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {lowStock && (
                  <div className="text-[11px] text-amber-600 font-medium">
                    Only {selectedItem.stock_qty} in stock
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Discount, Totals, Terms & Notes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Terms & Conditions
            </label>
            <textarea
              rows={3}
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
            />
          </div>
        </div>

        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
            <span className="text-[var(--text-muted)]">Discount</span>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min="0"
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-24 px-2 py-1 text-xs font-mono text-right rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
              />
              <div className="w-24">
                <AccountingSelect
                  ariaLabel="Discount type"
                  value={discountType}
                  options={[
                    { value: "flat", label: "₹ Flat" },
                    { value: "percent", label: "% Pct" },
                  ]}
                  onChange={(v) => setDiscountType(v as "flat" | "percent")}
                />
              </div>
            </div>
          </div>
          <div className="flex justify-between font-mono">
            <span className="text-[var(--text-muted)]">Subtotal</span>
            <span>{formatINR(fromPaiseNumber(computed.subtotal_paise))}</span>
          </div>
          <div className="flex justify-between font-mono">
            <span className="text-[var(--text-muted)]">Discount</span>
            <span>-{formatINR(fromPaiseNumber(computed.discount_paise))}</span>
          </div>
          <div className="flex justify-between font-mono">
            <span className="text-[var(--text-muted)]">Taxable Value</span>
            <span>{formatINR(fromPaiseNumber(computed.taxable_paise))}</span>
          </div>
          {isInterState ? (
            <div className="flex justify-between font-mono">
              <span className="text-[var(--text-muted)]">IGST</span>
              <span>{formatINR(fromPaiseNumber(computed.igst_paise))}</span>
            </div>
          ) : (
            <>
              <div className="flex justify-between font-mono">
                <span className="text-[var(--text-muted)]">CGST</span>
                <span>{formatINR(fromPaiseNumber(computed.cgst_paise))}</span>
              </div>
              <div className="flex justify-between font-mono">
                <span className="text-[var(--text-muted)]">SGST</span>
                <span>{formatINR(fromPaiseNumber(computed.sgst_paise))}</span>
              </div>
            </>
          )}
          <div className="flex justify-between font-mono text-sm font-semibold pt-2 border-t border-[var(--border-subtle)]">
            <span>Total</span>
            <span>{formatINR(fromPaiseNumber(computed.total_paise))}</span>
          </div>
        </div>
      </div>
    </main>
  );
}
