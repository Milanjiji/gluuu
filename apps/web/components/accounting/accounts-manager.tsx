"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Ban,
  CheckCircle2,
  Edit3,
  Layers,
  Loader2,
  Plus,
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

type AccountType = "asset" | "liability" | "equity" | "income" | "expense";

type AccountSubtype =
  | "cash"
  | "bank"
  | "upi"
  | "receivable"
  | "payable"
  | "tax"
  | "inventory"
  | "advance"
  | "capital"
  | "drawings"
  | "opening"
  | "retained"
  | "sales"
  | "sales_returns"
  | "other_income"
  | "round_off"
  | "cogs"
  | "operating_expense"
  | "other";

const SUBTYPES_BY_TYPE: Record<AccountType, readonly AccountSubtype[]> = {
  asset: ["cash", "bank", "upi", "receivable", "inventory", "tax", "advance", "other"],
  liability: ["payable", "tax", "advance", "other"],
  equity: ["capital", "drawings", "opening", "retained", "other"],
  income: ["sales", "sales_returns", "other_income", "round_off", "other"],
  expense: ["operating_expense", "cogs", "round_off", "other"],
};

interface AccountingAccount {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  subtype: string | null;
  parent_id: string | null;
  system_key: string | null;
  is_system: boolean;
  is_active: boolean;
  description: string | null;
}

interface AccountFormState {
  code: string;
  name: string;
  type: AccountType;
  subtype: AccountSubtype;
  parent_id: string;
  description: string;
}

const EMPTY_FORM: AccountFormState = {
  code: "",
  name: "",
  type: "asset",
  subtype: "other",
  parent_id: "",
  description: "",
};

const TYPE_GROUPS: { type: AccountType; label: string }[] = [
  { type: "asset", label: "Assets" },
  { type: "liability", label: "Liabilities" },
  { type: "equity", label: "Equity" },
  { type: "income", label: "Income" },
  { type: "expense", label: "Expenses" },
];

const TYPE_OPTIONS: SelectOption<AccountType>[] = [
  { value: "asset", label: "Asset" },
  { value: "liability", label: "Liability" },
  { value: "equity", label: "Equity" },
  { value: "income", label: "Income" },
  { value: "expense", label: "Expense" },
];

