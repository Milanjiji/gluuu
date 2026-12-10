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
import { fromPaiseNumber } from "@/lib/accounting/money";

interface ContactOption {
  id: string;
  name: string;
  type: "customer" | "vendor" | "both";
  state: string | null;
}

interface ItemOption {
  id: string;
  name: string;
  last_purchase_price?: number | null;
  sale_price: number;
  gst_rate: number;
  hsn_code: string | null;
  track_stock: boolean;
}

interface AccountOption {
  id: string;
  code: string;
  name: string;
}

interface VendorCreditLineInput {
  key: string;
  bill_item_id: string | null;
  item_id: string | null;
  expense_account_id: string | null;
  description: string;
  hsn_code: string;
  quantity: string;
  available_qty: number | null;
  unit_price: string;
  gst_rate: string;
  itc_eligible: boolean;
  return_to_stock: boolean;
  track_stock: boolean;
}

function makeEmptyLine(): VendorCreditLineInput {
  return {
    key: Math.random().toString(36).slice(2, 10),
    bill_item_id: null,
    item_id: null,
    expense_account_id: null,
    description: "",
    hsn_code: "",
    quantity: "1",
    available_qty: null,
    unit_price: "0",
    gst_rate: "18",
    itc_eligible: true,
    return_to_stock: false,
    track_stock: false,
  };
}

