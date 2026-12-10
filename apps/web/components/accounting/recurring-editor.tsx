"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Save, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { formatINR, formatIsoDate } from "@/components/accounting/format";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import { INDIAN_STATES } from "@/lib/accounting/indian-states";
import { fromPaiseNumber } from "@/lib/accounting/money";
import { getLocalTodayIso } from "@/lib/accounting/estimates";
import {
  PAYMENT_METHOD_OPTIONS,
  type PaymentMethod,
} from "@/components/accounting/payment-modal";

interface ContactOption {
  id: string;
  name: string;
  type: "customer" | "vendor" | "both";
  is_active: boolean;
}

interface ItemOption {
  id: string;
  name: string;
  hsn_code: string | null;
  sale_price: number;
  gst_rate: number;
  is_active: boolean;
}

interface AccountOption {
  id: string;
  code: string;
  name: string;
  type: string;
  is_active: boolean;
}

interface LineState {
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

export function RecurringEditor({
  profileId,
  fromInvoiceId,
  fromExpenseId,
}: {
  profileId?: string;
  fromInvoiceId?: string;
  fromExpenseId?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const isEdit = Boolean(profileId);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [items, setItems] = useState<ItemOption[]>([]);
  const [expenseAccounts, setExpenseAccounts] = useState<AccountOption[]>([]);

  const [kind, setKind] = useState<"invoice" | "expense">("invoice");
  const [name, setName] = useState("");
  const [frequencyUnit, setFrequencyUnit] = useState<"day" | "week" | "month" | "year">("month");
  const [frequencyInterval, setFrequencyInterval] = useState("1");
  const [startDate, setStartDate] = useState(() => getLocalTodayIso());
  const [endMode, setEndMode] = useState<"never" | "on_date" | "after_n">("never");
  const [endDate, setEndDate] = useState("");
  const [maxOccurrences, setMaxOccurrences] = useState("12");
  const [previewDates, setPreviewDates] = useState<string[]>([]);

  // Invoice template fields
  const [customerId, setCustomerId] = useState("");
  const [dueDays, setDueDays] = useState("15");
  const [createStatus, setCreateStatus] = useState<"draft" | "sent">("draft");
  const [placeOfSupply, setPlaceOfSupply] = useState("");
  const [isInterState, setIsInterState] = useState(false);
  const [discount, setDiscount] = useState("0");
  const [discountType, setDiscountType] = useState<"flat" | "percent">("flat");
  const [terms, setTerms] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<LineState[]>([
    {
      key: "l-0",
      item_id: "",
      description: "",
      hsn_code: "",
      quantity: "1",
      unit_price: "0",
      gst_rate: "18",
    },
  ]);

  // Expense template fields
  const [expenseAccountId, setExpenseAccountId] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [expAmount, setExpAmount] = useState("0");
  const [expGstAmount, setExpGstAmount] = useState("0");
  const [expInterState, setExpInterState] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("bank_transfer");
  const [expNotes, setExpNotes] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [cRes, iRes, aRes] = await Promise.all([
          fetch("/api/accounting/contacts?limit=500"),
          fetch("/api/accounting/items?limit=500"),
          fetch("/api/accounting/accounts?type=expense&active=true"),
        ]);
        if (!active) return;
        if (cRes.status === 401 || iRes.status === 401 || aRes.status === 401) {
          router.push("/login");
          return;
        }
        const cJson = (await cRes.json()) as { contacts?: ContactOption[] };
        const iJson = (await iRes.json()) as { items?: ItemOption[] };
        const aJson = (await aRes.json()) as { accounts?: AccountOption[] };

        setContacts((cJson.contacts || []).filter((c) => c.is_active !== false));
        setItems((iJson.items || []).filter((it) => it.is_active !== false));
        const expAccs = (aJson.accounts || []).filter((a) => a.type === "expense" && a.is_active);
        setExpenseAccounts(expAccs);
        if (expAccs[0]) setExpenseAccountId(expAccs[0].id);

        if (profileId) {
          const pRes = await fetch(`/api/accounting/recurring/${profileId}`);
          const pJson = (await pRes.json()) as {
            success?: boolean;
            profile?: {
              kind: "invoice" | "expense";
              name: string;
              frequency_unit: "day" | "week" | "month" | "year";
              frequency_interval: number;
              start_date: string;
              end_date: string | null;
              max_occurrences: number | null;
              payload: Record<string, unknown>;
            };
            error?: string;
          };
          if (!pRes.ok || !pJson.success || !pJson.profile) {
            toast.show({ title: pJson.error || "Profile not found", variant: "error" });
            router.push("/accounting/recurring");
            return;
          }
          const p = pJson.profile;
          setKind(p.kind);
          setName(p.name);
          setFrequencyUnit(p.frequency_unit);
          setFrequencyInterval(String(p.frequency_interval));
          setStartDate(p.start_date.slice(0, 10));
          if (p.end_date) {
            setEndMode("on_date");
            setEndDate(p.end_date.slice(0, 10));
          } else if (p.max_occurrences) {
            setEndMode("after_n");
            setMaxOccurrences(String(p.max_occurrences));
          }
          const pl = p.payload;
          if (p.kind === "invoice") {
            setCustomerId(String(pl.contact_id || ""));
            setDueDays(String(pl.due_days ?? 15));
            setCreateStatus((pl.create_status as "draft" | "sent") || "draft");
            setPlaceOfSupply(String(pl.place_of_supply || ""));
            setIsInterState(Boolean(pl.is_inter_state));
            setDiscount(String(pl.discount ?? 0));
            setDiscountType((pl.discount_type as "flat" | "percent") || "flat");
            setTerms(String(pl.terms || ""));
            setNotes(String(pl.notes || ""));
            const plLines = (pl.lines as Array<Record<string, unknown>>) || [];
            if (plLines.length > 0) {
              setLines(
                plLines.map((l, idx) => ({
                  key: `l-${idx}`,
                  item_id: String(l.item_id || ""),
                  description: String(l.description || ""),
                  hsn_code: String(l.hsn_code || ""),
                  quantity: String(l.quantity ?? 1),
                  unit_price: String(l.unit_price ?? 0),
                  gst_rate: String(l.gst_rate ?? 0),
                }))
              );
            }
          } else {
            setExpenseAccountId(String(pl.expense_account_id || ""));
            setVendorId(String(pl.vendor_id || ""));
            setExpAmount(String(pl.amount ?? 0));
            setExpGstAmount(String(pl.gst_amount ?? 0));
            setExpInterState(Boolean(pl.is_inter_state));
            setPaymentMethod((pl.payment_method as PaymentMethod) || "bank_transfer");
            setExpNotes(String(pl.notes || ""));
          }
        } else if (fromInvoiceId) {
          const preRes = await fetch(`/api/accounting/recurring/from-invoice/${fromInvoiceId}`, {
            method: "POST",
          });
          const preJson = (await preRes.json()) as {
            success?: boolean;
            prefill?: {
              name: string;
              start_date: string;
              payload: Record<string, unknown>;
            };
          };
          if (preRes.ok && preJson.success && preJson.prefill) {
            setKind("invoice");
            setName(preJson.prefill.name);
            setStartDate(preJson.prefill.start_date);
            const pl = preJson.prefill.payload;
            setCustomerId(String(pl.contact_id || ""));
            setDueDays(String(pl.due_days ?? 15));
            setPlaceOfSupply(String(pl.place_of_supply || ""));
            setIsInterState(Boolean(pl.is_inter_state));
            setDiscount(String(pl.discount ?? 0));
            setDiscountType((pl.discount_type as "flat" | "percent") || "flat");
            setTerms(String(pl.terms || ""));
            setNotes(String(pl.notes || ""));
            const plLines = (pl.lines as Array<Record<string, unknown>>) || [];
            if (plLines.length > 0) {
              setLines(
                plLines.map((l, idx) => ({
                  key: `l-${idx}`,
                  item_id: String(l.item_id || ""),
                  description: String(l.description || ""),
                  hsn_code: String(l.hsn_code || ""),
                  quantity: String(l.quantity ?? 1),
                  unit_price: String(l.unit_price ?? 0),
                  gst_rate: String(l.gst_rate ?? 0),
                }))
              );
            }
          }
        } else if (fromExpenseId) {
          const preRes = await fetch(`/api/accounting/recurring/from-expense/${fromExpenseId}`, {
            method: "POST",
          });
          const preJson = (await preRes.json()) as {
            success?: boolean;
            prefill?: {
              name: string;
              start_date: string;
              payload: Record<string, unknown>;
            };
          };
          if (preRes.ok && preJson.success && preJson.prefill) {
            setKind("expense");
            setName(preJson.prefill.name);
            setStartDate(preJson.prefill.start_date);
            const pl = preJson.prefill.payload;
            setExpenseAccountId(String(pl.expense_account_id || ""));
            setVendorId(String(pl.vendor_id || ""));
            setExpAmount(String(pl.amount ?? 0));
            setExpGstAmount(String(pl.gst_amount ?? 0));
            setExpInterState(Boolean(pl.is_inter_state));
            setPaymentMethod((pl.payment_method as PaymentMethod) || "bank_transfer");
            setExpNotes(String(pl.notes || ""));
          }
        }
      } catch {
        if (active) toast.show({ title: "Unable to load editor", variant: "error" });
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [profileId, fromInvoiceId, fromExpenseId, router, toast]);

  useEffect(() => {
    let active = true;
    const intervalNum = Math.max(1, Math.min(366, Number(frequencyInterval) || 1));
    if (!startDate) return;
    async function loadPreview() {
      try {
        const res = await fetch("/api/accounting/recurring/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            start_date: startDate,
            frequency_unit: frequencyUnit,
            frequency_interval: intervalNum,
            end_date: endMode === "on_date" && endDate ? endDate : null,
            max_occurrences:
              endMode === "after_n" && Number(maxOccurrences) > 0
                ? Number(maxOccurrences)
                : null,
          }),
        });
        const data = (await res.json()) as { success?: boolean; dates?: string[] };
        if (active && res.ok && data.success && data.dates) {
          setPreviewDates(data.dates);
        }
      } catch {
        // ignore preview fetch errors
      }
    }
    void loadPreview();
    return () => {
      active = false;
    };
  }, [startDate, frequencyUnit, frequencyInterval, endMode, endDate, maxOccurrences]);

  const computedInvoice = useMemo(() => {
    return computeInvoicePaise({
      items: lines.map((l) => ({
        item_id: l.item_id || null,
        description: l.description || "Item",
        hsn_code: l.hsn_code || null,
        quantity: Math.max(0.001, Number(l.quantity) || 0),
        unit_price: Math.max(0, Number(l.unit_price) || 0),
        gst_rate: Math.max(0, Math.min(100, Number(l.gst_rate) || 0)),
      })),
      discount: Math.max(0, Number(discount) || 0),
      discount_type: discountType,
      is_inter_state: isInterState,
    });
  }, [lines, discount, discountType, isInterState]);

  const handleSave = async () => {
    if (!name.trim()) {
      toast.show({ title: "Profile name is required", variant: "error" });
      return;
    }

    const payload =
      kind === "invoice"
        ? {
            contact_id: customerId,
            due_days: Number(dueDays) || 0,
            create_status: createStatus,
            place_of_supply: placeOfSupply.trim() || null,
            is_inter_state: isInterState,
            discount: Number(discount) || 0,
            discount_type: discountType,
            terms: terms.trim() || null,
            notes: notes.trim() || null,
            lines: lines.map((l) => ({
              item_id: l.item_id || null,
              description: l.description.trim(),
              hsn_code: l.hsn_code.trim() || null,
              quantity: Number(l.quantity),
              unit_price: Number(l.unit_price) || 0,
              gst_rate: Number(l.gst_rate) || 0,
            })),
          }
        : {
            expense_account_id: expenseAccountId,
            vendor_id: vendorId || null,
            amount: Number(expAmount) || 0,
            gst_amount: Number(expGstAmount) || 0,
            is_inter_state: expInterState,
            payment_method: paymentMethod,
            notes: expNotes.trim() || null,
          };

    setSaving(true);
    try {
      const body = {
        ...(isEdit ? {} : { kind }),
        name: name.trim(),
        frequency_unit: frequencyUnit,
        frequency_interval: Number(frequencyInterval) || 1,
        start_date: startDate,
        end_date: endMode === "on_date" && endDate ? endDate : null,
        max_occurrences:
          endMode === "after_n" && Number(maxOccurrences) > 0
            ? Number(maxOccurrences)
            : null,
        payload,
      };
      const res = await fetch(
        isEdit ? `/api/accounting/recurring/${profileId}` : "/api/accounting/recurring",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      );
      const data = (await res.json()) as {
        success?: boolean;
        profile?: { id: string };
        error?: string;
      };
      if (!res.ok || !data.success || !data.profile) {
        toast.show({ title: data.error || "Failed to save profile", variant: "error" });
        setSaving(false);
        return;
      }
      toast.show({
        title: isEdit ? "Recurring profile updated" : "Recurring profile created",
        variant: "success",
      });
      router.push(`/accounting/recurring/${data.profile.id}`);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="p-8 text-center text-xs text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[2px] bg-[var(--bg-surface)]">
          Loading recurring editor...
        </div>
      </main>
    );
  }

  const customers = contacts.filter((c) => c.type === "customer" || c.type === "both");
  const vendors = contacts.filter((c) => c.type === "vendor" || c.type === "both");

  return (
    <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Link
            href={isEdit ? `/accounting/recurring/${profileId}` : "/accounting/recurring"}
            className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <h1 className="text-lg font-semibold text-[var(--text-main)]">
            {isEdit ? "Edit Recurring Profile" : "New Recurring Profile"}
          </h1>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 min-h-[40px]"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? "Saving..." : "Save Profile"}</span>
        </button>
      </div>

      {/* Schedule Settings */}
      <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Profile Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Monthly Retainer"
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Kind
            </label>
            <div className={isEdit ? "opacity-60 pointer-events-none" : ""}>
              <AccountingSelect
                ariaLabel="Profile kind"
                value={kind}
                options={[
                  { value: "invoice", label: "Recurring Invoice" },
                  { value: "expense", label: "Recurring Expense" },
                ]}
                onChange={(v) => setKind(v as "invoice" | "expense")}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Start Date *
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Repeat Every
            </label>
            <input
              type="number"
              min={1}
              max={366}
              value={frequencyInterval}
              onChange={(e) => setFrequencyInterval(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Unit
            </label>
            <AccountingSelect
              ariaLabel="Frequency unit"
              value={frequencyUnit}
              options={[
                { value: "day", label: "Day(s)" },
                { value: "week", label: "Week(s)" },
                { value: "month", label: "Month(s)" },
                { value: "year", label: "Year(s)" },
              ]}
              onChange={(v) =>
                setFrequencyUnit(v as "day" | "week" | "month" | "year")
              }
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Ends
            </label>
            <AccountingSelect
              ariaLabel="End condition"
              value={endMode}
              options={[
                { value: "never", label: "Never" },
                { value: "on_date", label: "On a date" },
                { value: "after_n", label: "After N occurrences" },
              ]}
              onChange={(v) =>
                setEndMode(v as "never" | "on_date" | "after_n")
              }
            />
          </div>
          {endMode === "on_date" && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
              />
            </div>
          )}
          {endMode === "after_n" && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Max Occurrences
              </label>
              <input
                type="number"
                min={1}
                value={maxOccurrences}
                onChange={(e) => setMaxOccurrences(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
              />
            </div>
          )}
        </div>

        {previewDates.length > 0 && (
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              Next {previewDates.length} scheduled dates:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {previewDates.map((d) => (
                <span
                  key={d}
                  className="px-2 py-0.5 text-[11px] font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)]"
                >
                  {formatIsoDate(d)}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Template Section */}
      {kind === "invoice" ? (
        <div className="space-y-4">
          <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Customer *
                </label>
                <AccountingSelect
                  ariaLabel="Customer"
                  value={customerId}
                  options={[
                    { value: "", label: "Select customer..." },
                    ...customers.map((c) => ({ value: c.id, label: c.name })),
                  ]}
                  onChange={setCustomerId}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Due in (days)
                </label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={dueDays}
                  onChange={(e) => setDueDays(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Create As
                </label>
                <AccountingSelect
                  ariaLabel="Create status"
                  value={createStatus}
                  options={[
                    { value: "draft", label: "Draft" },
                    { value: "sent", label: "Create & Send" },
                  ]}
                  onChange={(v) => setCreateStatus(v as "draft" | "sent")}
                />
                {createStatus === "sent" && (
                  <p className="text-[11px] text-amber-600">
                    Sent invoices post to the books immediately.
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Place of Supply
                </label>
                <AccountingSelect
                  ariaLabel="Place of supply"
                  value={placeOfSupply}
                  options={STATE_OPTIONS}
                  onChange={setPlaceOfSupply}
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
              <input
                type="checkbox"
                checked={isInterState}
                onChange={(e) => setIsInterState(e.target.checked)}
                className="rounded-[2px]"
              />
              <span>Inter-state (IGST)</span>
            </label>
          </div>

          <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between bg-[var(--bg-elevated)]">
              <span className="text-xs font-semibold text-[var(--text-main)]">
                Frozen Invoice Lines
              </span>
              <button
                type="button"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    {
                      key: `l-${Date.now()}`,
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
                const cLine = computedInvoice.items[idx];
                return (
                  <div key={line.key} className="p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-3">
                      <AccountingSelect
                        ariaLabel="Item"
                        value={line.item_id}
                        options={[
                          { value: "", label: "Free text line" },
                          ...items.map((it) => ({ value: it.id, label: it.name })),
                        ]}
                        onChange={(val) => {
                          const found = items.find((it) => it.id === val);
                          setLines((prev) =>
                            prev.map((l, i) =>
                              i !== idx
                                ? l
                                : found
                                  ? {
                                      ...l,
                                      item_id: found.id,
                                      description: found.name,
                                      hsn_code: found.hsn_code || "",
                                      unit_price: String(found.sale_price),
                                      gst_rate: String(found.gst_rate),
                                    }
                                  : { ...l, item_id: "" }
                            )
                          );
                        }}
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
                        className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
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
                        className="w-full px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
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
                        className="w-full px-2 py-1.5 text-xs font-mono text-right rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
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
                        className="w-full px-2 py-1.5 text-xs font-mono text-right rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                    </div>
                    <div className="sm:col-span-1">
                      <AccountingSelect
                        ariaLabel="GST rate"
                        value={line.gst_rate}
                        options={GST_OPTIONS}
                        onChange={(val) =>
                          setLines((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, gst_rate: val } : l))
                          )
                        }
                      />
                    </div>
                    <div className="sm:col-span-1 flex items-center justify-end gap-1">
                      <span className="text-xs font-mono">
                        {formatINR(cLine ? fromPaiseNumber(cLine.total_paise) : 0)}
                      </span>
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
              <textarea
                rows={2}
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                placeholder="Terms & conditions"
                className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notes"
                className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            </div>
            <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2 text-xs font-mono">
              <div className="flex justify-between items-center pb-2 border-b border-[var(--border-subtle)]">
                <span className="text-[var(--text-muted)]">Discount</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-20 px-2 py-1 text-right rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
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
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Taxable</span>
                <span>{formatINR(fromPaiseNumber(computedInvoice.taxable_paise))}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Tax</span>
                <span>{formatINR(fromPaiseNumber(computedInvoice.tax_total_paise))}</span>
              </div>
              <div className="flex justify-between text-sm font-semibold pt-2 border-t border-[var(--border-subtle)]">
                <span>Generated Invoice Total</span>
                <span>{formatINR(fromPaiseNumber(computedInvoice.total_paise))}</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Expense Account *
              </label>
              <AccountingSelect
                ariaLabel="Expense account"
                value={expenseAccountId}
                options={expenseAccounts.map((a) => ({
                  value: a.id,
                  label: `${a.code} — ${a.name}`,
                }))}
                onChange={setExpenseAccountId}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Vendor (optional)
              </label>
              <AccountingSelect
                ariaLabel="Vendor"
                value={vendorId}
                options={[
                  { value: "", label: "No vendor" },
                  ...vendors.map((v) => ({ value: v.id, label: v.name })),
                ]}
                onChange={setVendorId}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Payment Method
              </label>
              <AccountingSelect
                ariaLabel="Payment method"
                value={paymentMethod}
                options={PAYMENT_METHOD_OPTIONS}
                onChange={(v) => setPaymentMethod(v as PaymentMethod)}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Amount before GST *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                GST Amount
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={expGstAmount}
                onChange={(e) => setExpGstAmount(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={expInterState}
                  onChange={(e) => setExpInterState(e.target.checked)}
                  className="rounded-[2px]"
                />
                <span>Inter-state (IGST)</span>
              </label>
            </div>
          </div>
          <textarea
            rows={2}
            value={expNotes}
            onChange={(e) => setExpNotes(e.target.value)}
            placeholder="Notes"
            className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          />
        </div>
      )}
    </main>
  );
}
