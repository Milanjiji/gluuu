"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { formatINR, localTodayIso } from "@/components/accounting/format";
import { INDIAN_STATES, normalizeStateCode } from "@/lib/accounting/indian-states";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import { fromPaiseNumber } from "@/lib/accounting/money";

interface VendorOption {
  id: string;
  name: string;
  gstin: string | null;
}

interface ItemOption {
  id: string;
  name: string;
  purchase_price: number | null;
  sale_price: number;
  gst_rate: number;
  hsn_code: string | null;
  track_stock: boolean;
}

interface ExpenseAccountOption {
  id: string;
  code: string;
  name: string;
  system_key: string | null;
}

interface BillLineRow {
  key: string;
  item_id: string | null;
  expense_account_id: string | null;
  description: string;
  hsn_code: string;
  quantity: string;
  unit_price: string;
  gst_rate: "0" | "5" | "12" | "18" | "28";
  itc_eligible: boolean;
}

const GST_OPTIONS: { value: "0" | "5" | "12" | "18" | "28"; label: string }[] = [
  { value: "0", label: "0% GST" },
  { value: "5", label: "5% GST" },
  { value: "12", label: "12% GST" },
  { value: "18", label: "18% GST" },
  { value: "28", label: "28% GST" },
];

const DISCOUNT_OPTIONS: { value: "none" | "flat" | "percent"; label: string }[] = [
  { value: "none", label: "None" },
  { value: "flat", label: "Flat ₹" },
  { value: "percent", label: "Percent %" },
];

const STATE_OPTIONS = [
  { value: "", label: "Select state..." },
  ...INDIAN_STATES.map((s) => ({
    value: s.code,
    label: `${s.name} (${s.code})`,
  })),
];

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  if (!y || !m || !d) return baseIso;
  return localTodayIso(new Date(y, m - 1, d + days));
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

function makeBlankLine(idx: number, defaultExpAccId: string | null): BillLineRow {
  return {
    key: `brow_${idx}`,
    item_id: null,
    expense_account_id: defaultExpAccId,
    description: "",
    hsn_code: "",
    quantity: "1",
    unit_price: "0",
    gst_rate: "18",
    itc_eligible: true,
  };
}