export function VendorCreditEditor({
  vendorCreditId,
}: {
  vendorCreditId?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const billIdParam = searchParams.get("billId") || "";
  const toast = useToast();
  const isEdit = Boolean(vendorCreditId);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [items, setItems] = useState<ItemOption[]>([]);
  const [expenseAccounts, setExpenseAccounts] = useState<AccountOption[]>([]);
  const [businessState, setBusinessState] = useState<string | null>(null);

  const [billId, setBillId] = useState<string | null>(billIdParam || null);
  const [linkedBillNumber, setLinkedBillNumber] = useState<string | null>(null);
  const [contactId, setContactId] = useState("");
  const [vendorReference, setVendorReference] = useState("");
  const [vcDate, setVcDate] = useState(localTodayIso());
  const [reason, setReason] = useState("");
  const [placeOfSupply, setPlaceOfSupply] = useState("");
  const [isInterState, setIsInterState] = useState(false);
  const [interStateOverride, setInterStateOverride] = useState(false);
  const [discount, setDiscount] = useState("0");
  const [discountType, setDiscountType] = useState<"flat" | "percent">("flat");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<VendorCreditLineInput[]>([makeEmptyLine()]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [cRes, iRes, aRes, sRes] = await Promise.all([
          fetch("/api/accounting/contacts?limit=200&activeOnly=true"),
          fetch("/api/accounting/items?limit=200&activeOnly=true"),
          fetch("/api/accounting/accounts?type=expense&active=true"),
          fetch("/api/accounting/settings"),
        ]);
        if (cRes.status === 401) {
          router.push("/login");
          return;
        }
        const [cData, iData, aData, sData] = await Promise.all([
          cRes.json(),
          iRes.json(),
          aRes.json(),
          sRes.json(),
        ]);
        if (!active) return;

        const allContacts: ContactOption[] = (cData.contacts || []).filter(
          (c: ContactOption) => c.type === "vendor" || c.type === "both"
        );
        const allItems: ItemOption[] = iData.items || [];
        const allAccounts: AccountOption[] = aData.accounts || [];
        const bState: string | null = sData.settings?.business_state ?? null;

        setContacts(allContacts);
        setItems(allItems);
        setExpenseAccounts(allAccounts);
        setBusinessState(bState);

        if (vendorCreditId) {
          const vcRes = await fetch(`/api/accounting/vendor-credits/${vendorCreditId}`);
          const vcData = await vcRes.json();
          if (vcRes.ok && vcData.success && vcData.vendor_credit) {
            const vc = vcData.vendor_credit;
            setBillId(vc.bill_id || null);
            setLinkedBillNumber(vc.bill_number || null);
            setContactId(vc.contact_id || "");
            setVendorReference(vc.vendor_reference || "");
            setVcDate(vc.vendor_credit_date);
            setReason(vc.reason || "");
            setPlaceOfSupply(vc.place_of_supply || "");
            setIsInterState(Boolean(vc.is_inter_state));
            setInterStateOverride(true);
            setDiscount(String(vc.discount ?? 0));
            setDiscountType(vc.discount_type || "flat");
            setNotes(vc.notes || "");
            const itemTrackMap = new Map(
              allItems.map((it) => [it.id, Boolean(it.track_stock)])
            );
            setLines(
              (vcData.items || []).map(
                (l: {
                  bill_item_id: string | null;
                  item_id: string | null;
                  expense_account_id: string | null;
                  description: string;
                  hsn_code: string | null;
                  quantity: number;
                  unit_price: number;
                  gst_rate: number;
                  itc_eligible: boolean;
                  return_to_stock: boolean;
                  track_stock?: boolean;
                }) => ({
                  key: Math.random().toString(36).slice(2, 10),
                  bill_item_id: l.bill_item_id || null,
                  item_id: l.item_id || null,
                  expense_account_id: l.expense_account_id || null,
                  description: l.description,
                  hsn_code: l.hsn_code || "",
                  quantity: String(l.quantity),
                  available_qty: null,
                  unit_price: String(l.unit_price),
                  gst_rate: String(l.gst_rate),
                  itc_eligible: Boolean(l.itc_eligible ?? true),
                  return_to_stock: Boolean(l.return_to_stock),
                  track_stock: Boolean(
                    l.track_stock ?? (l.item_id ? itemTrackMap.get(l.item_id) : false)
                  ),
                })
              )
            );
          } else {
            toast.show({ title: "Vendor credit not found", variant: "error" });
            router.push("/accounting/vendor-credits");
          }
        } else if (billIdParam) {
          const bRes = await fetch(`/api/accounting/bills/${billIdParam}/creditable`);
          const bData = await bRes.json();
          if (bRes.ok && bData.success && bData.bill) {
            setBillId(bData.bill.id);
            setLinkedBillNumber(bData.bill.bill_number);
            setContactId(bData.bill.contact_id);
            setPlaceOfSupply(bData.bill.place_of_supply || "");
            setIsInterState(Boolean(bData.bill.is_inter_state));
            setInterStateOverride(true);
            const availLines = (bData.lines || []).filter(
              (l: { available_qty: number }) => l.available_qty > 0
            );
            if (availLines.length > 0) {
              setLines(
                availLines.map(
                  (l: {
                    bill_item_id: string;
                    item_id: string | null;
                    expense_account_id: string | null;
                    description: string;
                    hsn_code: string | null;
                    available_qty: number;
                    unit_price: number;
                    gst_rate: number;
                    itc_eligible: boolean;
                    track_stock: boolean;
                  }) => ({
                    key: Math.random().toString(36).slice(2, 10),
                    bill_item_id: l.bill_item_id,
                    item_id: l.item_id,
                    expense_account_id: l.expense_account_id,
                    description: l.description,
                    hsn_code: l.hsn_code || "",
                    quantity: String(l.available_qty),
                    available_qty: l.available_qty,
                    unit_price: String(l.unit_price),
                    gst_rate: String(l.gst_rate),
                    itc_eligible: Boolean(l.itc_eligible ?? true),
                    return_to_stock: false,
                    track_stock: Boolean(l.track_stock),
                  })
                )
              );
            }
          } else {
            toast.show({
              title: bData.error || "Failed to load bill details",
              variant: "error",
            });
          }
        } else if (bState) {
          setPlaceOfSupply(normalizeStateCode(bState) || bState);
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
  }, [vendorCreditId, billIdParam, router, toast]);

  const handlePlaceChange = (nextPlace: string) => {
    setPlaceOfSupply(nextPlace);
    if (!interStateOverride && !billId) {
      const bCode = normalizeStateCode(businessState);
      const pCode = normalizeStateCode(nextPlace);
      setIsInterState(Boolean(bCode && pCode && bCode !== pCode));
    }
  };

  const computed = useMemo(() => {
    return computeInvoicePaise({
      items: lines.map((l) => ({
        item_id: l.item_id,
        description: l.description || "Item",
        quantity: Math.max(0.001, Number(l.quantity) || 0),
        unit_price: Math.max(0, Number(l.unit_price) || 0),
        gst_rate: Math.max(0, Number(l.gst_rate) || 0),
        hsn_code: l.hsn_code || null,
      })),
      discount: Math.max(0, Number(discount) || 0),
      discount_type: discountType,
      is_inter_state: isInterState,
    });
  }, [lines, discount, discountType, isInterState]);

  const handleSave = async (targetStatus: "draft" | "open") => {
    if (!contactId) {
      toast.show({ title: "Please select a vendor", variant: "error" });
      return;
    }
    for (const l of lines) {
      if (!l.description.trim()) {
        toast.show({ title: "Every line needs a description", variant: "error" });
        return;
      }
      if ((Number(l.quantity) || 0) <= 0) {
        toast.show({ title: "Quantity must be greater than 0", variant: "error" });
        return;
      }
      if (l.available_qty !== null && Number(l.quantity) > l.available_qty) {
        toast.show({
          title: `Quantity for "${l.description}" cannot exceed ${l.available_qty}`,
          variant: "error",
        });
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        contact_id: contactId,
        ...(isEdit ? {} : { bill_id: billId, status: targetStatus }),
        vendor_reference: vendorReference.trim() || null,
        vendor_credit_date: vcDate,
        reason: reason.trim() || null,
        place_of_supply: placeOfSupply || null,
        is_inter_state: isInterState,
        discount: Number(discount) || 0,
        discount_type: discountType,
        notes: notes.trim() || null,
        items: lines.map((l) => ({
          bill_item_id: l.bill_item_id,
          item_id: l.item_id,
          expense_account_id:
            l.return_to_stock && l.track_stock ? null : l.expense_account_id,
          description: l.description.trim(),
          hsn_code: l.hsn_code.trim() || null,
          quantity: Number(l.quantity),
          unit_price: Number(l.unit_price) || 0,
          gst_rate: Number(l.gst_rate) || 0,
          itc_eligible: l.itc_eligible,
          return_to_stock: l.return_to_stock && l.track_stock,
        })),
      };

      const url = isEdit
        ? `/api/accounting/vendor-credits/${vendorCreditId}`
        : "/api/accounting/vendor-credits";
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to save vendor credit",
          variant: "error",
        });
        return;
      }

      if (Array.isArray(data.warnings) && data.warnings.length > 0) {
        for (const w of data.warnings as Array<{ message: string }>) {
          toast.show({ title: w.message, variant: "info" });
        }
      }

      toast.show({
        title: isEdit ? "Vendor credit updated" : "Vendor credit saved",
        variant: "success",
      });
      router.push(`/accounting/vendor-credits/${data.vendor_credit.id}`);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="h-64 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
      </main>
    );
  }

  return (
    <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Link
            href="/accounting/vendor-credits"
            className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] min-h-[40px] min-w-[40px] flex items-center justify-center"
            aria-label="Back to vendor credits"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-lg font-semibold text-[var(--text-main)]">
              {isEdit ? "Edit Vendor Credit" : "New Vendor Credit"}
            </h1>
            {linkedBillNumber && (
              <p className="text-xs font-mono text-[#6B5B7B]">
                Linked to Bill {linkedBillNumber}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Vendor *
            </label>
            <AccountingSelect
              value={contactId}
              disabled={Boolean(billId)}
              onChange={(val) => {
                setContactId(val);
                const c = contacts.find((x) => x.id === val);
                if (c?.state) handlePlaceChange(c.state);
              }}
              options={[
                { value: "", label: "Select vendor..." },
                ...contacts.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Vendor Credit Date *
            </label>
            <input
              type="date"
              value={vcDate}
              onChange={(e) => setVcDate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Vendor Reference #
            </label>
            <input
              type="text"
              value={vendorReference}
              onChange={(e) => setVendorReference(e.target.value)}
              placeholder="Vendor's CN number..."
              className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Place of Supply
            </label>
            <AccountingSelect
              value={placeOfSupply}
              disabled={Boolean(billId)}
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
              placeholder="e.g. Defective batch returned, rate overcharge..."
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
            />
          </div>
          <div className="flex items-end pb-1.5">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
              <input
                type="checkbox"
                checked={isInterState}
                disabled={Boolean(billId)}
                onChange={(e) => {
                  setInterStateOverride(true);
                  setIsInterState(e.target.checked);
                }}
                className="rounded-[2px] border-[var(--border-subtle)] text-[#6B5B7B]"
              />
              <span>Inter-state supply (IGST)</span>
            </label>
          </div>
        </div>

        {/* Line items */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[var(--text-muted)] font-semibold">
              Line Items
            </h2>
            {!billId && (
              <button
                type="button"
                onClick={() => setLines((prev) => [...prev, makeEmptyLine()])}
                className="px-2.5 py-1 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Line</span>
              </button>
            )}
          </div>

          <div className="space-y-3">
            {lines.map((line, idx) => {
              const compLine = computed.items[idx];
              return (
                <div
                  key={line.key}
                  className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-3">
                      <label className="block text-[10px] font-mono text-[var(--text-muted)] mb-1">
                        Item (optional)
                      </label>
                      <AccountingSelect
                        value={line.item_id || ""}
                        disabled={Boolean(line.bill_item_id)}
                        onChange={(val) => {
                          const it = items.find((x) => x.id === val);
                          setLines((prev) =>
                            prev.map((row) =>
                              row.key === line.key
                                ? {
                                    ...row,
                                    item_id: val || null,
                                    description: it ? it.name : row.description,
                                    unit_price: it
                                      ? String(
                                          it.last_purchase_price ?? it.sale_price
                                        )
                                      : row.unit_price,
                                    gst_rate: it ? String(it.gst_rate) : row.gst_rate,
                                    hsn_code: it?.hsn_code || row.hsn_code,
                                    track_stock: Boolean(it?.track_stock),
                                    return_to_stock: it?.track_stock
                                      ? row.return_to_stock
                                      : false,
                                  }
                                : row
                            )
                          );
                        }}
                        options={[
                          { value: "", label: "Custom / None" },
                          ...items.map((it) => ({ value: it.id, label: it.name })),
                        ]}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[10px] font-mono text-[var(--text-muted)] mb-1">
                        Description *
                      </label>
                      <input
                        type="text"
                        value={line.description}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((row) =>
                              row.key === line.key
                                ? { ...row, description: e.target.value }
                                : row
                            )
                          )
                        }
                        className="w-full px-2.5 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-mono text-[var(--text-muted)] mb-1">
                        Qty{" "}
                        {line.available_qty !== null && `(max ${line.available_qty})`}
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        min="0.001"
                        max={line.available_qty ?? undefined}
                        value={line.quantity}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((row) =>
                              row.key === line.key
                                ? { ...row, quantity: e.target.value }
                                : row
                            )
                          )
                        }
                        className="w-full px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] text-right"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-mono text-[var(--text-muted)] mb-1">
                        Rate (₹)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={line.unit_price}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((row) =>
                              row.key === line.key
                                ? { ...row, unit_price: e.target.value }
                                : row
                            )
                          )
                        }
                        className="w-full px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] text-right"
                      />
                    </div>
                    <div className="sm:col-span-1">
                      <label className="block text-[10px] font-mono text-[var(--text-muted)] mb-1">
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
                            prev.map((row) =>
                              row.key === line.key
                                ? { ...row, gst_rate: e.target.value }
                                : row
                            )
                          )
                        }
                        className="w-full px-2 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] text-right"
                      />
                    </div>
                    <div className="sm:col-span-1 flex items-center justify-end gap-1">
                      <span className="text-xs font-mono font-semibold text-[var(--text-main)]">
                        {formatINR(fromPaiseNumber(compLine?.total_paise ?? 0))}
                      </span>
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) =>
                              prev.filter((row) => row.key !== line.key)
                            )
                          }
                          className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-[2px] cursor-pointer"
                          aria-label="Remove line"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-4">
                      {!(line.return_to_stock && line.track_stock) && (
                        <div className="w-56">
                          <AccountingSelect
                            value={line.expense_account_id || ""}
                            onChange={(val) =>
                              setLines((prev) =>
                                prev.map((row) =>
                                  row.key === line.key
                                    ? { ...row, expense_account_id: val || null }
                                    : row
                                )
                              )
                            }
                            options={[
                              { value: "", label: "5150 Purchase Returns (default)" },
                              ...expenseAccounts.map((a) => ({
                                value: a.id,
                                label: `${a.code} ${a.name}`,
                              })),
                            ]}
                          />
                        </div>
                      )}
                      <label className="inline-flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={line.itc_eligible}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((row) =>
                                row.key === line.key
                                  ? { ...row, itc_eligible: e.target.checked }
                                  : row
                              )
                            )
                          }
                          className="rounded-[2px] border-[var(--border-subtle)] text-[#6B5B7B]"
                        />
                        <span>GST claimable (ITC)</span>
                      </label>
                      {line.track_stock && (
                        <label className="inline-flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={line.return_to_stock}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((row) =>
                                  row.key === line.key
                                    ? { ...row, return_to_stock: e.target.checked }
                                    : row
                                )
                              )
                            }
                            className="rounded-[2px] border-[var(--border-subtle)] text-[#6B5B7B]"
                          />
                          <span>Goods returned to vendor</span>
                        </label>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Discount & Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-3 border-t border-[var(--border-subtle)]">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                  Discount
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                  Discount Type
                </label>
                <AccountingSelect
                  value={discountType}
                  onChange={(val) => setDiscountType(val as "flat" | "percent")}
                  options={[
                    { value: "flat", label: "Flat (₹)" },
                    { value: "percent", label: "Percent (%)" },
                  ]}
                />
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
                className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
              />
            </div>
          </div>

          <div className="space-y-2 text-xs sm:pl-8">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Subtotal</span>
              <span className="font-mono">{formatINR(fromPaiseNumber(computed.subtotal_paise))}</span>
            </div>
            {computed.discount_paise > 0 && (
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Discount</span>
                <span className="font-mono">-{formatINR(fromPaiseNumber(computed.discount_paise))}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Taxable Total</span>
              <span className="font-mono">{formatINR(fromPaiseNumber(computed.taxable_paise))}</span>
            </div>
            {isInterState ? (
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">IGST</span>
                <span className="font-mono">{formatINR(fromPaiseNumber(computed.igst_paise))}</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">CGST</span>
                  <span className="font-mono">{formatINR(fromPaiseNumber(computed.cgst_paise))}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">SGST</span>
                  <span className="font-mono">{formatINR(fromPaiseNumber(computed.sgst_paise))}</span>
                </div>
              </>
            )}
            <div className="flex justify-between pt-2 border-t border-[var(--border-subtle)] text-sm font-bold text-[var(--text-main)]">
              <span>Total</span>
              <span className="font-mono">{formatINR(fromPaiseNumber(computed.total_paise))}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
          <Link
            href="/accounting/vendor-credits"
            className="px-4 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] min-h-[40px] inline-flex items-center"
          >
            Cancel
          </Link>
          {isEdit ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave("open")}
              className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 min-h-[40px]"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Save Changes</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave("draft")}
                className="px-4 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 min-h-[40px]"
              >
                <span>Save as Draft</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave("open")}
                className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 min-h-[40px]"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save & Open</span>
              </button>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
