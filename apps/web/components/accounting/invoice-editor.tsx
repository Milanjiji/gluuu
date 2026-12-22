"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Loader2,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { formatINR, localTodayIso } from "@/components/accounting/format";
import { INDIAN_STATES, normalizeStateCode } from "@/lib/accounting/indian-states";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import { fromPaiseNumber } from "@/lib/accounting/money";

interface ContactOption {
  id: string;
  name: string;
  type: "customer" | "vendor" | "both";
  phone: string | null;
  gstin: string | null;
}

interface ItemOption {
  id: string;
  name: string;
  description: string | null;
  sale_price: number;
  wholesale_price?: number | null;
  gst_rate: number;
  unit: string;
  hsn_code?: string | null;
  track_stock?: boolean;
  stock_qty?: number;
}

interface LineRow {
  key: string;
  item_id: string | null;
  description: string;
  hsn_code: string;
  quantity: string;
  unit_price: string;
  gst_rate: "0" | "5" | "12" | "18" | "28";
}

const STATE_OPTIONS = [
  { value: "", label: "Select state..." },
  ...INDIAN_STATES.map((s) => ({ value: s.code, label: `${s.code} — ${s.name}` })),
];

type DiscountUiType = "none" | "flat" | "percent";

const GST_OPTIONS: { value: "0" | "5" | "12" | "18" | "28"; label: string }[] = [
  { value: "0", label: "0%" },
  { value: "5", label: "5%" },
  { value: "12", label: "12%" },
  { value: "18", label: "18%" },
  { value: "28", label: "28%" },
];

const DISCOUNT_OPTIONS: { value: DiscountUiType; label: string }[] = [
  { value: "none", label: "None" },
  { value: "flat", label: "Flat ₹" },
  { value: "percent", label: "Percent %" },
];

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  if (!y || !m || !d) return baseIso;
  const dt = new Date(y, m - 1, d + days);
  return localTodayIso(dt);
}

function makeBlankRow(idx: number): LineRow {
  return {
    key: `row_${idx}`,
    item_id: null,
    description: "",
    hsn_code: "",
    quantity: "1",
    unit_price: "0",
    gst_rate: "18",
  };
}

function normalizeGstRate(rate: number): "0" | "5" | "12" | "18" | "28" {
  const s = String(Math.round(rate));
  return (["0", "5", "12", "18", "28"].includes(s) ? s : "18") as
    | "0"
    | "5"
    | "12"
    | "18"
    | "28";
}