export function BillEditor({ billId }: { billId?: string }) {
  const isEdit = Boolean(billId);
  const router = useRouter();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [itemsCatalog, setItemsCatalog] = useState<ItemOption[]>([]);
  const [expenseAccounts, setExpenseAccounts] = useState<ExpenseAccountOption[]>([]);
  const [defaultExpenseAccId, setDefaultExpenseAccId] = useState<string | null>(null);
  const [businessState, setBusinessState] = useState<string | null>(null);

  const [contactId, setContactId] = useState("");
  const [billNumber, setBillNumber] = useState("");
  const [billDate, setBillDate] = useState(() => localTodayIso());
  const [dueDate, setDueDate] = useState(() => addDaysIso(localTodayIso(), 15));
  const [placeOfSupply, setPlaceOfSupply] = useState("");
  const [isInterState, setIsInterState] = useState(false);
  const [manualInterStateOverride, setManualInterStateOverride] = useState(false);
  const [discountType, setDiscountType] = useState<"none" | "flat" | "percent">("none");
  const [discountVal, setDiscountVal] = useState("0");
  const [notes, setNotes] = useState("");
  const [rows, setRows] = useState<BillLineRow[]>([makeBlankLine(1, null)]);

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;

    const reqs: Promise<Response>[] = [
      fetch("/api/accounting/contacts?type=vendor,both&active=true&limit=100", { signal }),
      fetch("/api/accounting/items?active=true&limit=100", { signal }),
      fetch("/api/accounting/accounts?type=expense&active=true", { signal }),
      fetch("/api/accounting/settings", { signal }),
    ];
    if (billId) {
      reqs.push(fetch(`/api/accounting/bills/${billId}`, { signal }));
    }

    Promise.all(reqs)
      .then(async (responses) => {
        if (responses.some((r) => r.status === 401)) {
          router.push("/login?callbackUrl=/accounting/bills");
          return;
        }
        const [vData, iData, aData, sData, bData] = await Promise.all(
          responses.map((r) => r.json())
        );

        setVendors(vData?.success ? vData.contacts || [] : []);
        setItemsCatalog(iData?.success ? iData.items || [] : []);
        const expAccs = (aData?.success ? aData.accounts || [] : []) as ExpenseAccountOption[];
        setExpenseAccounts(expAccs);
        const purchasesAcc = expAccs.find((a) => a.system_key === "purchases") || expAccs[0];
        const defAccId = purchasesAcc?.id ?? null;
        setDefaultExpenseAccId(defAccId);

        const bizState = normalizeStateCode(sData?.settings?.business_state) || null;
        setBusinessState(bizState);

        if (!billId) {
          const today = localTodayIso();
          setBillDate(today);
          const termsDays = Number(sData?.settings?.default_payment_terms_days ?? 15);
          setDueDate(addDaysIso(today, termsDays));
          if (bizState) {
            setPlaceOfSupply(bizState);
            setIsInterState(false);
          }
          setRows([makeBlankLine(1, defAccId)]);
        } else if (bData?.success && bData.bill) {
          const b = bData.bill;
          setContactId(b.contact_id || "");
          setBillNumber(b.bill_number || "");
          setBillDate(b.bill_date || localTodayIso());
          setDueDate(b.due_date || "");
          setPlaceOfSupply(b.place_of_supply || "");
          setIsInterState(Boolean(b.is_inter_state));
          setManualInterStateOverride(true);
          if (b.discount > 0) {
            setDiscountType(b.discount_type === "percent" ? "percent" : "flat");
            setDiscountVal(String(b.discount));
          }
          setNotes(b.notes || "");
          const loadedRows: BillLineRow[] = (bData.items || []).map(
            (
              line: {
                item_id: string | null;
                expense_account_id: string | null;
                description: string;
                hsn_code: string | null;
                quantity: number;
                unit_price: number;
                gst_rate: number;
                itc_eligible: boolean;
              },
              idx: number
            ) => ({
              key: `brow_${idx + 1}`,
              item_id: line.item_id,
              expense_account_id: line.expense_account_id || defAccId,
              description: line.description || "",
              hsn_code: line.hsn_code || "",
              quantity: String(line.quantity ?? 1),
              unit_price: String(line.unit_price ?? 0),
              gst_rate: normalizeGstRate(Number(line.gst_rate ?? 18)),
              itc_eligible: Boolean(line.itc_eligible ?? true),
            })
          );
          setRows(loadedRows.length > 0 ? loadedRows : [makeBlankLine(1, defAccId)]);
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        toast.show({ title: "Failed to load bill editor", variant: "error" });
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [billId, router, toast]);

  const computedTotals = useMemo(() => {
    try {
      const c = computeInvoicePaise({
        items: rows.map((r) => ({
          item_id: r.item_id,
          description: r.description || "Item",
          quantity: Number(r.quantity) > 0 ? Number(r.quantity) : 0.001,
          unit_price: Number(r.unit_price) >= 0 ? Number(r.unit_price) : 0,
          gst_rate: Number(r.gst_rate),
          hsn_code: r.hsn_code || null,
        })),
        discount: discountType === "none" ? 0 : Number(discountVal) || 0,
        discount_type: discountType === "percent" ? "percent" : "flat",
        is_inter_state: isInterState,
      });
      return {
        subtotal: fromPaiseNumber(c.subtotal_paise),
        discountAmount: fromPaiseNumber(c.discount_paise),
        cgst: fromPaiseNumber(c.cgst_paise),
        sgst: fromPaiseNumber(c.sgst_paise),
        igst: fromPaiseNumber(c.igst_paise),
        total: fromPaiseNumber(c.total_paise),
        items: c.items,
      };
    } catch {
      return {
        subtotal: 0,
        discountAmount: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        total: 0,
        items: [],
      };
    }
  }, [rows, discountType, discountVal, isInterState]);

  const vendorOptions = useMemo(
    () => [
      { value: "", label: "Select vendor..." },
      ...vendors.map((v) => ({ value: v.id, label: v.name })),
    ],
    [vendors]
  );

  const itemOptions = useMemo(
    () => [
      { value: "", label: "Custom / Expense line" },
      ...itemsCatalog.map((it) => ({
        value: it.id,
        label: `${it.name}${it.track_stock ? " (Stock)" : ""}`,
      })),
    ],
    [itemsCatalog]
  );

  const expenseAccOptions = useMemo(
    () =>
      expenseAccounts.map((a) => ({
        value: a.id,
        label: `${a.code} — ${a.name}`,
      })),
    [expenseAccounts]
  );

  const updateRow = (key: string, patch: Partial<BillLineRow>) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const handleSelectItem = (key: string, nextItemId: string) => {
    if (!nextItemId) {
      updateRow(key, {
        item_id: null,
        expense_account_id: defaultExpenseAccId,
      });
      return;
    }
    const found = itemsCatalog.find((i) => i.id === nextItemId);
    if (!found) return;
    updateRow(key, {
      item_id: found.id,
      description: found.name,
      hsn_code: found.hsn_code || "",
      unit_price: String(found.purchase_price ?? found.sale_price ?? 0),
      gst_rate: normalizeGstRate(found.gst_rate),
      expense_account_id: found.track_stock ? null : defaultExpenseAccId,
    });
  };

  const handleSave = async (targetStatus: "draft" | "open") => {
    if (saving) return;
    if (!contactId) {
      toast.show({ title: "Please select a vendor", variant: "error" });
      return;
    }
    if (!billNumber.trim()) {
      toast.show({ title: "Please enter the vendor's bill number", variant: "error" });
      return;
    }
    if (rows.some((r) => !r.description.trim() || !(Number(r.quantity) > 0))) {
      toast.show({ title: "Each line needs a description and quantity > 0", variant: "error" });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        contact_id: contactId,
        bill_number: billNumber.trim(),
        ...(isEdit ? {} : { status: targetStatus }),
        bill_date: billDate,
        due_date: dueDate || null,
        place_of_supply: placeOfSupply || null,
        is_inter_state: isInterState,
        discount: discountType === "none" ? 0 : Number(discountVal) || 0,
        discount_type: discountType === "percent" ? "percent" : "flat",
        notes: notes.trim() || null,
        items: rows.map((r) => {
          const itemObj = r.item_id
            ? itemsCatalog.find((i) => i.id === r.item_id)
            : undefined;
          const isTracked = Boolean(itemObj?.track_stock);
          return {
            item_id: r.item_id || null,
            expense_account_id: isTracked ? null : r.expense_account_id || defaultExpenseAccId,
            description: r.description.trim(),
            hsn_code: r.hsn_code.trim() || null,
            quantity: Number(r.quantity),
            unit_price: Number(r.unit_price) || 0,
            gst_rate: Number(r.gst_rate),
            itc_eligible: r.itc_eligible,
          };
        }),
      };

      const res = await fetch(
        isEdit ? `/api/accounting/bills/${billId}` : "/api/accounting/bills",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to save bill", variant: "error" });
        setSaving(false);
        return;
      }
      toast.show({
        title: isEdit ? "Bill updated" : `Bill ${data.bill.bill_number} saved`,
        variant: "success",
      });
      router.push(`/accounting/bills/${data.bill.id}`);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#6B5B7B] mx-auto mb-2" />
        <p className="text-xs text-[var(--text-muted)]">Loading bill editor...</p>
      </main>
    );
  }

  return (
    <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/accounting/bills"
            className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] min-h-[40px] min-w-[40px] flex items-center justify-center"
            aria-label="Back to bills"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[var(--text-main)]">
              {isEdit ? "Edit Purchase Bill" : "New Purchase Bill"}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Enter vendor details, line items, and input GST eligibility.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!isEdit && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave("draft")}
              className="px-3.5 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-main)] cursor-pointer disabled:opacity-50 min-h-[40px]"
            >
              Save as Draft
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave("open")}
            className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs cursor-pointer disabled:opacity-50 min-h-[40px]"
          >
            {saving ? "Saving..." : isEdit ? "Save Changes" : "Save & Open"}
          </button>
        </div>
      </div>

      {/* Header Fields */}
      <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[var(--text-main)]">
            Vendor *
          </label>
          <AccountingSelect
            ariaLabel="Vendor"
            value={contactId}
            onChange={setContactId}
            options={vendorOptions}
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[var(--text-main)]">
            Vendor Bill Number *
          </label>
          <input
            type="text"
            value={billNumber}
            onChange={(e) => setBillNumber(e.target.value)}
            placeholder="e.g. SUP-2026-041"
            className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[40px]"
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
              if (!manualInterStateOverride && businessState && val) {
                setIsInterState(val !== businessState);
              }
            }}
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[var(--text-main)]">
            Bill Date
          </label>
          <input
            type="date"
            value={billDate}
            onChange={(e) => setBillDate(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[40px]"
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
            className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[40px]"
          />
        </div>

        <div className="flex items-end pb-1">
          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
            <input
              type="checkbox"
              checked={isInterState}
              onChange={(e) => {
                setManualInterStateOverride(true);
                setIsInterState(e.target.checked);
              }}
            />
            <span>Inter-state (IGST)</span>
          </label>
        </div>
      </section>

      {/* Lines */}
      <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Bill Lines
          </h2>
          <button
            type="button"
            onClick={() =>
              setRows((prev) => [
                ...prev,
                makeBlankLine(Date.now(), defaultExpenseAccId),
              ])
            }
            className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Line</span>
          </button>
        </div>

        <div className="space-y-4">
          {rows.map((row, idx) => {
            const matchedItem = row.item_id
              ? itemsCatalog.find((i) => i.id === row.item_id)
              : undefined;
            const isTrackedStock = Boolean(matchedItem?.track_stock);
            const lineComputed = computedTotals.items[idx];

            return (
              <div
                key={row.key}
                className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <AccountingSelect
                    ariaLabel="Item"
                    value={row.item_id || ""}
                    onChange={(val) => handleSelectItem(row.key, val)}
                    options={itemOptions}
                  />
                  {!isTrackedStock ? (
                    <AccountingSelect
                      ariaLabel="Expense account"
                      value={row.expense_account_id || ""}
                      onChange={(val) => updateRow(row.key, { expense_account_id: val })}
                      options={expenseAccOptions}
                    />
                  ) : (
                    <div className="px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[#6B5B7B] flex items-center">
                      Posts to Inventory (Stock In)
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={row.description}
                      onChange={(e) => updateRow(row.key, { description: e.target.value })}
                      placeholder="Description *"
                      className="flex-1 min-w-0 px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                    />
                    <button
                      type="button"
                      disabled={rows.length <= 1}
                      onClick={() =>
                        setRows((prev) => prev.filter((r) => r.key !== row.key))
                      }
                      className="p-2 rounded-[2px] bg-rose-600/10 text-rose-600 border border-rose-600/20 disabled:opacity-30 cursor-pointer"
                      title="Remove line"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
                  <div className="space-y-1">
                    <label className="block text-[11px] text-[var(--text-muted)]">
                      HSN
                    </label>
                    <input
                      type="text"
                      value={row.hsn_code}
                      onChange={(e) => updateRow(row.key, { hsn_code: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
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
                      onChange={(e) => updateRow(row.key, { quantity: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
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
                      onChange={(e) => updateRow(row.key, { unit_price: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] text-[var(--text-muted)]">
                      GST %
                    </label>
                    <AccountingSelect
                      ariaLabel="Line GST rate"
                      value={row.gst_rate}
                      onChange={(val) => updateRow(row.key, { gst_rate: val })}
                      options={GST_OPTIONS}
                    />
                  </div>
                  <div className="pb-1.5">
                    <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-main)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={row.itc_eligible}
                        onChange={(e) =>
                          updateRow(row.key, { itc_eligible: e.target.checked })
                        }
                      />
                      <span>GST claimable</span>
                    </label>
                  </div>
                  <div className="text-right font-mono text-xs font-semibold text-[var(--text-main)] pb-1.5">
                    {formatINR(Number(lineComputed?.line_total ?? 0))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Discount, Notes & Totals */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Discount
              </label>
              <AccountingSelect
                ariaLabel="Discount type"
                value={discountType}
                onChange={setDiscountType}
                options={DISCOUNT_OPTIONS}
              />
            </div>
            {discountType !== "none" && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Value
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={discountVal}
                  onChange={(e) => setDiscountVal(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] min-h-[40px]"
                />
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes..."
              className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            />
          </div>
        </div>

        <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5 text-xs">
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Subtotal</span>
            <span className="font-mono">{formatINR(computedTotals.subtotal)}</span>
          </div>
          {computedTotals.discountAmount > 0 && (
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Discount</span>
              <span className="font-mono">-{formatINR(computedTotals.discountAmount)}</span>
            </div>
          )}
          {isInterState ? (
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">IGST</span>
              <span className="font-mono">{formatINR(computedTotals.igst)}</span>
            </div>
          ) : (
            <>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">CGST</span>
                <span className="font-mono">{formatINR(computedTotals.cgst)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">SGST</span>
                <span className="font-mono">{formatINR(computedTotals.sgst)}</span>
              </div>
            </>
          )}
          <div className="flex justify-between pt-3 border-t border-[var(--border-subtle)] text-base font-bold">
            <span>Grand Total</span>
            <span className="font-mono">{formatINR(computedTotals.total)}</span>
          </div>
        </div>
      </section>
    </main>
  );
}
