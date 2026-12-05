"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  Edit3,
  Loader2,
  Plus,
  Receipt,
  Search,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import {
  AccountingSelect,
  DeleteConfirmModal,
} from "@/components/accounting/accounting-ui";
import {
  formatINR,
  formatIsoDate,
  round2,
} from "@/components/accounting/format";
import {
  PAYMENT_METHOD_OPTIONS,
  type PaymentMethod,
} from "@/components/accounting/payment-modal";

type ExpenseCategory =
  | "rent"
  | "salary"
  | "travel"
  | "office"
  | "utilities"
  | "other";
type CategoryFilter = "all" | ExpenseCategory;

interface ExpenseRecord {
  id: string;
  vendor_id: string | null;
  vendor_name: string | null;
  category: ExpenseCategory;
  amount: number;
  gst_amount: number;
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

const CATEGORY_FILTERS: { value: CategoryFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "rent", label: "Rent" },
  { value: "salary", label: "Salary" },
  { value: "travel", label: "Travel" },
  { value: "office", label: "Office" },
  { value: "utilities", label: "Utilities" },
  { value: "other", label: "Other" },
];

const CATEGORY_OPTIONS: { value: ExpenseCategory; label: string }[] = [
  { value: "rent", label: "Rent" },
  { value: "salary", label: "Salary" },
  { value: "travel", label: "Travel" },
  { value: "office", label: "Office" },
  { value: "utilities", label: "Utilities" },
  { value: "other", label: "Other" },
];

