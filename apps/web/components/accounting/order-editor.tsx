"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { formatINR } from "@/components/accounting/format";
import { INDIAN_STATES, normalizeStateCode } from "@/lib/accounting/indian-states";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import type { OrderKind } from "@/components/accounting/orders-manager";

interface ContactOption {
  id: string;
  name: string;
  type: string;
  is_active?: boolean;
}

interface ItemOption {
  id: string;
  name: string;
  sale_price: number;
  purchase_price?: number | null;
  gst_rate: number;
  hsn_code: string | null;
  track_stock: boolean;
  stock_qty: number;
  is_active?: boolean;
}

interface AccountOption {
  id: string;
  code: string;
  name: string;
  type: string;
  is_active: boolean;
}

interface EditorLine {
  id?: string | null;
  item_id: string;
  expense_account_id: string;
  description: string;
  hsn_code: string;
  quantity: string;
  unit_price: string;
  gst_rate: string;
  itc_eligible: boolean;
}

const EMPTY_LINE: EditorLine = {
  id: null,
  item_id: "",
  expense_account_id: "",
  description: "",
  hsn_code: "",
  quantity: "1",
  unit_price: "0",
  gst_rate: "18",
  itc_eligible: true,
};

const STATE_OPTIONS = [
  { value: "", label: "Select state..." },
  ...INDIAN_STATES.map((s) => ({ value: s.code, label: `${s.code} — ${s.name}` })),
];