function formatSubtype(subtype: string | null): string {
  if (!subtype) return "—";
  return subtype
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function AccountsManager() {
  const router = useRouter();
  const toast = useToast();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canEdit = role === "owner" || role === "accountant";
  const canDelete = role === "owner";

  const [accounts, setAccounts] = useState<AccountingAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AccountingAccount | null>(null);
  const [form, setForm] = useState<AccountFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<AccountingAccount | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (!showInactive) params.set("active", "true");
      if (search.trim()) params.set("q", search.trim());

      const res = await fetch(`/api/accounting/accounts?${params.toString()}`);
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/accounts");
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load accounts");
      }
      setAccounts(data.accounts || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load accounts");
    } finally {
      setLoading(false);
    }
  }, [router, search, showInactive]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchAccounts();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchAccounts]);

  const accountNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const acc of accounts) {
      map.set(acc.id, `${acc.code} ${acc.name}`);
    }
    return map;
  }, [accounts]);

  const groupedAccounts = useMemo(() => {
    return TYPE_GROUPS.map((g) => ({
      ...g,
      items: accounts.filter((a) => a.type === g.type),
    })).filter((g) => g.items.length > 0);
  }, [accounts]);

  const parentOptions: SelectOption<string>[] = useMemo(() => {
    const sameType = accounts.filter(
      (a) => a.type === form.type && a.is_active && a.id !== editing?.id
    );
    return [
      { value: "", label: "No parent (top-level)" },
      ...sameType.map((a) => ({
        value: a.id,
        label: `${a.code} — ${a.name}`,
      })),
    ];
  }, [accounts, editing?.id, form.type]);

  const openCreateModal = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (acc: AccountingAccount) => {
    setEditing(acc);
    setForm({
      code: acc.code,
      name: acc.name,
      type: acc.type,
      subtype:
        (acc.subtype as AccountSubtype | null) ??
        (acc.type === "expense" ? "operating_expense" : "other"),
      parent_id: acc.parent_id || "",
      description: acc.description || "",
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || saving) return;

    if (!form.code.trim() || !form.name.trim()) {
      setFormError("Code and name are required.");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const payload = editing?.is_system
        ? {
            name: form.name.trim(),
            description: form.description.trim() || null,
          }
        : {
            code: form.code.trim(),
            name: form.name.trim(),
            type: form.type,
            subtype: form.subtype,
            parent_id: form.parent_id || null,
            description: form.description.trim() || null,
          };

      const url = editing
        ? `/api/accounting/accounts/${editing.id}`
        : "/api/accounting/accounts";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFormError(data.error || "Failed to save account");
        return;
      }

      toast.show({
        title: editing ? "Account updated" : "Account created",
        variant: "success",
      });
      setModalOpen(false);
      await fetchAccounts();
    } catch {
      setFormError("Network error while saving account");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (acc: AccountingAccount) => {
    if (!canDelete || acc.is_system || togglingId) return;
    setTogglingId(acc.id);
    try {
      const res = await fetch(`/api/accounting/accounts/${acc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !acc.is_active }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to update account status",
          variant: "error",
        });
        return;
      }
      toast.show({
        title: acc.is_active ? "Account deactivated" : "Account activated",
        variant: "success",
      });
      await fetchAccounts();
    } catch {
      toast.show({ title: "Failed to update account status", variant: "error" });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !canDelete || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/accounting/accounts/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to delete account",
          variant: "error",
        });
        return;
      }
      toast.show({ title: "Account deleted", variant: "success" });
      setDeleteTarget(null);
      await fetchAccounts();
    } catch {
      toast.show({ title: "Failed to delete account", variant: "error" });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-main)] flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#6B5B7B]" />
            <span>Chart of accounts</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            {accounts.length} {accounts.length === 1 ? "account" : "accounts"} across
            Assets, Liabilities, Equity, Income &amp; Expenses
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Link
            href="/accounting/accounts/opening-balances"
            className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-main)] transition-colors"
          >
            Opening balances
          </Link>
          {canEdit && (
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New account</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[var(--text-faint)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search code, name, or subtype..."
            className="w-full pl-8 pr-8 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B] transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
          <button
            type="button"
            role="switch"
            aria-checked={showInactive}
            onClick={() => setShowInactive((v) => !v)}
            className={`relative w-9 h-5 rounded-[2px] transition-colors duration-150 cursor-pointer ${
              showInactive ? "bg-[#F2C14E]" : "bg-[var(--border-subtle)]"
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-[2px] bg-white shadow-xs transition-transform duration-150 ${
                showInactive ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </button>
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Show inactive
          </span>
        </label>
      </div>

      {/* Content */}
      {loading ? (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-12 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#6B5B7B] mx-auto mb-2" />
          <p className="text-xs text-[var(--text-muted)]">Loading accounts...</p>
        </div>
      ) : error ? (
        <div className="bg-rose-500/10 border border-rose-500/20 rounded-[2px] p-6 text-center space-y-2">
          <p className="text-xs font-medium text-rose-500">{error}</p>
          <button
            type="button"
            onClick={() => void fetchAccounts()}
            className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : groupedAccounts.length === 0 ? (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-12 text-center space-y-2">
          <Layers className="w-8 h-8 text-[var(--text-faint)] mx-auto" />
          <p className="text-sm font-medium text-[var(--text-main)]">
            No accounts found
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {search
              ? "Try a different search term or clear filters."
              : "No accounts match the current filter."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedAccounts.map((group) => (
            <div
              key={group.type}
              className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xs overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-main)]">
                  {group.label}
                </h2>
                <span className="text-[11px] font-mono text-[var(--text-muted)]">
                  {group.items.length}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="py-2.5 px-4 w-24">Code</th>
                      <th className="py-2.5 px-4">Account Name</th>
                      <th className="py-2.5 px-4 w-40">Subtype</th>
                      <th className="py-2.5 px-4 w-36">Status</th>
                      {(canEdit || canDelete) && (
                        <th className="py-2.5 px-4 w-32 text-right">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                    {group.items.map((acc) => {
                      const parentLabel = acc.parent_id
                        ? accountNameById.get(acc.parent_id)
                        : null;
                      return (
                        <tr
                          key={acc.id}
                          className={`hover:bg-[var(--bg-elevated)]/60 transition-colors ${
                            !acc.is_active ? "opacity-60" : ""
                          }`}
                        >
                          <td className="py-2.5 px-4 font-mono font-semibold text-[var(--text-main)]">
                            {acc.code}
                          </td>
                          <td className="py-2.5 px-4">
                            <Link
                              href={`/accounting/accounts/${acc.id}/ledger`}
                              className="font-medium text-[var(--text-main)] hover:text-[#6B5B7B] hover:underline transition-colors"
                            >
                              {acc.name}
                            </Link>
                            {(parentLabel || acc.description) && (
                              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                                {parentLabel ? `Parent: ${parentLabel}` : ""}
                                {parentLabel && acc.description ? " · " : ""}
                                {acc.description || ""}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-[var(--text-muted)]">
                            {formatSubtype(acc.subtype)}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {acc.is_system && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] text-[10px] uppercase font-mono font-medium tracking-wider bg-[#6B5B7B]/15 text-[#6B5B7B]">
                                  System
                                </span>
                              )}
                              {!acc.is_active && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] text-[10px] uppercase font-mono font-medium tracking-wider bg-amber-500/15 text-amber-600">
                                  Inactive
                                </span>
                              )}
                              {!acc.is_system && acc.is_active && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] text-[10px] uppercase font-mono font-medium tracking-wider bg-emerald-500/10 text-emerald-600">
                                  Active
                                </span>
                              )}
                            </div>
                          </td>
                          {(canEdit || canDelete) && (
                            <td className="py-2.5 px-4 text-right">
                              <div className="inline-flex items-center gap-1">
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(acc)}
                                    title="Edit account"
                                    className="p-1.5 rounded-[2px] text-[var(--text-muted)] hover:text-[#6B5B7B] hover:bg-[#6B5B7B]/10 transition-colors cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {canDelete && !acc.is_system && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={togglingId === acc.id}
                                      onClick={() => void handleToggleActive(acc)}
                                      title={
                                        acc.is_active
                                          ? "Deactivate account"
                                          : "Activate account"
                                      }
                                      className="p-1.5 rounded-[2px] text-[var(--text-muted)] hover:text-amber-600 hover:bg-amber-500/10 transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      {acc.is_active ? (
                                        <Ban className="w-3.5 h-3.5" />
                                      ) : (
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteTarget(acc)}
                                      title="Delete account"
                                      className="p-1.5 rounded-[2px] text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => {
            if (!saving) setModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--text-main)]">
                {editing ? "Edit account" : "New account"}
              </h2>
              <button
                type="button"
                onClick={() => !saving && setModalOpen(false)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] rounded-[2px] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="p-5 space-y-4">
              {formError && (
                <div className="p-2.5 rounded-[2px] bg-rose-500/10 border border-rose-500/20 text-xs text-rose-500">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                    Code *
                  </label>
                  <input
                    type="text"
                    value={form.code}
                    disabled={Boolean(editing?.is_system)}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="e.g. 5250"
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B] disabled:opacity-60"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                    Account Type *
                  </label>
                  {editing?.is_system ? (
                    <input
                      type="text"
                      disabled
                      value={TYPE_OPTIONS.find((o) => o.value === form.type)?.label || form.type}
                      className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] opacity-60"
                    />
                  ) : (
                    <AccountingSelect
                      value={form.type}
                      options={TYPE_OPTIONS}
                      onChange={(val) =>
                        setForm({
                          ...form,
                          type: val,
                          subtype: val === "expense" ? "operating_expense" : "other",
                          parent_id: "",
                        })
                      }
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                  Subtype
                </label>
                {editing?.is_system ? (
                  <input
                    type="text"
                    disabled
                    value={formatSubtype(form.subtype)}
                    className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] opacity-60"
                  />
                ) : (
                  <AccountingSelect
                    value={form.subtype}
                    options={SUBTYPES_BY_TYPE[form.type].map((st) => ({
                      value: st,
                      label: formatSubtype(st),
                    }))}
                    onChange={(val) => setForm({ ...form, subtype: val })}
                  />
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                  Account Name *
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Marketing & Ads"
                  className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                  Parent Account
                </label>
                {editing?.is_system ? (
                  <input
                    type="text"
                    disabled
                    value={
                      parentOptions.find((o) => o.value === form.parent_id)?.label ||
                      "No parent (top-level)"
                    }
                    className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] opacity-60"
                  />
                ) : (
                  <AccountingSelect
                    value={form.parent_id}
                    options={parentOptions}
                    onChange={(val) => setForm({ ...form, parent_id: val })}
                  />
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Optional description"
                  className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editing ? "Save changes" : "Create account"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete account"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.code} ${deleteTarget.name}"? This cannot be undone.`
            : ""
        }
        deleting={deleting}
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