export function ExpensesManager() {
  const router = useRouter();
  const toast = useToast();
  const [currentMonthPrefix, setCurrentMonthPrefix] = useState("");

  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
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
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(
    null
  );
  const [vendorId, setVendorId] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("office");
  const [amount, setAmount] = useState("");
  const [gstAmount, setGstAmount] = useState("0");
  const [expenseDate, setExpenseDate] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [notes, setNotes] = useState("");

  const [vendorOpen, setVendorOpen] = useState(false);
  const [vendorSearch, setVendorSearch] = useState("");
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickName, setQuickName] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);
  const vendorRef = useRef<HTMLDivElement>(null);

  const [amountError, setAmountError] = useState<string | null>(null);
  const [gstError, setGstError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [saving, setSaving] = useState(false);

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<ExpenseRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const reloadExpenses = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: "50",
      });
      if (categoryFilter !== "all") qs.set("category", categoryFilter);
      if (fromDate) qs.set("from", fromDate);
      if (toDate) qs.set("to", toDate);

      const res = await fetch(`/api/accounting/expenses?${qs.toString()}`);
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/expenses");
        return;
      }
      const data = (await res.json()) as {
        success?: boolean;
        expenses?: ExpenseRecord[];
        pagination?: PaginationState;
        error?: string;
      };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to load expenses",
          variant: "error",
        });
        return;
      }
      setExpenses(data.expenses || []);
      if (data.pagination) setPagination(data.pagination);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, fromDate, toDate, page, router, toast]);

  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams({
      page: String(page),
      limit: "50",
    });
    if (categoryFilter !== "all") qs.set("category", categoryFilter);
    if (fromDate) qs.set("from", fromDate);
    if (toDate) qs.set("to", toDate);

    Promise.all([
      fetch(`/api/accounting/expenses?${qs.toString()}`, {
        signal: controller.signal,
      }),
      fetch("/api/accounting/contacts?limit=100", {
        signal: controller.signal,
      }),
    ])
      .then(async ([expRes, conRes]) => {
        if (expRes.status === 401 || conRes.status === 401) {
          router.push("/login?callbackUrl=/accounting/expenses");
          return;
        }
        const [expData, conData] = await Promise.all([
          expRes.json(),
          conRes.json(),
        ]);
        if (!expRes.ok || !expData?.success) {
          toast.show({
            title: expData?.error || "Failed to load expenses",
            variant: "error",
          });
          return;
        }
        setExpenses((expData.expenses || []) as ExpenseRecord[]);
        setCurrentMonthPrefix(new Date().toISOString().slice(0, 7));
        if (expData.pagination) setPagination(expData.pagination);

        if (conData?.success) {
          const onlyVendors = (
            (conData.contacts || []) as VendorOption[]
          ).filter((c) => c.type === "vendor" || c.type === "both");
          setVendors(onlyVendors);
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        toast.show({ title: "Unable to reach server", variant: "error" });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [categoryFilter, fromDate, toDate, page, router, toast]);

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

  const closeModal = useCallback(() => {
    if (!saving) setModalOpen(false);
  }, [saving]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen, closeModal]);

  const openCreateModal = () => {
    setEditingExpense(null);
    setVendorId("");
    setCategory("office");
    setAmount("");
    setGstAmount("0");
    setExpenseDate(new Date().toISOString().slice(0, 10));
    setPaymentMethod("cash");
    setNotes("");
    setAmountError(null);
    setGstError(null);
    setQuickAddOpen(false);
    setVendorOpen(false);
    setModalOpen(true);
  };

  const openEditModal = (exp: ExpenseRecord) => {
    setEditingExpense(exp);
    setVendorId(exp.vendor_id || "");
    setCategory(exp.category);
    setAmount(String(exp.amount));
    setGstAmount(String(exp.gst_amount ?? 0));
    setExpenseDate(exp.expense_date.slice(0, 10));
    setPaymentMethod(exp.payment_method);
    setNotes(exp.notes || "");
    setAmountError(null);
    setGstError(null);
    setQuickAddOpen(false);
    setVendorOpen(false);
    setModalOpen(true);
  };

  const stats = useMemo(() => {
    let total = 0;
    let totalGst = 0;
    let thisMonth = 0;
    for (const e of expenses) {
      total += e.amount;
      totalGst += e.gst_amount;
      if (e.expense_date.slice(0, 7) === currentMonthPrefix) {
        thisMonth += e.amount;
      }
    }
    return {
      total: round2(total),
      totalGst: round2(totalGst),
      thisMonth: round2(thisMonth),
    };
  }, [expenses, currentMonthPrefix]);

  const filteredVendors = useMemo(() => {
    const q = vendorSearch.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter((v) => v.name.toLowerCase().includes(q));
  }, [vendors, vendorSearch]);

  const selectedVendor = vendors.find((v) => v.id === vendorId);

  const handleQuickAddVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickName.trim() || quickSaving) return;
    setQuickSaving(true);
    try {
      const res = await fetch("/api/accounting/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "vendor",
          name: quickName.trim(),
        }),
      });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = (await res.json()) as {
        success?: boolean;
        contact?: VendorOption;
        error?: string;
      };
      if (!res.ok || !data.success || !data.contact) {
        toast.show({
          title: data.error || "Failed to add vendor",
          variant: "error",
        });
        setQuickSaving(false);
        return;
      }
      setVendors((prev) => [data.contact!, ...prev]);
      setVendorId(data.contact.id);
      setQuickName("");
      setQuickAddOpen(false);
      setVendorOpen(false);
      toast.show({ title: "Vendor added", variant: "success" });
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setQuickSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const numAmount = round2(Number(amount));
    const numGst = round2(Number(gstAmount || "0"));
    let hasErr = false;

    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setAmountError("Amount must be greater than 0");
      hasErr = true;
    }
    if (!Number.isFinite(numGst) || numGst < 0 || (numAmount > 0 && numGst >= numAmount)) {
      setGstError("GST amount must be 0 or less than total amount");
      hasErr = true;
    }

    if (hasErr) {
      setShake(true);
      setTimeout(() => setShake(false), 300);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        vendor_id: vendorId || null,
        category,
        amount: numAmount,
        gst_amount: numGst,
        expense_date: expenseDate || new Date().toISOString().slice(0, 10),
        payment_method: paymentMethod,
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

      if (res.status === 401) {
        router.push("/login");
        return;
      }

      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to save expense",
          variant: "error",
        });
        setSaving(false);
        return;
      }

      toast.show({
        title: editingExpense ? "Expense updated" : "Expense added",
        variant: "success",
      });
      setModalOpen(false);
      setSaving(false);
      await reloadExpenses();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/accounting/expenses/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to delete expense",
          variant: "error",
        });
        setDeleting(false);
        return;
      }
      toast.show({ title: "Expense deleted", variant: "success" });
      setDeleteTarget(null);
      setDeleting(false);
      await reloadExpenses();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setDeleting(false);
    }
  };

  return (
    <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
              Expenses
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Log business expenses, vendor bills, and input GST credits.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="date"
              aria-label="From date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[40px]"
            />
            <span className="text-xs text-[var(--text-muted)]">to</span>
            <input
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[40px]"
            />

            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
            >
              <Plus className="w-4 h-4" />
              <span>Add Expense</span>
            </button>
          </div>
        </div>

        {/* Category Segmented Filter */}
        <div className="overflow-x-auto">
          <div className="inline-flex p-0.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            {CATEGORY_FILTERS.map((f) => {
              const active = categoryFilter === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(f.value);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1.5 text-xs rounded-[2px] transition-all duration-150 cursor-pointer whitespace-nowrap min-h-[34px] ${
                    active
                      ? "bg-[#6B5B7B] text-white shadow-xs font-semibold"
                      : "text-[var(--text-muted)] hover:text-[var(--text-main)] font-medium"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="text-xs font-medium text-[var(--text-muted)]">
            Total Expenses (filtered)
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono text-rose-600">
            {formatINR(stats.total)}
          </div>
        </div>
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="text-xs font-medium text-[var(--text-muted)]">
            Total GST (filtered)
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono text-[var(--text-main)]">
            {formatINR(stats.totalGst)}
          </div>
        </div>
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="text-xs font-medium text-[var(--text-muted)]">
            This Month
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono text-[var(--text-main)]">
            {formatINR(stats.thisMonth)}
          </div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-11 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse"
            />
          ))}
        </div>
      ) : expenses.length === 0 ? (
        <div className="p-10 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-4">
          <div className="w-10 h-10 mx-auto rounded-[2px] bg-[#6B5B7B]/10 border border-[#6B5B7B]/20 text-[#6B5B7B] flex items-center justify-center">
            <Receipt className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[var(--text-main)]">
              No expenses found
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {categoryFilter !== "all" || fromDate || toDate
                ? "Try adjusting your category or date range."
                : "Record your first business expense to track spending."}
            </p>
          </div>
          {categoryFilter === "all" && !fromDate && !toDate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Expense</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Vendor</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">GST</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Notes</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {expenses.map((exp) => (
                  <tr
                    key={exp.id}
                    className="hover:bg-[var(--bg-elevated)]/50 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                      {formatIsoDate(exp.expense_date)}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] text-[10px] uppercase font-mono font-medium tracking-wider bg-[#6B5B7B]/10 text-[#6B5B7B]">
                        {exp.category}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-medium text-[var(--text-main)]">
                      {exp.vendor_name || "—"}
                    </td>
                    <td className="py-3 px-4 font-mono text-right font-semibold text-[var(--text-main)]">
                      {formatINR(exp.amount)}
                    </td>
                    <td className="py-3 px-4 font-mono text-right text-[var(--text-muted)]">
                      {exp.gst_amount > 0
                        ? `+ ${formatINR(exp.gst_amount)} GST`
                        : "—"}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] text-[10px] uppercase font-mono font-medium tracking-wider bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
                        {exp.payment_method.replace("_", " ")}
                      </span>
                    </td>
                    <td
                      className="py-3 px-4 text-[var(--text-muted)] max-w-[200px] truncate"
                      title={exp.notes || undefined}
                    >
                      {exp.notes || "—"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(exp)}
                          className="p-2 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer"
                          title="Edit expense"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(exp)}
                          className="p-2 rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 transition-colors cursor-pointer"
                          title="Delete expense"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-3">
            {expenses.map((exp) => (
              <div
                key={exp.id}
                className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] text-[10px] uppercase font-mono font-medium tracking-wider bg-[#6B5B7B]/10 text-[#6B5B7B]">
                      {exp.category}
                    </span>
                    <p className="text-sm font-semibold text-[var(--text-main)] mt-1">
                      {exp.vendor_name || "No Vendor"}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-mono font-bold text-[var(--text-main)]">
                      {formatINR(exp.amount)}
                    </div>
                    {exp.gst_amount > 0 && (
                      <div className="text-[10px] font-mono text-[var(--text-muted)]">
                        + {formatINR(exp.gst_amount)} GST
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-2 border-t border-[var(--border-subtle)]">
                  <span className="font-mono text-[var(--text-muted)]">
                    {formatIsoDate(exp.expense_date)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(exp)}
                      className="p-2 rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)] cursor-pointer"
                      aria-label="Edit expense"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(exp)}
                      className="p-2 rounded-[2px] bg-rose-600/10 text-rose-600 border border-rose-600/20 cursor-pointer"
                      aria-label="Delete expense"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {pagination.totalPages > 1 && (
            <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
              <div>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </div>
              <div className="flex items-center gap-1 font-mono">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <span className="px-2.5 py-1.5 bg-[#6B5B7B] text-white rounded-[2px]">
                  {pagination.page}
                </span>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(pagination.totalPages, p + 1))
                  }
                  className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Add / Edit Expense Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-pop-in">
          <div
            role="dialog"
            aria-modal="true"
            className={`w-full max-w-md max-h-[90vh] overflow-y-auto bg-[var(--bg-surface)] rounded-[2px] border border-[var(--border-subtle)] shadow-2xl p-6 space-y-5 ${
              shake ? "animate-shake" : ""
            }`}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-sm font-bold text-[var(--text-main)]">
                {editingExpense ? "Edit Expense" : "Add Expense"}
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={closeModal}
                className="p-1.5 rounded-[2px] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)]/40 transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Vendor Picker (optional) */}
              <div className="space-y-1.5" ref={vendorRef}>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Vendor (optional)
                  </label>
                  <button
                    type="button"
                    onClick={() => setQuickAddOpen((p) => !p)}
                    className="text-[11px] font-medium text-[#6B5B7B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <UserPlus className="w-3 h-3" />
                    <span>{quickAddOpen ? "Close" : "Quick Add"}</span>
                  </button>
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setVendorOpen((p) => !p)}
                    className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:border-[#6B5B7B] cursor-pointer text-left min-h-[40px]"
                  >
                    <span className="truncate">
                      {selectedVendor ? selectedVendor.name : "None (no vendor)"}
                    </span>
                    <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  </button>

                  {vendorOpen && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-lg p-1.5 z-40 animate-pop-in space-y-1">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          autoFocus
                          value={vendorSearch}
                          onChange={(e) => setVendorSearch(e.target.value)}
                          placeholder="Search vendors..."
                          className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                        />
                      </div>
                      <div className="max-h-40 overflow-y-auto space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setVendorId("");
                            setVendorOpen(false);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs rounded-[2px] hover:bg-[#6B5B7B]/10 text-left text-[var(--text-muted)] cursor-pointer"
                        >
                          None (no vendor)
                        </button>
                        {filteredVendors.map((v) => {
                          const selected = v.id === vendorId;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => {
                                setVendorId(v.id);
                                setVendorOpen(false);
                              }}
                              className={`w-full px-2.5 py-1.5 text-xs rounded-[2px] cursor-pointer flex items-center justify-between text-left ${
                                selected
                                  ? "bg-[#6B5B7B]/15 text-[#6B5B7B] font-semibold"
                                  : "hover:bg-[#6B5B7B]/10 text-[var(--text-main)]"
                              }`}
                            >
                              <span className="truncate">{v.name}</span>
                              {selected && (
                                <Check className="w-3.5 h-3.5 text-[#6B5B7B] shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {quickAddOpen && (
                  <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[var(--bg-elevated)]/50 flex items-center gap-2 animate-slide-down">
                    <input
                      type="text"
                      value={quickName}
                      onChange={(e) => setQuickName(e.target.value)}
                      placeholder="Vendor name *"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                    />
                    <button
                      type="button"
                      disabled={!quickName.trim() || quickSaving}
                      onClick={handleQuickAddVendor}
                      className="px-3 py-1.5 text-xs font-medium rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white cursor-pointer disabled:opacity-50"
                    >
                      {quickSaving ? "Saving..." : "Add"}
                    </button>
                  </div>
                )}
              </div>

              {/* Category */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Category <span className="text-rose-500">*</span>
                </label>
                <AccountingSelect
                  ariaLabel="Expense category"
                  value={category}
                  options={CATEGORY_OPTIONS}
                  onChange={(val) => setCategory(val)}
                />
              </div>

              {/* Amount & GST */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Amount (₹) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      if (amountError) setAmountError(null);
                    }}
                    placeholder="0.00"
                    className={`w-full px-3 py-2 text-sm font-mono rounded-[2px] border text-[var(--text-main)] focus:outline-none ${
                      amountError
                        ? "border-rose-500 bg-rose-500/5 focus:ring-1 focus:ring-rose-500"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] focus:border-[#6B5B7B]"
                    }`}
                  />
                  {amountError && (
                    <p className="text-[11px] text-rose-500 font-medium">
                      {amountError}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    GST Amount (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={gstAmount}
                    onChange={(e) => {
                      setGstAmount(e.target.value);
                      if (gstError) setGstError(null);
                    }}
                    className={`w-full px-3 py-2 text-sm font-mono rounded-[2px] border text-[var(--text-main)] focus:outline-none ${
                      gstError
                        ? "border-rose-500 bg-rose-500/5 focus:ring-1 focus:ring-rose-500"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] focus:border-[#6B5B7B]"
                    }`}
                  />
                  {gstError && (
                    <p className="text-[11px] text-rose-500 font-medium">
                      {gstError}
                    </p>
                  )}
                </div>
              </div>

              {/* Date & Method */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Expense Date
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
                    ariaLabel="Expense payment method"
                    value={paymentMethod}
                    options={PAYMENT_METHOD_OPTIONS}
                    onChange={(val) => setPaymentMethod(val)}
                  />
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional expense details"
                  className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
                  className="px-4 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] transition-colors cursor-pointer disabled:opacity-50 min-h-[40px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 min-h-[40px]"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {editingExpense ? "Save Changes" : "Add Expense"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete expense?"
        description="Are you sure you want to delete this expense record?"
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </main>
  );
}