export function OrderEditor({
  kind,
  orderId,
}: {
  kind: OrderKind;
  orderId?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const isSales = kind === "sales";
  const apiBase = isSales
    ? "/api/accounting/sales-orders"
    : "/api/accounting/purchase-orders";
  const routeBase = isSales
    ? "/accounting/sales-orders"
    : "/accounting/purchase-orders";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [items, setItems] = useState<ItemOption[]>([]);
  const [expenseAccounts, setExpenseAccounts] = useState<AccountOption[]>([]);
  const [businessState, setBusinessState] = useState<string>("");

  const [contactId, setContactId] = useState("");
  const [orderDate, setOrderDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expectedDate, setExpectedDate] = useState("");
  const [reference, setReference] = useState("");
  const [placeOfSupply, setPlaceOfSupply] = useState("");
  const [isInterState, setIsInterState] = useState(false);
  const [discount, setDiscount] = useState("0");
  const [discountType, setDiscountType] = useState<"flat" | "percent">("flat");
  const [terms, setTerms] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<EditorLine[]>([{ ...EMPTY_LINE }]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const contactType = isSales ? "customer,both" : "vendor,both";
        const [cRes, iRes, sRes, aRes, ordRes] = await Promise.all([
          fetch(`/api/accounting/contacts?type=${contactType}&active=true&limit=200`),
          fetch(`/api/accounting/items?active=true&limit=200`),
          fetch(`/api/accounting/settings`),
          isSales
            ? Promise.resolve(null)
            : fetch(`/api/accounting/accounts?type=expense&active=true`),
          orderId ? fetch(`${apiBase}/${orderId}`) : Promise.resolve(null),
        ]);
        if (!active) return;

        const cJson = await cRes.json();
        const iJson = await iRes.json();
        const sJson = await sRes.json();
        if (cJson.success) setContacts(cJson.contacts || []);
        if (iJson.success) setItems(iJson.items || []);
        const biz = sJson.settings?.business_state || "";
        setBusinessState(biz);

        if (aRes) {
          const aJson = await aRes.json();
          if (aJson.success) setExpenseAccounts(aJson.accounts || []);
        }

        if (ordRes) {
          const oJson = await ordRes.json();
          if (!ordRes.ok || !oJson.success) {
            toast.show({ title: oJson.error || "Order not found", variant: "error" });
            router.push(routeBase);
            return;
          }
          const o = oJson.order;
          setContactId(o.contact_id || "");
          setOrderDate(o.order_date ? String(o.order_date).slice(0, 10) : "");
          setExpectedDate(o.expected_date ? String(o.expected_date).slice(0, 10) : "");
          setReference(o.reference || "");
          setPlaceOfSupply(o.place_of_supply || "");
          setIsInterState(Boolean(o.is_inter_state));
          setDiscount(String(o.discount ?? "0"));
          setDiscountType(o.discount_type === "percent" ? "percent" : "flat");
          setTerms(o.terms || "");
          setNotes(o.notes || "");
          setLines(
            (oJson.lines || []).map((l: Record<string, unknown>) => ({
              id: String(l.id || ""),
              item_id: l.item_id ? String(l.item_id) : "",
              expense_account_id: l.expense_account_id
                ? String(l.expense_account_id)
                : "",
              description: String(l.description || ""),
              hsn_code: l.hsn_code ? String(l.hsn_code) : "",
              quantity: String(l.quantity ?? "1"),
              unit_price: String(l.unit_price ?? "0"),
              gst_rate: String(l.gst_rate ?? "18"),
              itc_eligible: l.itc_eligible === undefined ? true : Boolean(l.itc_eligible),
            }))
          );
        } else if (sJson.settings?.order_default_terms) {
          setTerms(sJson.settings.order_default_terms);
          if (biz) setPlaceOfSupply(biz);
        } else if (biz) {
          setPlaceOfSupply(biz);
        }
      } catch {
        toast.show({ title: "Failed to load form data", variant: "error" });
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [apiBase, isSales, orderId, routeBase, router, toast]);

  const handlePlaceChange = (pos: string) => {
    setPlaceOfSupply(pos);
    const b = normalizeStateCode(businessState);
    const s = normalizeStateCode(pos);
    if (b && s) setIsInterState(b !== s);
  };

  const handleItemPick = (idx: number, itemId: string) => {
    const item = items.find((it) => it.id === itemId);
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        if (!item) return { ...l, item_id: "" };
        return {
          ...l,
          item_id: item.id,
          description: item.name,
          hsn_code: item.hsn_code || "",
          unit_price: String(
            isSales ? item.sale_price : item.purchase_price ?? item.sale_price
          ),
          gst_rate: String(item.gst_rate ?? 18),
        };
      })
    );
  };

  const preview = useMemo(() => {
    try {
      return computeInvoicePaise({
        items: lines.map((l) => ({
          description: l.description || "Line",
          quantity: Number(l.quantity) > 0 ? Number(l.quantity) : 0,
          unit_price: Number(l.unit_price) >= 0 ? Number(l.unit_price) : 0,
          gst_rate: Number(l.gst_rate) >= 0 ? Number(l.gst_rate) : 0,
        })),
        discount: Number(discount) >= 0 ? Number(discount) : 0,
        discount_type: discountType,
        is_inter_state: isInterState,
      });
    } catch {
      return null;
    }
  }, [discount, discountType, isInterState, lines]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactId) {
      toast.show({
        title: `Select a ${isSales ? "customer" : "vendor"}`,
        variant: "error",
      });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        contact_id: contactId,
        order_date: orderDate,
        expected_date: expectedDate || null,
        reference: reference.trim() || null,
        place_of_supply: placeOfSupply || null,
        is_inter_state: isInterState,
        discount: Number(discount || "0"),
        discount_type: discountType,
        terms: terms.trim() || null,
        notes: notes.trim() || null,
        lines: lines.map((l) => ({
          ...(l.id ? { id: l.id } : {}),
          item_id: l.item_id || null,
          expense_account_id: !isSales ? l.expense_account_id || null : null,
          description: l.description.trim(),
          hsn_code: l.hsn_code.trim() || null,
          quantity: Number(l.quantity),
          unit_price: Number(l.unit_price),
          gst_rate: Number(l.gst_rate),
          itc_eligible: l.itc_eligible,
        })),
      };
      const url = orderId ? `${apiBase}/${orderId}` : apiBase;
      const method = orderId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to save order", variant: "error" });
        setSaving(false);
        return;
      }
      toast.show({ title: "Order saved", variant: "success" });
      router.push(`${routeBase}/${data.order.id}`);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="h-48 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
      </main>
    );
  }

  return (
    <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex items-center gap-3">
        <Link
          href={orderId ? `${routeBase}/${orderId}` : routeBase}
          className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)]"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <h1 className="text-xl font-bold text-[var(--text-main)]">
          {orderId ? "Edit" : "New"} {isSales ? "Sales Order" : "Purchase Order"}
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              {isSales ? "Customer" : "Vendor"} *
            </label>
            <AccountingSelect
              ariaLabel={isSales ? "Customer" : "Vendor"}
              value={contactId}
              onChange={setContactId}
              options={[
                { value: "", label: `Select ${isSales ? "customer" : "vendor"}...` },
                ...contacts.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Order Date *
            </label>
            <input
              type="date"
              required
              value={orderDate}
              onChange={(e) => setOrderDate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Expected Delivery Date
            </label>
            <input
              type="date"
              value={expectedDate}
              onChange={(e) => setExpectedDate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Reference / PO #
            </label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Optional reference"
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Place of Supply
            </label>
            <AccountingSelect
              ariaLabel="Place of supply"
              value={placeOfSupply}
              onChange={handlePlaceChange}
              options={STATE_OPTIONS}
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={isInterState}
                onChange={(e) => setIsInterState(e.target.checked)}
              />
              <span>Inter-state (IGST)</span>
            </label>
          </div>
        </div>

        {/* Lines */}
        <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Line Items
            </h2>
            <button
              type="button"
              onClick={() => setLines((prev) => [...prev, { ...EMPTY_LINE }])}
              className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add line</span>
            </button>
          </div>

          <div className="space-y-3">
            {lines.map((line, idx) => {
              const pickedItem = items.find((it) => it.id === line.item_id);
              const qtyNum = Number(line.quantity || 0);
              const showLowStockHint =
                isSales &&
                pickedItem &&
                pickedItem.track_stock &&
                qtyNum > pickedItem.stock_qty;

              return (
                <div
                  key={idx}
                  className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 space-y-2"
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                    <div className="md:col-span-3 space-y-1">
                      <label className="block text-[11px] text-[var(--text-muted)]">
                        Item (optional)
                      </label>
                      <AccountingSelect
                        ariaLabel="Item"
                        value={line.item_id}
                        onChange={(val) => handleItemPick(idx, val)}
                        options={[
                          { value: "", label: "Custom / free text" },
                          ...items.map((it) => ({ value: it.id, label: it.name })),
                        ]}
                      />
                    </div>
                    <div className="md:col-span-3 space-y-1">
                      <label className="block text-[11px] text-[var(--text-muted)]">
                        Description *
                      </label>
                      <input
                        type="text"
                        required
                        value={line.description}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, description: e.target.value } : x
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                    </div>
                    <div className="md:col-span-1 space-y-1">
                      <label className="block text-[11px] text-[var(--text-muted)]">
                        HSN
                      </label>
                      <input
                        type="text"
                        value={line.hsn_code}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, hsn_code: e.target.value } : x
                            )
                          )
                        }
                        className="w-full px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                    </div>
                    <div className="md:col-span-1 space-y-1">
                      <label className="block text-[11px] text-[var(--text-muted)]">
                        Qty *
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        min="0.001"
                        required
                        value={line.quantity}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, quantity: e.target.value } : x
                            )
                          )
                        }
                        className="w-full px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                    </div>
                    <div className="md:col-span-2 space-y-1">
                      <label className="block text-[11px] text-[var(--text-muted)]">
                        Rate *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={line.unit_price}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, unit_price: e.target.value } : x
                            )
                          )
                        }
                        className="w-full px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                    </div>
                    <div className="md:col-span-1 space-y-1">
                      <label className="block text-[11px] text-[var(--text-muted)]">
                        GST %
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        required
                        value={line.gst_rate}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, gst_rate: e.target.value } : x
                            )
                          )
                        }
                        className="w-full px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                    </div>
                    <div className="md:col-span-1 flex justify-end">
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1.5 text-rose-600 hover:bg-rose-500/10 rounded-[2px]"
                          aria-label="Remove line"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {!isSales && (!pickedItem || !pickedItem.track_stock) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <AccountingSelect
                        ariaLabel="Expense account"
                        value={line.expense_account_id}
                        onChange={(val) =>
                          setLines((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, expense_account_id: val } : x
                            )
                          )
                        }
                        options={[
                          { value: "", label: "Default (Purchases)" },
                          ...expenseAccounts.map((a) => ({
                            value: a.id,
                            label: `${a.code} — ${a.name}`,
                          })),
                        ]}
                      />
                      <label className="inline-flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={line.itc_eligible}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, itc_eligible: e.target.checked } : x
                              )
                            )
                          }
                        />
                        <span>ITC eligible</span>
                      </label>
                    </div>
                  )}

                  {showLowStockHint && (
                    <div className="text-[11px] text-amber-700 dark:text-amber-300">
                      Only {pickedItem.stock_qty} in stock (orders do not deduct stock until invoiced).
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Discount, Notes, Totals */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="block text-xs font-medium">Discount</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium">Type</label>
                <AccountingSelect
                  ariaLabel="Discount type"
                  value={discountType}
                  onChange={(v) => setDiscountType(v as "flat" | "percent")}
                  options={[
                    { value: "flat", label: "Flat (₹)" },
                    { value: "percent", label: "Percent (%)" },
                  ]}
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium">Terms</label>
              <textarea
                rows={2}
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium">Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            </div>
          </div>

          <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Subtotal</span>
              <span className="font-mono">{formatINR(Number(preview?.subtotal ?? 0))}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Discount</span>
              <span className="font-mono">-{formatINR(Number(preview?.discount ?? 0))}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Taxable</span>
              <span className="font-mono">{formatINR(Number(preview?.taxable_total ?? 0))}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Tax (GST)</span>
              <span className="font-mono">{formatINR(Number(preview?.tax_total ?? 0))}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[var(--border-subtle)] text-sm font-bold">
              <span>Order Total</span>
              <span className="font-mono">{formatINR(Number(preview?.total ?? 0))}</span>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Link
            href={orderId ? `${routeBase}/${orderId}` : routeBase}
            className="px-4 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] min-h-[38px] inline-flex items-center"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 min-h-[38px] disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Order</span>
          </button>
        </div>
      </form>
    </main>
  );
}