export function InvoiceEditor({ invoiceId }: { invoiceId?: string }) {
  const isEdit = Boolean(invoiceId);
  const router = useRouter();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [shakeForm, setShakeForm] = useState(false);

  // Reference data
  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [itemsCatalog, setItemsCatalog] = useState<ItemOption[]>([]);
  const [previewNumber, setPreviewNumber] = useState("INV-1");

  // Form state
  const [contactId, setContactId] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [businessState, setBusinessState] = useState<string | null>(null);
  const [placeOfSupply, setPlaceOfSupply] = useState<string>("");
  const [manualInterStateOverride, setManualInterStateOverride] = useState(false);
  const [isInterState, setIsInterState] = useState(false);
  const [discountUiType, setDiscountUiType] = useState<DiscountUiType>("none");
  const [discountVal, setDiscountVal] = useState("0");
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState("");
  const [rows, setRows] = useState<LineRow[]>([makeBlankRow(0)]);
  const rowSeqRef = useRef(1);

  // Validation errors
  const [contactError, setContactError] = useState<string | null>(null);
  const [linesError, setLinesError] = useState<string | null>(null);

  // Searchable customer dropdown + inline quick-add
  const [customerOpen, setCustomerOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickName, setQuickName] = useState("");
  const [quickPhone, setQuickPhone] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);
  const customerRef = useRef<HTMLDivElement>(null);

  // Searchable item picker per row
  const [openItemRowKey, setOpenItemRowKey] = useState<string | null>(null);
  const [itemSearch, setItemSearch] = useState("");
  const [priceTier, setPriceTier] = useState<"retail" | "wholesale">("retail");

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;

    const requests: Promise<Response>[] = [
      fetch("/api/accounting/contacts?limit=100&active=true", { signal }),
      fetch("/api/accounting/items?limit=100&active=true", { signal }),
      fetch("/api/accounting/settings", { signal }),
    ];
    if (invoiceId) {
      requests.push(fetch(`/api/accounting/invoices/${invoiceId}`, { signal }));
    }

    Promise.all(requests)
      .then(async (responses) => {
        if (responses.some((r) => r.status === 401)) {
          router.push(
            `/login?callbackUrl=${encodeURIComponent(
              invoiceId
                ? `/accounting/invoices/${invoiceId}/edit`
                : "/accounting/invoices/new"
            )}`
          );
          return;
        }

        const [contactsData, itemsData, settingsData, invoiceData] =
          await Promise.all(responses.map((r) => r.json()));

        if (contactsData?.success) {
          const allContacts = (contactsData.contacts || []) as ContactOption[];
          const ordered = [
            ...allContacts.filter((c) => c.type === "customer" || c.type === "both"),
            ...allContacts.filter((c) => c.type === "vendor"),
          ];
          setContacts(ordered);
        }

        if (itemsData?.success) {
          setItemsCatalog((itemsData.items || []) as ItemOption[]);
        }

        const settings = settingsData?.settings as
          | {
              invoice_prefix?: string;
              invoice_next_number?: number;
              default_payment_terms_days?: number;
              business_state?: string | null;
            }
          | undefined;

        const bizStateCode = normalizeStateCode(settings?.business_state) || null;
        setBusinessState(bizStateCode);

        if (!invoiceId) {
          const today = localTodayIso();
          setIssueDate(today);
          const prefix = settings?.invoice_prefix || "INV-";
          const nextNum = settings?.invoice_next_number ?? 1;
          setPreviewNumber(`${prefix}${nextNum}`);
          const termDays = settings?.default_payment_terms_days ?? 15;
          setDueDate(addDaysIso(today, termDays));
          if (bizStateCode) {
            setPlaceOfSupply(bizStateCode);
            setIsInterState(false);
          }
        }

        if (invoiceId) {
          if (!invoiceData?.success || !invoiceData.invoice) {
            toast.show({ title: "Invoice not found", variant: "error" });
            router.push("/accounting/invoices");
            return;
          }
          const inv = invoiceData.invoice as {
            invoice_number: string;
            contact_id: string;
            issue_date: string;
            due_date: string | null;
            is_inter_state: boolean;
            place_of_supply?: string | null;
            discount: number;
            discount_type: "flat" | "percent";
            notes: string | null;
            terms: string | null;
          };
          const invItems = (invoiceData.items || []) as Array<{
            id: string;
            item_id: string | null;
            description: string;
            hsn_code?: string | null;
            quantity: number;
            unit_price: number;
            gst_rate: number;
          }>;

          setPreviewNumber(inv.invoice_number);
          setContactId(inv.contact_id);
          setIssueDate(inv.issue_date.slice(0, 10));
          setDueDate(inv.due_date ? inv.due_date.slice(0, 10) : "");
          setPlaceOfSupply(normalizeStateCode(inv.place_of_supply) || "");
          setIsInterState(Boolean(inv.is_inter_state));
          setManualInterStateOverride(true);
          if (inv.discount > 0) {
            setDiscountUiType(inv.discount_type);
            setDiscountVal(String(inv.discount));
          } else {
            setDiscountUiType("none");
            setDiscountVal("0");
          }
          setNotes(inv.notes || "");
          setTerms(inv.terms || "");
          if (invItems.length > 0) {
            setRows(
              invItems.map((it, idx) => ({
                key: it.id || `loaded_${idx}`,
                item_id: it.item_id,
                description: it.description,
                hsn_code: it.hsn_code || "",
                quantity: String(it.quantity),
                unit_price: String(it.unit_price),
                gst_rate: normalizeGstRate(it.gst_rate),
              }))
            );
          }
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        toast.show({ title: "Failed to load invoice data", variant: "error" });
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [invoiceId, router, toast]);

  useEffect(() => {
    if (!customerOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (
        customerRef.current &&
        !customerRef.current.contains(e.target as Node)
      ) {
        setCustomerOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocDown);
    return () => document.removeEventListener("mousedown", onDocDown);
  }, [customerOpen]);

  const filteredContacts = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone || "").toLowerCase().includes(q) ||
        (c.gstin || "").toLowerCase().includes(q)
    );
  }, [contacts, customerSearch]);

  const filteredItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return itemsCatalog;
    return itemsCatalog.filter((it) => it.name.toLowerCase().includes(q));
  }, [itemsCatalog, itemSearch]);

  const selectedCustomer = contacts.find((c) => c.id === contactId);

  const computed = useMemo(() => {
    try {
      const parsedLines = rows.map((r) => ({
        item_id: r.item_id,
        description: r.description || "Item",
        hsn_code: r.hsn_code || null,
        quantity: Number(r.quantity || "0") > 0 ? r.quantity : "0.001",
        unit_price: Number(r.unit_price || "0") >= 0 ? r.unit_price : "0",
        gst_rate: r.gst_rate,
      }));
      const rawDiscount =
        discountUiType === "none" ? 0 : Math.max(0, Number(discountVal || "0"));
      const effectiveDiscountType =
        discountUiType === "percent" ? "percent" : "flat";
      return computeInvoicePaise({
        items: parsedLines,
        discount: Number.isFinite(rawDiscount) ? rawDiscount : 0,
        discount_type: effectiveDiscountType,
        is_inter_state: isInterState,
      });
    } catch {
      return computeInvoicePaise({
        items: [{ description: "Item", quantity: 1, unit_price: 0, gst_rate: 0 }],
        discount: 0,
        discount_type: "flat",
        is_inter_state: isInterState,
      });
    }
  }, [rows, discountUiType, discountVal, isInterState]);

  const handleQuickAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickName.trim() || quickSaving) return;
    setQuickSaving(true);
    try {
      const res = await fetch("/api/accounting/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "customer",
          name: quickName.trim(),
          phone: quickPhone.trim() || null,
        }),
      });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = (await res.json()) as {
        success?: boolean;
        contact?: ContactOption;
        error?: string;
      };
      if (!res.ok || !data.success || !data.contact) {
        toast.show({
          title: data.error || "Failed to create customer",
          variant: "error",
        });
        setQuickSaving(false);
        return;
      }
      setContacts((prev) => [data.contact!, ...prev]);
      setContactId(data.contact.id);
      setContactError(null);
      setQuickName("");
      setQuickPhone("");
      setQuickAddOpen(false);
      setCustomerOpen(false);
      toast.show({ title: "Customer added", variant: "success" });
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setQuickSaving(false);
    }
  };

  const updateRow = (key: string, patch: Partial<LineRow>) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    if (linesError) setLinesError(null);
  };

  const resolveItemPrice = (item: ItemOption, tier: "retail" | "wholesale") => {
    if (
      tier === "wholesale" &&
      item.wholesale_price !== null &&
      item.wholesale_price !== undefined
    ) {
      return item.wholesale_price;
    }
    return item.sale_price;
  };

  const applyPriceTier = (nextTier: "retail" | "wholesale") => {
    setPriceTier(nextTier);
    setRows((prev) =>
      prev.map((r) => {
        if (!r.item_id) return r;
        const matched = itemsCatalog.find((it) => it.id === r.item_id);
        if (!matched) return r;
        return { ...r, unit_price: String(resolveItemPrice(matched, nextTier)) };
      })
    );
  };

  const selectCatalogItem = (rowKey: string, item: ItemOption) => {
    updateRow(rowKey, {
      item_id: item.id,
      description: item.description ? `${item.name} — ${item.description}` : item.name,
      hsn_code: item.hsn_code || "",
      unit_price: String(resolveItemPrice(item, priceTier)),
      gst_rate: normalizeGstRate(item.gst_rate),
    });
    setOpenItemRowKey(null);
    setItemSearch("");
  };

  const triggerShake = () => {
    setShakeForm(true);
    setTimeout(() => setShakeForm(false), 300);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    let hasErr = false;
    if (!contactId) {
      setContactError("Please select a customer");
      hasErr = true;
    }

    const invalidLine = rows.some(
      (r) =>
        !r.description.trim() ||
        !Number.isFinite(Number(r.quantity)) ||
        Number(r.quantity) <= 0 ||
        !Number.isFinite(Number(r.unit_price)) ||
        Number(r.unit_price) < 0
    );
    if (rows.length === 0 || invalidLine) {
      setLinesError(
        "Each line item needs a description, quantity > 0, and price ≥ 0"
      );
      hasErr = true;
    }

    if (hasErr) {
      triggerShake();
      return;
    }

    setSaving(true);
    try {
      const rawDiscount =
        discountUiType === "none" ? 0 : Math.max(0, Number(discountVal || "0"));
      const cappedDiscount =
        discountUiType === "percent" ? Math.min(100, rawDiscount) : rawDiscount;

      const payload = {
        contact_id: contactId,
        issue_date: issueDate,
        due_date: dueDate || null,
        place_of_supply: placeOfSupply || null,
        is_inter_state: isInterState,
        discount: cappedDiscount,
        discount_type: discountUiType === "percent" ? "percent" : "flat",
        notes: notes.trim() || null,
        terms: terms.trim() || null,
        items: rows.map((r) => ({
          item_id: r.item_id,
          description: r.description.trim(),
          hsn_code: r.hsn_code.trim() || null,
          quantity: Number(r.quantity),
          unit_price: Number(r.unit_price),
          gst_rate: Number(r.gst_rate),
        })),
      };

      const url = isEdit
        ? `/api/accounting/invoices/${invoiceId}`
        : "/api/accounting/invoices";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.status === 401) {
        router.push("/login");
        return;
      }

      const data = (await res.json()) as {
        success?: boolean;
        invoice?: { id: string };
        error?: string;
      };

      if (!res.ok || !data.success || !data.invoice) {
        toast.show({
          title: data.error || "Failed to save invoice",
          variant: "error",
        });
        setSaving(false);
        return;
      }

      toast.show({ title: "Invoice saved", variant: "success" });
      router.push(`/accounting/invoices/${data.invoice.id}`);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-5xl w-full px-4 sm:px-6 lg:px-8 py-6 space-y-4">
        <div className="h-10 w-64 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
        <div className="h-72 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
      </main>
    );
  }

  return (
    <main className="max-w-5xl w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <form
        onSubmit={handleSave}
        className={`space-y-6 ${shakeForm ? "animate-shake" : ""}`}
      >
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href={
                isEdit
                  ? `/accounting/invoices/${invoiceId}`
                  : "/accounting/invoices"
              }
              className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
                  {isEdit ? `Edit Invoice ${previewNumber}` : "New Invoice"}
                </h1>
                <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded-[2px] bg-[#6B5B7B]/10 text-[#6B5B7B] border border-[#6B5B7B]/20">
                  {previewNumber}
                </span>
              </div>
              {!isEdit && (
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Preview number — final sequence is assigned atomically on save.
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href={
                isEdit
                  ? `/accounting/invoices/${invoiceId}`
                  : "/accounting/invoices"
              }
              className="px-4 py-2 text-sm font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] transition-colors min-h-[40px] inline-flex items-center"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 min-h-[40px]"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Save Invoice</span>
            </button>
          </div>
        </div>

        {/* Two-column layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* LEFT: Main Form */}
          <div className="lg:col-span-2 space-y-6">
            {/* Customer & Dates Card */}
            <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Customer &amp; Dates
              </h2>

              {/* Searchable Customer Picker */}
              <div className="space-y-1.5" ref={customerRef}>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Customer <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setQuickAddOpen((p) => !p)}
                    className="text-[11px] font-medium text-[#6B5B7B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <UserPlus className="w-3 h-3" />
                    <span>{quickAddOpen ? "Close Quick Add" : "Quick Add"}</span>
                  </button>
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setCustomerOpen((p) => !p)}
                    className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-[2px] border bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none transition-colors cursor-pointer text-left min-h-[40px] ${
                      contactError
                        ? "border-rose-500 bg-rose-500/5 focus:ring-1 focus:ring-rose-500"
                        : "border-[var(--border-subtle)] hover:border-[#6B5B7B] focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                    }`}
                  >
                    <span className="truncate">
                      {selectedCustomer
                        ? `${selectedCustomer.name}${
                            selectedCustomer.gstin
                              ? ` (${selectedCustomer.gstin})`
                              : ""
                          }`
                        : "Select a customer..."}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[var(--text-muted)] transition-transform duration-150 shrink-0 ${
                        customerOpen ? "rotate-180 text-[#6B5B7B]" : ""
                      }`}
                    />
                  </button>

                  {customerOpen && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-lg p-1.5 z-40 animate-pop-in space-y-1">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          autoFocus
                          value={customerSearch}
                          onChange={(e) => setCustomerSearch(e.target.value)}
                          placeholder="Search customers..."
                          className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                        />
                      </div>
                      <div className="max-h-48 overflow-y-auto space-y-0.5">
                        {filteredContacts.length === 0 ? (
                          <p className="px-2.5 py-2 text-xs text-[var(--text-muted)]">
                            No matching customers.
                          </p>
                        ) : (
                          filteredContacts.map((c) => {
                            const selected = c.id === contactId;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => {
                                  setContactId(c.id);
                                  setContactError(null);
                                  setCustomerOpen(false);
                                }}
                                className={`w-full px-2.5 py-1.5 text-xs rounded-[2px] cursor-pointer flex items-center justify-between text-left transition-colors ${
                                  selected
                                    ? "bg-[#6B5B7B]/15 text-[#6B5B7B] font-semibold"
                                    : "hover:bg-[#6B5B7B]/10 hover:text-[#6B5B7B] text-[var(--text-main)]"
                                }`}
                              >
                                <span className="truncate">
                                  {c.name}
                                  {c.phone ? ` · ${c.phone}` : ""}
                                </span>
                                {selected && (
                                  <Check className="w-3.5 h-3.5 text-[#6B5B7B] shrink-0" />
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
                {contactError && (
                  <p className="text-[11px] text-rose-500 font-medium">
                    {contactError}
                  </p>
                )}

                {/* Inline Quick-Add Customer */}
                {quickAddOpen && (
                  <div className="p-3 rounded-[2px] border border-[#6B5B7B]/30 bg-[var(--bg-elevated)]/50 space-y-2.5 animate-slide-down">
                    <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                      Quick Add Customer
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={quickName}
                        onChange={(e) => setQuickName(e.target.value)}
                        placeholder="Customer name *"
                        className="w-full px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                      />
                      <input
                        type="text"
                        value={quickPhone}
                        onChange={(e) => setQuickPhone(e.target.value)}
                        placeholder="Phone (optional)"
                        className="w-full px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setQuickAddOpen(false)}
                        className="px-2.5 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!quickName.trim() || quickSaving}
                        onClick={handleQuickAddCustomer}
                        className="px-3 py-1 text-xs font-medium rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                      >
                        {quickSaving && (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        )}
                        <span>Add &amp; Select</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Issue Date
                  </label>
                  <input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
              </div>

              {/* Place of Supply & Inter-state IGST */}
              <div className="space-y-3">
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
                      if (!manualInterStateOverride && businessState && val) {
                        setIsInterState(val !== businessState);
                      }
                    }}
                  />
                </div>

                <div className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-[var(--text-main)]">
                        IGST (inter-state)
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        Off = intra-state CGST + SGST (50/50 split); On = inter-state IGST.
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isInterState}
                      onClick={() => {
                        setManualInterStateOverride(true);
                        setIsInterState((p) => !p);
                      }}
                      className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-[2px] border border-transparent transition-colors duration-150 ease-in-out focus:outline-none ${
                        isInterState ? "bg-[#6B5B7B]" : "bg-[var(--border-subtle)]"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-[2px] bg-white dark:bg-[#28282E] shadow-sm transition duration-150 ease-in-out mt-[1px] ${
                          isInterState ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>
                  <label className="inline-flex items-center gap-2 text-[11px] text-[var(--text-muted)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={manualInterStateOverride}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setManualInterStateOverride(checked);
                        if (!checked && businessState && placeOfSupply) {
                          setIsInterState(placeOfSupply !== businessState);
                        }
                      }}
                      className="rounded-[2px] border-[var(--border-subtle)] accent-[#6B5B7B]"
                    />
                    <span>Manual override (ignore state comparison)</span>
                  </label>
                </div>
              </div>
            </section>

            {/* Line Items Editor Card */}
            <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Line Items
                </h2>
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => applyPriceTier("retail")}
                      className={`px-2.5 py-1 rounded-[2px] font-medium cursor-pointer transition-colors ${
                        priceTier === "retail"
                          ? "bg-[#6B5B7B] text-white"
                          : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                      }`}
                    >
                      Retail Price
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPriceTier("wholesale")}
                      className={`px-2.5 py-1 rounded-[2px] font-medium cursor-pointer transition-colors ${
                        priceTier === "wholesale"
                          ? "bg-[#F2C14E] text-[#28282E] font-semibold"
                          : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                      }`}
                    >
                      Wholesale Price
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextKey = rowSeqRef.current++;
                      setRows((prev) => [...prev, makeBlankRow(nextKey)]);
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] inline-flex items-center gap-1.5 transition-colors cursor-pointer min-h-[40px]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>
              </div>

              {linesError && (
                <p className="text-xs text-rose-500 font-medium">{linesError}</p>
              )}

              <div className="space-y-3">
                {rows.map((row, idx) => {
                  const lineCalc = computed.items[idx];
                  const lineGross = lineCalc ? fromPaiseNumber(lineCalc.gross_paise) : 0;
                  const lineTax = lineCalc ? fromPaiseNumber(lineCalc.tax_paise) : 0;
                  const isItemMenuOpen = openItemRowKey === row.key;

                  return (
                    <div
                      key={row.key}
                      className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        {/* Item Picker */}
                        <div className="relative sm:w-52 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenItemRowKey(isItemMenuOpen ? null : row.key);
                              setItemSearch("");
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:border-[#6B5B7B] cursor-pointer min-h-[40px]"
                          >
                            <span className="truncate">
                              {row.item_id
                                ? itemsCatalog.find((i) => i.id === row.item_id)
                                    ?.name || "Item selected"
                                : "Pick catalog item..."}
                            </span>
                            <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                          </button>

                          {isItemMenuOpen && (
                            <div className="absolute left-0 right-0 top-full mt-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-lg p-1 z-40 animate-pop-in space-y-1">
                              <input
                                type="text"
                                autoFocus
                                value={itemSearch}
                                onChange={(e) => setItemSearch(e.target.value)}
                                placeholder="Search items..."
                                className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                              />
                              <div className="max-h-40 overflow-y-auto space-y-0.5">
                                {filteredItems.length === 0 ? (
                                  <p className="px-2 py-1.5 text-[11px] text-[var(--text-muted)]">
                                    No items found.
                                  </p>
                                ) : (
                                  filteredItems.map((it) => (
                                    <button
                                      key={it.id}
                                      type="button"
                                      onClick={() =>
                                        selectCatalogItem(row.key, it)
                                      }
                                      className="w-full px-2 py-1.5 text-xs rounded-[2px] hover:bg-[#6B5B7B]/10 hover:text-[#6B5B7B] text-left flex items-center justify-between cursor-pointer"
                                    >
                                      <span className="truncate">{it.name}</span>
                                      <span className="text-[10px] font-mono text-[var(--text-muted)] ml-2 shrink-0">
                                        {formatINR(it.sale_price)}
                                      </span>
                                    </button>
                                  ))
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Description */}
                        <input
                          type="text"
                          value={row.description}
                          onChange={(e) =>
                            updateRow(row.key, { description: e.target.value })
                          }
                          placeholder="Line item description *"
                          className="flex-1 min-w-0 px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                        />

                        {/* Remove Row */}
                        <button
                          type="button"
                          disabled={rows.length <= 1}
                          onClick={() =>
                            setRows((prev) =>
                              prev.filter((r) => r.key !== row.key)
                            )
                          }
                          className="p-2 rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
                          title="Remove row"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end">
                        <div className="space-y-1">
                          <label className="block text-[11px] text-[var(--text-muted)]">
                            HSN/SAC
                          </label>
                          <input
                            type="text"
                            value={row.hsn_code}
                            onChange={(e) =>
                              updateRow(row.key, { hsn_code: e.target.value })
                            }
                            placeholder="Optional"
                            className="w-full px-2.5 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="block text-[11px] text-[var(--text-muted)]">
                            Qty
                          </label>
                          <input
                            type="number"
                            step="any"
                            min="0.001"
                            value={row.quantity}
                            onChange={(e) =>
                              updateRow(row.key, { quantity: e.target.value })
                            }
                            className="w-full px-2.5 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="block text-[11px] text-[var(--text-muted)]">
                            Rate (₹)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={row.unit_price}
                            onChange={(e) =>
                              updateRow(row.key, { unit_price: e.target.value })
                            }
                            className="w-full px-2.5 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                          />
                          {(() => {
                            const matched = row.item_id
                              ? itemsCatalog.find((it) => it.id === row.item_id)
                              : null;
                            if (
                              !matched ||
                              matched.wholesale_price === null ||
                              matched.wholesale_price === undefined
                            ) {
                              return null;
                            }
                            return (
                              <div className="flex items-center gap-1.5 text-[10px]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRow(row.key, {
                                      unit_price: String(matched.sale_price),
                                    })
                                  }
                                  className="text-[#6B5B7B] hover:underline cursor-pointer"
                                >
                                  Retail ₹{matched.sale_price}
                                </button>
                                <span className="text-[var(--text-muted)]">·</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRow(row.key, {
                                      unit_price: String(matched.wholesale_price),
                                    })
                                  }
                                  className="text-[#B8891B] font-medium hover:underline cursor-pointer"
                                >
                                  Wholesale ₹{matched.wholesale_price}
                                </button>
                              </div>
                            );
                          })()}
                        </div>

                        <div className="space-y-1">
                          <label className="block text-[11px] text-[var(--text-muted)]">
                            GST %
                          </label>
                          <AccountingSelect
                            ariaLabel="Line GST rate"
                            value={row.gst_rate}
                            options={GST_OPTIONS}
                            onChange={(val) =>
                              updateRow(row.key, { gst_rate: val })
                            }
                          />
                        </div>

                        <div className="text-right py-1">
                          <div className="text-xs font-mono font-semibold text-[var(--text-main)]">
                            {formatINR(lineGross)}
                          </div>
                          <div className="text-[10px] font-mono text-[var(--text-muted)]">
                            + {formatINR(lineTax)} tax
                          </div>
                        </div>
                      </div>
                      {(() => {
                        if (!row.item_id) return null;
                        const matchedItem = itemsCatalog.find(
                          (it) => it.id === row.item_id
                        );
                        if (
                          !matchedItem?.track_stock ||
                          !(Number(row.quantity) > (matchedItem.stock_qty ?? 0))
                        ) {
                          return null;
                        }
                        return (
                          <p className="text-[11px] font-medium text-amber-600">
                            Only {matchedItem.stock_qty ?? 0} in stock
                          </p>
                        );
                      })()}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Discount, Notes & Terms */}
            <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Discount &amp; Notes
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Discount Type
                  </label>
                  <AccountingSelect
                    ariaLabel="Discount type"
                    value={discountUiType}
                    options={DISCOUNT_OPTIONS}
                    onChange={(val) => {
                      setDiscountUiType(val);
                      if (val === "none") setDiscountVal("0");
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Discount Amount {discountUiType === "percent" ? "(%)" : "(₹)"}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={discountUiType === "percent" ? "100" : undefined}
                    disabled={discountUiType === "none"}
                    value={discountVal}
                    onChange={(e) => setDiscountVal(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] disabled:opacity-50 disabled:bg-[var(--bg-elevated)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Notes
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Thank you for your business."
                    className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Terms &amp; Conditions
                  </label>
                  <textarea
                    rows={3}
                    value={terms}
                    onChange={(e) => setTerms(e.target.value)}
                    placeholder="Payment due within terms."
                    className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* RIGHT: Sticky Totals Summary Card */}
          <aside className="lg:sticky lg:top-6 p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Summary
            </h2>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)]">Subtotal</span>
                <span className="font-mono text-[var(--text-main)]">
                  {formatINR(fromPaiseNumber(computed.subtotal_paise))}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)]">Discount (−)</span>
                <span className="font-mono text-[var(--text-main)]">
                  -{formatINR(fromPaiseNumber(computed.discount_paise))}
                </span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
                <span className="text-[var(--text-muted)]">Taxable Amount</span>
                <span className="font-mono font-medium text-[var(--text-main)]">
                  {formatINR(fromPaiseNumber(computed.taxable_paise))}
                </span>
              </div>

              {isInterState ? (
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">IGST</span>
                  <span className="font-mono text-[var(--text-main)]">
                    {formatINR(fromPaiseNumber(computed.igst_paise))}
                  </span>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">CGST</span>
                    <span className="font-mono text-[var(--text-main)]">
                      {formatINR(fromPaiseNumber(computed.cgst_paise))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">SGST</span>
                    <span className="font-mono text-[var(--text-main)]">
                      {formatINR(fromPaiseNumber(computed.sgst_paise))}
                    </span>
                  </div>
                </>
              )}

              <div className="pt-3 border-t border-[var(--border-subtle)] flex items-baseline justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-main)]">
                  Total
                </span>
                <span className="text-xl font-bold font-mono text-[var(--text-main)]">
                  {formatINR(fromPaiseNumber(computed.total_paise))}
                </span>
              </div>
            </div>
          </aside>
        </div>
      </form>
    </main>
  );
}
