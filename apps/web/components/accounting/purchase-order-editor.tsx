"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, Eye, Loader2, Plus, Search, Trash2, UserPlus, X } from "lucide-react";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { formatINR, localTodayIso } from "@/components/accounting/format";
import HsnSelect from "@/components/accounting/hsn-select";
import {
  BusinessDetailsWarningBanner,
  type PoBusinessSettings,
} from "@/components/accounting/purchase-orders-shared";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";
import { useToast } from "@/components/ui/toast-provider";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import { fromPaise } from "@/lib/accounting/money";

interface VendorOption {
  id: string;
  name: string;
  type: "customer" | "vendor" | "both";
  gstin: string | null;
  is_active: boolean;
}

interface ItemOption {
  id: string;
  name: string;
  hsn_code: string | null;
  purchase_price: number | null;
  sale_price: number;
  gst_rate: number;
  is_active: boolean;
  is_variant_parent?: boolean;
  parent_item_id?: string | null;
  pack_unit?: string | null;
  pack_size?: number | null;
}

interface PoLineDraft {
  item_id: string;
  description: string;
  hsn_code: string;
  quantity: string;
  unit_price: string;
  gst_rate: string;
  itc_eligible: boolean;
}

const DEFAULT_LINE: PoLineDraft = {
  item_id: "",
  description: "",
  hsn_code: "",
  quantity: "1",
  unit_price: "0",
  gst_rate: "18",
  itc_eligible: true,
};

interface DiscoveredBusiness {
  businessId: string;
  name: string;
  slug: string | null;
  logoUrl: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  gstin: string | null;
  existingContactId: string | null;
}

const PAYMENT_TERM_CHIPS = [
  "Net 30",
  "50% Advance, 50% on Delivery",
  "Cash on Delivery",
  "Net 15",
];

