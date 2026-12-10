"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Check,
  ChevronDown,
  Edit3,
  Loader2,
  Plus,
  Receipt,
  Repeat,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import {
  AccountingSelect,
  DeleteConfirmModal,
  type SelectOption,
} from "@/components/accounting/accounting-ui";
import { formatINR, formatIsoDate } from "@/components/accounting/format";
import {
  PAYMENT_METHOD_OPTIONS,
  type PaymentMethod,
} from "@/components/accounting/payment-modal";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";

interface ExpenseAccountOption {
  id: string;
  code: string;
  name: string;
  system_key: string | null;
}

interface ExpenseRecord {
  id: string;
  vendor_id: string | null;
  vendor_name: string | null;
  expense_account_id: string;
  expense_account_name: string | null;
  expense_account_code: string | null;
  recurring_profile_id?: string | null;
  recurring_profile_name?: string | null;
  amount: number;
  gst_amount: number;
  is_inter_state: boolean;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  expense_date: string;
  payment_method: PaymentMethod;
  notes: string | null;
}

interface VendorOption {
  id: string;
  name: string;
  type: "customer" | "vendor" | "both";
}

interface PaginationState {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function ExpensesManager() {
  const router = useRouter();
  const toast = useToast();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canEdit = role === "owner" || role === "accountant";
  const canDelete = role === "owner";

  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [expenseAccounts, setExpenseAccounts] = useState<ExpenseAccountOption[]>([]);
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [accountFilter, setAccountFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationState>({
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 1,
  });

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [vendorId, setVendorId] = useState("");
  const [expenseAccountId, setExpenseAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [gstAmount, setGstAmount] = useState("0");
  const [isInterState, setIsInterState] = useState(false);
  const [expenseDate, setExpenseDate] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [bankAccountId, setBankAccountId] = useState<string>("");
  const [cashBankAccounts, setCashBankAccounts] = useState<
    Array<{ id: string; code: string; name: string; subtype: string | null }>
  >([]);
  const [notes, setNotes] = useState("");

  const [vendorOpen, setVendorOpen] = useState(false);
  const [vendorSearch, setVendorSearch] = useState("");
  const vendorRef = useRef<HTMLDivElement>(null);

  const [amountError, setAmountError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ExpenseRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const defaultExpenseAccountId = useMemo(() => {
    const other = expenseAccounts.find((a) => a.system_key === "expense_other");
    return other?.id || expenseAccounts[0]?.id || "";
  }, [expenseAccounts]);

  const reloadExpenses = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: "50",
      });
      if (accountFilter !== "all") qs.set("expense_account_id", accountFilter);
      if (fromDate) qs.set("from", fromDate);
      if (toDate) qs.set("to", toDate);

      const res = await fetch(`/api/accounting/expenses?${qs.toString()}`);
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/expenses");
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to load expenses", variant: "error" });
        return;
      }
      setExpenses(data.expenses || []);
      if (data.pagination) setPagination(data.pagination);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    }
  }, [accountFilter, fromDate, page, router, toast, toDate]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetch("/api/accounting/accounts?type=expense&active=true", { signal: controller.signal }),
      fetch("/api/accounting/accounts?type=asset&active=true", { signal: controller.signal }),
      fetch("/api/accounting/contacts?limit=100&active=true", { signal: controller.signal }),
    ])
      .then(async ([accRes, assetRes, vendRes]) => {
        const [accData, assetData, vendData] = await Promise.all([
          accRes.json(),
          assetRes.json(),
          vendRes.json(),
        ]);
        if (accData?.success) setExpenseAccounts(accData.accounts || []);
        if (assetData?.success) {
          setCashBankAccounts(
            ((assetData.accounts || []) as Array<{ id: string; code: string; name: string; subtype: string | null }>).filter(
              (a) => ["cash", "bank", "upi"].includes(a.subtype || "")
            )
          );
        }
        if (vendData?.success) {
          setVendors(
            ((vendData.contacts || []) as VendorOption[]).filter(
              (c) => c.type === "vendor" || c.type === "both"
            )
          );
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(true);
      void reloadExpenses().finally(() => setLoading(false));
    }, 0);
    return () => clearTimeout(t);
  }, [reloadExpenses]);

  useEffect(() => {
    if (!vendorOpen) return;
    const onDown = (e: MouseEvent) => {
      if (vendorRef.current && !vendorRef.current.contains(e.target as Node)) {
        setVendorOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [vendorOpen]);

  const accountOptions: SelectOption<string>[] = useMemo(
    () =>
      expenseAccounts.map((a) => ({
        value: a.id,
        label: `${a.code} — ${a.name}`,
      })),
    [expenseAccounts]
  );

  const filterOptions: SelectOption<string>[] = useMemo(
    () => [{ value: "all", label: "All Accounts" }, ...accountOptions],
    [accountOptions]
  );

  const filteredVendors = useMemo(() => {
    const q = vendorSearch.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter((v) => v.name.toLowerCase().includes(q));
  }, [vendors, vendorSearch]);

  const liveTotalPaise = useMemo(() => {
    try {
      const a = toPaise(amount.trim() || "0");
      const g = toPaise(gstAmount.trim() || "0");
      return Math.max(0, a) + Math.max(0, g);
    } catch {
      return 0;
    }
  }, [amount, gstAmount]);

  const openCreateModal = () => {
    setEditingExpense(null);
    setVendorId("");
    setExpenseAccountId(defaultExpenseAccountId);
    setAmount("");
    setGstAmount("0");
    setIsInterState(false);
    setExpenseDate(new Date().toISOString().slice(0, 10));
    setPaymentMethod("cash");
    setNotes("");
    setAmountError(null);
    setModalOpen(true);
  };

  const openEditModal = (exp: ExpenseRecord) => {
    setEditingExpense(exp);
    setVendorId(exp.vendor_id || "");
    setExpenseAccountId(exp.expense_account_id);
    setAmount(String(exp.amount));
    setGstAmount(String(exp.gst_amount ?? 0));
    setIsInterState(Boolean(exp.is_inter_state));
    setExpenseDate(exp.expense_date.slice(0, 10));
    setPaymentMethod(exp.payment_method);
    setNotes(exp.notes || "");
    setAmountError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || saving) return;

    let amtPaise = 0;
    let gstPaise = 0;
    try {
      amtPaise = toPaise(amount.trim() || "0");
      gstPaise = toPaise(gstAmount.trim() || "0");
    } catch {
      setAmountError("Enter valid decimal amounts");
      return;
    }
    if (amtPaise <= 0) {
      setAmountError("Amount before GST must be greater than 0");
      return;
    }
    if (gstPaise < 0) {
      setAmountError("GST amount cannot be negative");
      return;
    }
    if (!expenseAccountId) {
      toast.show({ title: "Select an expense account", variant: "error" });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        vendor_id: vendorId || null,
        expense_account_id: expenseAccountId,
        amount: amount.trim(),
        gst_amount: gstAmount.trim() || "0",
        is_inter_state: isInterState,
        expense_date: expenseDate,
        payment_method: paymentMethod,
        bank_account_id: bankAccountId || null,
        notes: notes.trim() || null,
      };
      const url = editingExpense
        ? `/api/accounting/expenses/${editingExpense.id}`
        : "/api/accounting/expenses";
      const method = editingExpense ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to save expense", variant: "error" });
        return;
      }
      toast.show({
        title: editingExpense ? "Expense updated" : "Expense recorded",
        variant: "success",
      });
      setModalOpen(false);
      await reloadExpenses();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !canDelete || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/accounting/expenses/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to delete expense", variant: "error" });
        return;
      }
      toast.show({ title: "Expense deleted", variant: "success" });
      setDeleteTarget(null);
      await reloadExpenses();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setDeleting(false);
    }
  };

  const selectedVendor = vendors.find((v) => v.id === vendorId);

  return (
    <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-main)] flex items-center gap-2">
            <Receipt className="w-5 h-5 text-[#6B5B7B]" />
            <span>Expenses</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            {pagination.total} recorded {pagination.total === 1 ? "expense" : "expenses"}
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Record Expense</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-60">
          <AccountingSelect
            ariaLabel="Filter by expense account"
            value={accountFilter}
            options={filterOptions}
            onChange={(val) => {
              setPage(1);
              setAccountFilter(val);
            }}
          />
        </div>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => {
            setPage(1);
            setFromDate(e.target.value);
          }}
          className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
        />
        <span className="text-xs text-[var(--text-muted)]">to</span>
        <input
          type="date"
          value={toDate}
          onChange={(e) => {
            setPage(1);
            setToDate(e.target.value);
          }}
          className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)]"
        />
      </div>

      {loading ? (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-12 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#6B5B7B] mx-auto mb-2" />
          <p className="text-xs text-[var(--text-muted)]">Loading expenses...</p>
        </div>
      ) : expenses.length === 0 ? (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-12 text-center space-y-2">
          <Receipt className="w-8 h-8 text-[var(--text-faint)] mx-auto" />
          <p className="text-sm font-medium text-[var(--text-main)]">No expenses found</p>
          <p className="text-xs text-[var(--text-muted)]">
            Record business expenses with GST input credit tracking.
          </p>
        </div>
      ) : (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Account</th>
                  <th className="py-2.5 px-4">Vendor</th>
                  <th className="py-2.5 px-4">Method</th>
                  <th className="py-2.5 px-4 text-right">Before GST</th>
                  <th className="py-2.5 px-4 text-right">GST</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  {(canEdit || canDelete) && (
                    <th className="py-2.5 px-4 w-24 text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {expenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-[var(--bg-elevated)]/60">
                    <td className="py-2.5 px-4 font-mono text-[var(--text-muted)]">
                      {formatIsoDate(exp.expense_date)}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-[var(--text-main)]">
                        {exp.expense_account_name || "Expense"}
                      </div>
                      {exp.notes && (
                        <div className="text-[11px] text-[var(--text-muted)] truncate max-w-xs">
                          {exp.notes}
                        </div>
                      )}
                      {exp.recurring_profile_id && (
                        <Link
                          href={`/accounting/recurring/${exp.recurring_profile_id}`}
                          className="mt-0.5 inline-block text-[11px] text-[#6B5B7B] hover:underline"
                        >
                          Created by recurring profile{" "}
                          {exp.recurring_profile_name || "View"}
                        </Link>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-[var(--text-muted)]">
                      {exp.vendor_name || "—"}
                    </td>
                    <td className="py-2.5 px-4 font-mono uppercase text-[11px] text-[var(--text-muted)]">
                      {exp.payment_method.replace("_", " ")}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-[var(--text-main)]">
                      {formatINR(exp.amount)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-[var(--text-muted)]">
                      {formatINR(exp.gst_amount)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-[var(--text-main)]">
                      {formatINR(exp.amount + exp.gst_amount)}
                    </td>
                    {(canEdit || canDelete) && (
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          {canEdit && (
                            <Link
                              href={`/accounting/recurring/new?fromExpense=${exp.id}`}
                              title="Make recurring"
                              className="p-1.5 rounded-[2px] text-[var(--text-muted)] hover:text-[#6B5B7B] hover:bg-[#6B5B7B]/10"
                            >
                              <Repeat className="w-3.5 h-3.5" />
                            </Link>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditModal(exp)}
                              className="p-1.5 rounded-[2px] text-[var(--text-muted)] hover:text-[#6B5B7B] hover:bg-[#6B5B7B]/10 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(exp)}
                              className="p-1.5 rounded-[2px] text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !saving && setModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--text-main)]">
                {editingExpense ? "Edit Expense" : "Record Expense"}
              </h2>
              <button
                type="button"
                onClick={() => !saving && setModalOpen(false)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="p-5 space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Expense Account *
                  </label>
                  <Link
                    href="/accounting/accounts"
                    className="text-[11px] font-medium text-[#6B5B7B] hover:underline"
                  >
                    Add new account
                  </Link>
                </div>
                <AccountingSelect
                  ariaLabel="Expense account"
                  value={expenseAccountId}
                  options={accountOptions}
                  onChange={setExpenseAccountId}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Amount before GST (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      setAmountError(null);
                    }}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    GST amount (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={gstAmount}
                    onChange={(e) => {
                      setGstAmount(e.target.value);
                      setAmountError(null);
                    }}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                  />
                </div>
              </div>

              {amountError && (
                <p className="text-xs text-rose-500 font-medium">{amountError}</p>
              )}

              <div className="flex items-center justify-between p-2.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isInterState}
                    onChange={(e) => setIsInterState(e.target.checked)}
                    className="rounded-[2px] accent-[#6B5B7B]"
                  />
                  <span>Inter-state (IGST)</span>
                </label>
                <span className="font-mono font-semibold text-[var(--text-main)]">
                  Total: {formatINR(fromPaiseNumber(liveTotalPaise))}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Date
                  </label>
                  <input
                    type="date"
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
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
                    onChange={setPaymentMethod}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Paid from / Deposited to
                </label>
                <AccountingSelect
                  ariaLabel="Paid from account"
                  value={bankAccountId}
                  options={[
                    { value: "", label: "Default by payment method" },
                    ...cashBankAccounts.map((a) => ({
                      value: a.id,
                      label: `${a.code} — ${a.name}`,
                    })),
                  ]}
                  onChange={setBankAccountId}
                />
              </div>

              {/* Optional Vendor Picker */}
              <div className="space-y-1.5" ref={vendorRef}>
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Vendor (optional)
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setVendorOpen((p) => !p)}
                    className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:border-[#6B5B7B] cursor-pointer text-left"
                  >
                    <span className="truncate">
                      {selectedVendor ? selectedVendor.name : "None"}
                    </span>
                    <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  </button>
                  {vendorOpen && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-lg p-1 z-40 space-y-1">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={vendorSearch}
                          onChange={(e) => setVendorSearch(e.target.value)}
                          placeholder="Search vendors..."
                          className="w-full pl-8 pr-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                        />
                      </div>
                      <div className="max-h-36 overflow-y-auto space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setVendorId("");
                            setVendorOpen(false);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs text-left rounded-[2px] hover:bg-[#6B5B7B]/10 cursor-pointer"
                        >
                          None
                        </button>
                        {filteredVendors.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => {
                              setVendorId(v.id);
                              setVendorOpen(false);
                            }}
                            className="w-full px-2.5 py-1.5 text-xs text-left rounded-[2px] hover:bg-[#6B5B7B]/10 flex items-center justify-between cursor-pointer"
                          >
                            <span>{v.name}</span>
                            {v.id === vendorId && <Check className="w-3.5 h-3.5 text-[#6B5B7B]" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional expense details"
                  className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingExpense ? "Save Changes" : "Record Expense"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete expense?"
        description="This reverses its ledger entry and soft-deletes the expense."
        deleting={deleting}
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </main>
  );
}