export function PurchaseOrderEditor({ orderId }: { orderId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const { storeType } = useActiveBusinessRole();
  const isApparel = storeType === "apparel";
  const isGrocery = storeType === "grocery";
  const isEdit = Boolean(orderId);

  const [matrixOpen, setMatrixOpen] = useState(false);
  const [matrixParentId, setMatrixParentId] = useState("");
  const [matrixQty, setMatrixQty] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [items, setItems] = useState<ItemOption[]>([]);
  const [settings, setSettings] = useState<PoBusinessSettings | null>(null);

  const [contactId, setContactId] = useState("");
  const [orderDate, setOrderDate] = useState(localTodayIso());
  const [expectedDate, setExpectedDate] = useState("");
  const [reference, setReference] = useState("");
  const [isInterState, setIsInterState] = useState(false);
  const [discount, setDiscount] = useState("0");
  const [discountType, setDiscountType] = useState<"flat" | "percent">("flat");
  const [terms, setTerms] = useState("");
  const [notes, setNotes] = useState("");
  const [advanceDetails, setAdvanceDetails] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [lines, setLines] = useState<PoLineDraft[]>([{ ...DEFAULT_LINE }]);

  // Add Supplier Popup Modal
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [supplierTab, setSupplierTab] = useState<"discover" | "manual">("discover");
  const [discoverQuery, setDiscoverQuery] = useState("");
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [discovered, setDiscovered] = useState<DiscoveredBusiness[]>([]);
  const [addingSupplier, setAddingSupplier] = useState(false);
  const [newVendorName, setNewVendorName] = useState("");
  const [newVendorPhone, setNewVendorPhone] = useState("");
  const [newVendorEmail, setNewVendorEmail] = useState("");
  const [newVendorGstin, setNewVendorGstin] = useState("");
  const [newVendorAddress, setNewVendorAddress] = useState("");

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      try {
        const [vendRes, itemsRes, setRes, poRes] = await Promise.all([
          fetch("/api/accounting/contacts?type=vendor&limit=200", { cache: "no-store" }),
          fetch("/api/accounting/items?limit=200", { cache: "no-store" }),
          fetch("/api/accounting/settings", { cache: "no-store" }),
          orderId
            ? fetch(`/api/accounting/purchase-orders/${orderId}`, { cache: "no-store" })
            : Promise.resolve(null),
        ]);
        if (!active) return;

        if (vendRes.ok) {
          const vd = (await vendRes.json()) as {
            contacts?: VendorOption[];
            customers?: VendorOption[];
            items?: VendorOption[];
          };
          const list = (vd.contacts ?? vd.customers ?? vd.items ?? []).filter(
            (c) => c.is_active && (c.type === "vendor" || c.type === "both")
          );
          setVendors(list);
        }

        if (itemsRes.ok) {
          const idata = (await itemsRes.json()) as { items?: ItemOption[] };
          setItems((idata.items ?? []).filter((i) => i.is_active));
        }

        if (setRes.ok) {
          const sdata = (await setRes.json()) as { settings?: PoBusinessSettings };
          if (sdata.settings) {
            setSettings(sdata.settings);
            if (!orderId && sdata.settings.order_default_terms) {
              setTerms(sdata.settings.order_default_terms);
            }
            if (!orderId && sdata.settings.business_address) {
              setDeliveryAddress(sdata.settings.business_address);
            }
          }
        }

        if (poRes && poRes.ok) {
          const pdata = (await poRes.json()) as {
            order?: {
              contact_id: string;
              order_date: string;
              expected_date: string | null;
              reference: string | null;
              is_inter_state: boolean;
              discount: string | number;
              discount_type: "flat" | "percent";
              terms: string | null;
              notes: string | null;
              advance_details?: string | null;
              delivery_address?: string | null;
            };
            lines?: Array<{
              item_id: string | null;
              description: string;
              hsn_code: string | null;
              quantity: string | number;
              unit_price: string | number;
              gst_rate: string | number;
              itc_eligible?: boolean;
            }>;
          };
          if (pdata.order) {
            setContactId(pdata.order.contact_id);
            setOrderDate(String(pdata.order.order_date).slice(0, 10));
            setExpectedDate(
              pdata.order.expected_date ? String(pdata.order.expected_date).slice(0, 10) : ""
            );
            setReference(pdata.order.reference || "");
            setIsInterState(Boolean(pdata.order.is_inter_state));
            setDiscount(String(pdata.order.discount ?? 0));
            setDiscountType(pdata.order.discount_type === "percent" ? "percent" : "flat");
            setTerms(pdata.order.terms || "");
            setNotes(pdata.order.notes || "");
            setAdvanceDetails(pdata.order.advance_details || "");
            setDeliveryAddress(pdata.order.delivery_address || "");
          }
          if (Array.isArray(pdata.lines) && pdata.lines.length > 0) {
            setLines(
              pdata.lines.map((l) => ({
                item_id: l.item_id || "",
                description: l.description,
                hsn_code: l.hsn_code || "",
                quantity: String(l.quantity),
                unit_price: String(l.unit_price),
                gst_rate: String(l.gst_rate),
                itc_eligible: l.itc_eligible ?? true,
              }))
            );
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadAll();
    return () => {
      active = false;
    };
  }, [orderId]);

  const totals = useMemo(() => {
    try {
      return computeInvoicePaise({
        items: lines.map((l) => ({
          description: l.description || "Item",
          quantity: Math.max(0.001, Number(l.quantity) || 0),
          unit_price: Math.max(0, Number(l.unit_price) || 0),
          gst_rate: Math.max(0, Number(l.gst_rate) || 0),
        })),
        discount: Math.max(0, Number(discount) || 0),
        discount_type: discountType,
        is_inter_state: isInterState,
      });
    } catch {
      return {
        subtotal_paise: 0,
        discount_paise: 0,
        taxable_total_paise: 0,
        cgst_total_paise: 0,
        sgst_total_paise: 0,
        igst_total_paise: 0,
        tax_total_paise: 0,
        total_paise: 0,
      };
    }
  }, [lines, discount, discountType, isInterState]);

  const handlePickItem = (idx: number, itemId: string) => {
    if (!itemId) {
      setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, item_id: "" } : l)));
      return;
    }
    const found = items.find((it) => it.id === itemId);
    if (!found) return;
    const defaultPrice =
      found.purchase_price !== null && found.purchase_price !== undefined
        ? found.purchase_price
        : found.sale_price;
    setLines((prev) =>
      prev.map((l, i) =>
        i === idx
          ? {
              ...l,
              item_id: found.id,
              description: found.name,
              hsn_code: found.hsn_code || "",
              unit_price: String(defaultPrice ?? 0),
              gst_rate: String(found.gst_rate ?? 18),
            }
          : l
      )
    );
  };

  useEffect(() => {
    if (!supplierModalOpen || supplierTab !== "discover") return;
    let active = true;
    const t = window.setTimeout(async () => {
      setDiscoverLoading(true);
      try {
        const res = await fetch(
          `/api/accounting/vendors/discover?q=${encodeURIComponent(discoverQuery.trim())}`,
          { cache: "no-store" }
        );
        if (!active) return;
        const data = (await res.json()) as { businesses?: DiscoveredBusiness[] };
        setDiscovered(data.businesses ?? []);
      } finally {
        if (active) setDiscoverLoading(false);
      }
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [supplierModalOpen, supplierTab, discoverQuery]);

  const createAndSelectVendor = async (input: {
    name: string;
    phone?: string | null;
    email?: string | null;
    gstin?: string | null;
    address?: string | null;
  }) => {
    if (addingSupplier) return;
    setAddingSupplier(true);
    try {
      const res = await fetch("/api/accounting/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "vendor",
          name: input.name.trim(),
          phone: input.phone?.trim() || null,
          email: input.email?.trim() || null,
          gstin: input.gstin?.trim() ? input.gstin.trim().toUpperCase() : null,
          billing_address: input.address?.trim() || null,
        }),
      });
      const data = (await res.json()) as {
        contact?: VendorOption;
        error?: string;
      };
      if (!res.ok || !data.contact) {
        toast.show({ title: data.error || "Could not add supplier", variant: "error" });
        return;
      }
      setVendors((prev) => [data.contact!, ...prev.filter((v) => v.id !== data.contact!.id)]);
      setContactId(data.contact.id);
      setSupplierModalOpen(false);
      setNewVendorName("");
      setNewVendorPhone("");
      setNewVendorEmail("");
      setNewVendorGstin("");
      setNewVendorAddress("");
      toast.show({ title: `${data.contact.name} added as supplier.` });
    } finally {
      setAddingSupplier(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!contactId) {
      toast.show({ title: "Select a supplier first", variant: "error" });
      return;
    }
    if (lines.some((l) => !l.description.trim() || !(Number(l.quantity) > 0))) {
      toast.show({ title: "Every line needs a description and quantity > 0", variant: "error" });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        contact_id: contactId,
        order_date: orderDate,
        expected_date: expectedDate.trim() || null,
        reference: reference.trim() || null,
        is_inter_state: isInterState,
        discount: Math.max(0, Number(discount) || 0),
        discount_type: discountType,
        terms: terms.trim() || null,
        notes: notes.trim() || null,
        advance_details: advanceDetails.trim() || null,
        delivery_address: deliveryAddress.trim() || null,
        lines: lines.map((l) => ({
          item_id: l.item_id || null,
          description: l.description.trim(),
          hsn_code: l.hsn_code.trim() || null,
          quantity: Number(l.quantity),
          unit_price: Math.max(0, Number(l.unit_price) || 0),
          gst_rate: Math.max(0, Math.min(100, Number(l.gst_rate) || 0)),
          itc_eligible: l.itc_eligible,
        })),
      };

      const url = isEdit
        ? `/api/accounting/purchase-orders/${orderId}`
        : "/api/accounting/purchase-orders";
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        success?: boolean;
        order?: { id: string };
        error?: string;
      };
      if (!res.ok || !data.order) {
        toast.show({ title: data.error || "Could not save purchase order", variant: "error" });
        return;
      }
      toast.show({ title: isEdit ? "Purchase order updated." : "Purchase order created." });
      router.push(`/accounting/purchase-orders/${data.order.id}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading purchase order editor...</span>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/accounting/purchase-orders"
            className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-lg font-semibold text-[var(--text-main)]">
              {isEdit ? "Edit Purchase Order" : "New Purchase Order"}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Add the items you want to order from your supplier to generate a printable PO document.
            </p>
          </div>
        </div>
      </div>

      <BusinessDetailsWarningBanner settings={settings} />

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Header Details */}
        <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Supplier (Vendor) *
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setSupplierTab("discover");
                    setSupplierModalOpen(true);
                  }}
                  className="text-[11px] font-medium text-[#6B5B7B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="w-3 h-3" />
                  <span>+ Add supplier</span>
                </button>
              </div>
              <AccountingSelect
                ariaLabel="Supplier"
                value={contactId}
                onChange={setContactId}
                options={[
                  { value: "", label: "Select supplier..." },
                  ...vendors.map((v) => ({
                    value: v.id,
                    label: v.gstin ? `${v.name} (${v.gstin})` : v.name,
                  })),
                ]}
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                PO Date *
              </label>
              <input
                type="date"
                required
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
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
                className="w-full px-3 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Reference / Quote # (optional)
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. Supplier quote #Q-104"
                className="w-full px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            </div>

            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isInterState}
                  onChange={(e) => setIsInterState(e.target.checked)}
                  className="rounded-[2px]"
                />
                <span>Inter-state purchase (IGST instead of CGST + SGST)</span>
              </label>
            </div>
          </div>
        </div>

        {/* Line Items */}
        <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Order Items
            </h2>
            <div className="flex items-center gap-2">
              {isApparel && (
                <button
                  type="button"
                  onClick={() => {
                    const firstParent = items.find((i) => i.is_variant_parent);
                    setMatrixParentId(firstParent?.id || "");
                    setMatrixQty({});
                    setMatrixOpen(true);
                  }}
                  className="px-2.5 py-1 rounded-[2px] border border-[#6B5B7B]/40 bg-[#6B5B7B]/10 text-[#6B5B7B] hover:bg-[#6B5B7B] hover:text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  Size × Color Matrix
                </button>
              )}
              <button
                type="button"
                onClick={() => setLines((prev) => [...prev, { ...DEFAULT_LINE }])}
                className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add item</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {lines.map((line, idx) => (
              <div
                key={idx}
                className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 space-y-2.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-4 space-y-1">
                    <label className="block text-[11px] font-medium text-[var(--text-muted)]">
                      Catalog Item (optional)
                    </label>
                    <AccountingSelect
                      ariaLabel="Catalog Item"
                      value={line.item_id}
                      onChange={(val) => handlePickItem(idx, val)}
                      options={[
                        { value: "", label: "Custom / non-catalog item" },
                        ...items.map((it) => ({ value: it.id, label: it.name })),
                      ]}
                    />
                  </div>

                  <div className="sm:col-span-5 space-y-1">
                    <label className="block text-[11px] font-medium text-[var(--text-muted)]">
                      Item Name / Description *
                    </label>
                    <input
                      type="text"
                      required
                      value={line.description}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l))
                        )
                      }
                      placeholder="e.g. Cotton Polo T-Shirt (Blue, M)"
                      className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    />
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <label className="block text-[11px] font-medium text-[var(--text-muted)]">
                      HSN / SAC
                    </label>
                    <HsnSelect
                      value={line.hsn_code}
                      onChange={(code) =>
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, hsn_code: code } : l))
                        )
                      }
                      onSelectEntry={(entry) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx
                              ? { ...l, hsn_code: entry.code, gst_rate: String(entry.gstRate) }
                              : l
                          )
                        )
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-3 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <label className="block text-[11px] font-medium text-[var(--text-muted)]">
                        Qty *
                      </label>
                      {isGrocery && (() => {
                        const matched = items.find((it) => it.id === line.item_id);
                        if (!matched?.pack_unit || !matched.pack_size || matched.pack_size <= 0) return null;
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              setLines((prev) =>
                                prev.map((l, i) =>
                                  i === idx
                                    ? {
                                        ...l,
                                        quantity: String(
                                          Number(((Number(l.quantity) || 0) + matched.pack_size!).toFixed(3))
                                        ),
                                      }
                                    : l
                                )
                              )
                            }
                            className="text-[10px] font-mono text-[#6B5B7B] hover:underline cursor-pointer"
                          >
                            +1 {matched.pack_unit} ({matched.pack_size})
                          </button>
                        );
                      })()}
                    </div>
                    <input
                      type="number"
                      step="0.001"
                      min="0.001"
                      required
                      value={line.quantity}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l))
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    />
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <label className="block text-[11px] font-medium text-[var(--text-muted)]">
                      Agreed Rate (₹) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={line.unit_price}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, unit_price: e.target.value } : l))
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="block text-[11px] font-medium text-[var(--text-muted)]">
                      GST %
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={line.gst_rate}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, gst_rate: e.target.value } : l))
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    />
                  </div>

                  <div className="sm:col-span-3 flex items-center justify-between gap-2 pb-1">
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={line.itc_eligible}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l, i) =>
                              i === idx ? { ...l, itc_eligible: e.target.checked } : l
                            )
                          )
                        }
                      />
                      <span>ITC eligible</span>
                    </label>
                  </div>

                  <div className="sm:col-span-1 flex justify-end pb-1">
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 rounded-[2px] text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                        title="Remove line"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {(() => {
                  let lineExcl = 0;
                  let lineTax = 0;
                  let lineIncl = 0;
                  try {
                    const lc = computeInvoicePaise({
                      items: [
                        {
                          description: line.description || "Item",
                          quantity: Math.max(0.001, Number(line.quantity) || 0),
                          unit_price: Math.max(0, Number(line.unit_price) || 0),
                          gst_rate: Math.max(0, Number(line.gst_rate) || 0),
                        },
                      ],
                      discount: 0,
                      discount_type: "flat",
                      is_inter_state: isInterState,
                    });
                    lineExcl = lc.subtotal_paise;
                    lineTax = lc.tax_total_paise;
                    lineIncl = lc.total_paise;
                  } catch {
                    // ignore invalid intermediate typing
                  }
                  return (
                    <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 pt-1.5 border-t border-[var(--border-subtle)]/70 text-[11px] text-[var(--text-muted)] font-mono">
                      <span>Excl. GST: ₹{fromPaise(lineExcl)}</span>
                      <span>
                        GST ({Number(line.gst_rate) || 0}%): ₹{fromPaise(lineTax)}
                      </span>
                      <span className="font-semibold text-[var(--text-main)]">
                        Incl. GST: ₹{fromPaise(lineIncl)}
                      </span>
                    </div>
                  );
                })()}
              </div>
            ))}
          </div>
        </div>

        {/* Terms, Notes & Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Payment &amp; Delivery Terms
              </label>
              <div className="flex flex-wrap gap-1.5 mb-1.5">
                {PAYMENT_TERM_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setTerms(chip)}
                    className="px-2 py-0.5 text-[11px] rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)] cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                placeholder="e.g. 50% advance, 50% on delivery. Deliver to store address."
                className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Advance / Payment Arrangement
                </label>
                <textarea
                  rows={2}
                  value={advanceDetails}
                  onChange={(e) => setAdvanceDetails(e.target.value)}
                  placeholder="e.g. ₹10,000 advance paid via UPI, balance on delivery"
                  className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Delivery Location
                  </label>
                  {settings?.business_address && (
                    <button
                      type="button"
                      onClick={() => setDeliveryAddress(settings.business_address || "")}
                      className="text-[11px] text-[#6B5B7B] hover:underline cursor-pointer"
                    >
                      Use business address
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Shop, warehouse, or site delivery address..."
                  className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Notes for Supplier (optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Packaging instructions, delivery timing, etc."
                className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            </div>
          </div>

          <div className="lg:col-span-5 p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
            <div className="flex items-center gap-2">
              <div className="flex-1 space-y-1">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Discount
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>
              <div className="w-28 space-y-1">
                <label className="block text-xs font-medium text-[var(--text-main)]">Type</label>
                <AccountingSelect
                  ariaLabel="Discount type"
                  value={discountType}
                  onChange={(v) => setDiscountType(v === "percent" ? "percent" : "flat")}
                  options={[
                    { value: "flat", label: "₹ Flat" },
                    { value: "percent", label: "% Percent" },
                  ]}
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5 text-xs">
              <div className="flex justify-between text-[var(--text-muted)]">
                <span>Subtotal</span>
                <span className="font-mono">₹{fromPaise(totals.subtotal_paise)}</span>
              </div>
              {totals.discount_paise > 0 && (
                <div className="flex justify-between text-[var(--text-muted)]">
                  <span>Discount</span>
                  <span className="font-mono">-₹{fromPaise(totals.discount_paise)}</span>
                </div>
              )}
              <div className="flex justify-between text-[var(--text-muted)]">
                <span>Tax (GST)</span>
                <span className="font-mono">₹{fromPaise(totals.tax_total_paise)}</span>
              </div>
              <div className="flex justify-between font-semibold text-sm text-[var(--text-main)] pt-2 border-t border-[var(--border-subtle)]">
                <span>Estimated PO Total</span>
                <span className="font-mono">{formatINR(Number(fromPaise(totals.total_paise)))}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full px-4 py-2.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] disabled:opacity-50 text-[#28282E] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{saving ? "Preparing preview..." : "Preview Purchase Order"}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Add Supplier Popup Modal (Find on Gluuu or Add Manually) */}
      {supplierModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-main)]">Add Supplier</h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Find a business already on Gluuu or enter a new supplier manually.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSupplierModalOpen(false)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs">
              <button
                type="button"
                onClick={() => setSupplierTab("discover")}
                className={`px-3 py-1.5 rounded-[2px] font-medium cursor-pointer ${
                  supplierTab === "discover"
                    ? "bg-[#6B5B7B] text-white"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                }`}
              >
                Find on Gluuu
              </button>
              <button
                type="button"
                onClick={() => setSupplierTab("manual")}
                className={`px-3 py-1.5 rounded-[2px] font-medium cursor-pointer ${
                  supplierTab === "manual"
                    ? "bg-[#6B5B7B] text-white"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                }`}
              >
                Add Manually
              </button>
            </div>

            {supplierTab === "discover" ? (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={discoverQuery}
                    onChange={(e) => setDiscoverQuery(e.target.value)}
                    placeholder="Search businesses by name, @store-handle, phone, or city..."
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>

                <div className="max-h-72 overflow-y-auto space-y-2">
                  {discoverLoading ? (
                    <div className="py-6 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Searching Gluuu businesses...</span>
                    </div>
                  ) : discovered.length === 0 ? (
                    <div className="p-6 text-center space-y-2 border border-dashed border-[var(--border-subtle)] rounded-[2px]">
                      <p className="text-xs text-[var(--text-muted)]">
                        No matching businesses found on Gluuu.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setNewVendorName(discoverQuery.trim());
                          setSupplierTab("manual");
                        }}
                        className="text-xs font-medium text-[#6B5B7B] hover:underline cursor-pointer"
                      >
                        Add &ldquo;{discoverQuery.trim() || "supplier"}&rdquo; manually instead →
                      </button>
                    </div>
                  ) : (
                    discovered.map((biz) => (
                      <div
                        key={biz.businessId}
                        className="p-3 rounded-[2px] border border-[var(--border-subtle)] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {biz.logoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={biz.logoUrl}
                              alt={biz.name}
                              className="w-9 h-9 rounded-[2px] object-contain border border-[var(--border-subtle)] bg-white shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-[2px] bg-[#F4F0F7] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                              <Building2 className="w-4 h-4 text-[#6B5B7B]" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--text-main)] truncate">
                              {biz.name}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)] truncate">
                              {[biz.slug ? `@${biz.slug}` : null, biz.phone, biz.gstin]
                                .filter(Boolean)
                                .join(" • ") || "Gluuu Member"}
                            </p>
                          </div>
                        </div>

                        {biz.existingContactId ? (
                          <button
                            type="button"
                            onClick={() => {
                              setContactId(biz.existingContactId!);
                              setSupplierModalOpen(false);
                              toast.show({ title: `Selected ${biz.name}.` });
                            }}
                            className="px-2.5 py-1.5 rounded-[2px] border border-[#6B5B7B] text-[#6B5B7B] text-[11px] font-medium shrink-0 cursor-pointer"
                          >
                            Select
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={addingSupplier}
                            onClick={() =>
                              void createAndSelectVendor({
                                name: biz.name,
                                phone: biz.phone,
                                email: biz.email,
                                gstin: biz.gstin,
                                address: biz.address,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-[11px] font-semibold shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            Add as Supplier
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Supplier Name *
                  </label>
                  <input
                    type="text"
                    value={newVendorName}
                    onChange={(e) => setNewVendorName(e.target.value)}
                    placeholder="e.g. Rajesh Textiles Pvt Ltd"
                    className="w-full px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-[var(--text-main)]">
                      Phone
                    </label>
                    <input
                      type="text"
                      value={newVendorPhone}
                      onChange={(e) => setNewVendorPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-[var(--text-main)]">
                      GSTIN (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={15}
                      value={newVendorGstin}
                      onChange={(e) => setNewVendorGstin(e.target.value.toUpperCase())}
                      placeholder="29ABCDE1234F1Z5"
                      className="w-full px-3 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Email (optional)
                  </label>
                  <input
                    type="email"
                    value={newVendorEmail}
                    onChange={(e) => setNewVendorEmail(e.target.value)}
                    placeholder="orders@supplier.in"
                    className="w-full px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Address (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={newVendorAddress}
                    onChange={(e) => setNewVendorAddress(e.target.value)}
                    placeholder="Supplier billing/warehouse address"
                    className="w-full px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSupplierModalOpen(false)}
                    className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={addingSupplier || !newVendorName.trim()}
                    onClick={() =>
                      void createAndSelectVendor({
                        name: newVendorName,
                        phone: newVendorPhone,
                        email: newVendorEmail,
                        gstin: newVendorGstin,
                        address: newVendorAddress,
                      })
                    }
                    className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {addingSupplier ? "Adding..." : "Save & Select Supplier"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {matrixOpen && (() => {
        const parentItems = items.filter((i) => i.is_variant_parent);
        const children = items.filter((i) => i.parent_item_id === matrixParentId);
        const rowSet = new Set<string>();
        const colSet = new Set<string>();
        const cellMap = new Map<string, ItemOption>();
        for (const ch of children) {
          const suffix = ch.name.includes(" — ") ? ch.name.split(" — ").slice(1).join(" — ") : ch.name;
          const parts = suffix.split(" / ").map((p) => p.trim()).filter(Boolean);
          const rowKey = parts[0] || "Standard";
          const colKey = parts.slice(1).join(" / ") || "Default";
          rowSet.add(rowKey);
          colSet.add(colKey);
          cellMap.set(`${rowKey}|||${colKey}`, ch);
        }
        const rows = Array.from(rowSet);
        const cols = Array.from(colSet);

        const applyMatrix = () => {
          const added: PoLineDraft[] = [];
          for (const ch of children) {
            const q = Number(matrixQty[ch.id] || "0");
            if (!Number.isFinite(q) || q <= 0) continue;
            added.push({
              item_id: ch.id,
              description: ch.name,
              hsn_code: ch.hsn_code || "",
              quantity: String(q),
              unit_price: String(ch.purchase_price ?? ch.sale_price ?? 0),
              gst_rate: String(ch.gst_rate ?? 18),
              itc_eligible: true,
            });
          }
          if (added.length === 0) {
            toast.show({ title: "Enter quantity for at least one size/color cell.", variant: "error" });
            return;
          }
          setLines((prev) => {
            const nonEmpty = prev.filter((l) => l.item_id || l.description.trim());
            return [...nonEmpty, ...added];
          });
          setMatrixOpen(false);
          toast.show({ title: `Added ${added.length} variant line${added.length === 1 ? "" : "s"} to PO.` });
        };

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-main)]">
                    Apparel Size × Color PO Entry
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Select a parent style and enter quantities across sizes & colors.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMatrixOpen(false)}
                  className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-main)] mb-1">
                    Parent Style / Product
                  </label>
                  <AccountingSelect
                    ariaLabel="Parent Style"
                    value={matrixParentId}
                    onChange={(val) => {
                      setMatrixParentId(val);
                      setMatrixQty({});
                    }}
                    options={
                      parentItems.length > 0
                        ? parentItems.map((p) => ({ value: p.id, label: p.name }))
                        : [{ value: "", label: "No variant products found" }]
                    }
                  />
                </div>

                {children.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)]">
                          <th className="py-2 pr-3 text-left font-mono uppercase text-[10px] text-[var(--text-muted)]">
                            Color / Option
                          </th>
                          {cols.map((col) => (
                            <th
                              key={col}
                              className="py-2 px-2 text-center font-mono uppercase text-[10px] text-[var(--text-muted)]"
                            >
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row) => (
                          <tr key={row} className="border-b border-[var(--border-subtle)]/60">
                            <td className="py-2 pr-3 font-medium text-[var(--text-main)] whitespace-nowrap">
                              {row}
                            </td>
                            {cols.map((col) => {
                              const cell = cellMap.get(`${row}|||${col}`);
                              if (!cell) {
                                return (
                                  <td key={col} className="py-2 px-2 text-center text-[var(--text-faint)]">
                                    —
                                  </td>
                                );
                              }
                              return (
                                <td key={col} className="py-2 px-2 text-center">
                                  <input
                                    type="number"
                                    min={0}
                                    step={1}
                                    value={matrixQty[cell.id] ?? ""}
                                    onChange={(e) =>
                                      setMatrixQty((prev) => ({ ...prev, [cell.id]: e.target.value }))
                                    }
                                    placeholder="0"
                                    className="w-16 px-2 py-1 text-center font-mono text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                                  />
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-xs text-[var(--text-muted)] py-4 text-center">
                    Create a product with variants (e.g. Color × Size) first to use Matrix PO entry.
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setMatrixOpen(false)}
                    className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={applyMatrix}
                    disabled={children.length === 0}
                    className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Add Matrix to PO
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
