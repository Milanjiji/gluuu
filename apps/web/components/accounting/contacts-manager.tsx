"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Edit3,
  Loader2,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import {
  AccountingSelect,
  DeleteConfirmModal,
} from "@/components/accounting/accounting-ui";
import { formatINR, GSTIN_REGEX } from "@/components/accounting/format";

type ContactType = "customer" | "vendor" | "both";
type TypeFilter = "all" | ContactType;

interface AccountingContact {
  id: string;
  type: ContactType;
  name: string;
  email: string | null;
  phone: string | null;
  whatsapp_number?: string | null;
  reminders_enabled?: boolean;
  gstin: string | null;
  pan: string | null;
  billing_address: string | null;
  shipping_address: string | null;
  opening_balance: number;
  opening_balance_side?: "receivable" | "payable";
  is_active?: boolean;
}

interface ContactFormState {
  name: string;
  type: ContactType;
  phone: string;
  whatsapp_number: string;
  reminders_enabled: boolean;
  email: string;
  gstin: string;
  pan: string;
  billing_address: string;
  shipping_address: string;
  opening_balance: string;
  opening_balance_side: "receivable" | "payable";
}

const EMPTY_FORM: ContactFormState = {
  name: "",
  type: "customer",
  phone: "",
  whatsapp_number: "",
  reminders_enabled: true,
  email: "",
  gstin: "",
  pan: "",
  billing_address: "",
  shipping_address: "",
  opening_balance: "0",
  opening_balance_side: "receivable",
};

const OPENING_SIDE_OPTIONS: { value: "receivable" | "payable"; label: string }[] = [
  { value: "receivable", label: "They owe you (Receivable)" },
  { value: "payable", label: "You owe them (Payable)" },
];

const TYPE_OPTIONS: { value: ContactType; label: string }[] = [
  { value: "customer", label: "Customer" },
  { value: "vendor", label: "Vendor" },
  { value: "both", label: "Both (Customer & Vendor)" },
];

const TYPE_FILTERS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "customer", label: "Customers" },
  { value: "vendor", label: "Vendors" },
  { value: "both", label: "Both" },
];

function ContactTypeBadge({ type }: { type: ContactType }) {
  const cls =
    type === "customer"
      ? "bg-emerald-500/10 text-emerald-600"
      : type === "vendor"
      ? "bg-[#6B5B7B]/15 text-[#6B5B7B]"
      : "bg-[#F2C14E]/20 text-[#28282E] dark:text-[#F2C14E]";

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-[2px] text-[10px] uppercase font-mono font-medium tracking-wider ${cls}`}
    >
      {type}
    </span>
  );
}

export function ContactsManager() {
  const router = useRouter();
  const toast = useToast();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canWrite = role === "owner" || role === "accountant";
  const canDelete = role === "owner";

  const [contacts, setContacts] = useState<AccountingContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<AccountingContact | null>(
    null
  );
  const [form, setForm] = useState<ContactFormState>(EMPTY_FORM);
  const [gstinError, setGstinError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [shakeForm, setShakeForm] = useState(false);
  const [saving, setSaving] = useState(false);

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<AccountingContact | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchContacts = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ limit: "100" });
      if (typeFilter !== "all") qs.set("type", typeFilter);
      if (debouncedSearch) qs.set("search", debouncedSearch);

      const res = await fetch(`/api/accounting/contacts?${qs.toString()}`);
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/customers");
        return;
      }
      const data = (await res.json()) as {
        success?: boolean;
        contacts?: AccountingContact[];
        error?: string;
      };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to load contacts",
          variant: "error",
        });
        return;
      }
      setContacts(data.contacts || []);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [typeFilter, debouncedSearch, router, toast]);

  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams({ limit: "100" });
    if (typeFilter !== "all") qs.set("type", typeFilter);
    if (debouncedSearch) qs.set("search", debouncedSearch);

    fetch(`/api/accounting/contacts?${qs.toString()}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login?callbackUrl=/accounting/customers");
          return;
        }
        const data = (await res.json()) as {
          success?: boolean;
          contacts?: AccountingContact[];
          error?: string;
        };
        if (!res.ok || !data.success) {
          toast.show({
            title: data.error || "Failed to load contacts",
            variant: "error",
          });
          return;
        }
        setContacts(data.contacts || []);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        toast.show({ title: "Unable to reach server", variant: "error" });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [typeFilter, debouncedSearch, router, toast]);

  const openCreateModal = () => {
    setEditingContact(null);
    setForm(EMPTY_FORM);
    setGstinError(null);
    setNameError(null);
    setModalOpen(true);
  };

  const openEditModal = (contact: AccountingContact) => {
    setEditingContact(contact);
    setForm({
      name: contact.name,
      type: contact.type,
      phone: contact.phone || "",
      whatsapp_number: contact.whatsapp_number || "",
      reminders_enabled: contact.reminders_enabled ?? true,
      email: contact.email || "",
      gstin: contact.gstin || "",
      pan: contact.pan || "",
      billing_address: contact.billing_address || "",
      shipping_address: contact.shipping_address || "",
      opening_balance: String(contact.opening_balance ?? 0),
      opening_balance_side:
        contact.opening_balance_side ??
        (contact.type === "vendor" ? "payable" : "receivable"),
    });
    setGstinError(null);
    setNameError(null);
    setModalOpen(true);
  };

  const closeModal = useCallback(() => {
    if (saving) return;
    setModalOpen(false);
  }, [saving]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, closeModal]);

  const validateGstin = (raw: string): string | null => {
    const val = raw.trim().toUpperCase();
    if (!val) return null;
    if (!GSTIN_REGEX.test(val)) {
      return "Invalid GSTIN (expected 15 chars, e.g. 29ABCDE1234F1Z5)";
    }
    return null;
  };

  const triggerShake = () => {
    setShakeForm(true);
    setTimeout(() => setShakeForm(false), 300);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const trimmedName = form.name.trim();
    const gErr = validateGstin(form.gstin);
    const nErr = trimmedName ? null : "Contact name is required";

    setNameError(nErr);
    setGstinError(gErr);

    if (nErr || gErr) {
      triggerShake();
      return;
    }

    const parsedBalance = Number(form.opening_balance || "0");
    if (!Number.isFinite(parsedBalance)) {
      toast.show({ title: "Invalid opening balance", variant: "error" });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: trimmedName,
        type: form.type,
        phone: form.phone.trim() || null,
        whatsapp_number: form.whatsapp_number.trim() || null,
        reminders_enabled: form.reminders_enabled,
        email: form.email.trim() || null,
        gstin: form.gstin.trim() ? form.gstin.trim().toUpperCase() : null,
        pan: form.pan.trim() ? form.pan.trim().toUpperCase() : null,
        billing_address: form.billing_address.trim() || null,
        shipping_address: form.shipping_address.trim() || null,
        opening_balance: parsedBalance,
        opening_balance_side:
          form.type === "customer"
            ? "receivable"
            : form.type === "vendor"
              ? "payable"
              : form.opening_balance_side,
      };

      const url = editingContact
        ? `/api/accounting/contacts/${editingContact.id}`
        : "/api/accounting/contacts";
      const method = editingContact ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/customers");
        return;
      }

      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
      };

      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to save contact",
          variant: "error",
        });
        setSaving(false);
        return;
      }

      toast.show({
        title: editingContact ? "Contact updated" : "Contact created",
        variant: "success",
      });
      setModalOpen(false);
      setSaving(false);
      await fetchContacts();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/accounting/contacts/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/customers");
        return;
      }
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to delete contact",
          variant: "error",
        });
        setDeleting(false);
        return;
      }
      toast.show({ title: "Contact deleted", variant: "success" });
      setDeleteTarget(null);
      setDeleting(false);
      await fetchContacts();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setDeleting(false);
    }
  };

  return (
    <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
            Customers &amp; Vendors
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Manage customer and vendor profiles, GST details, and opening balances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1 sm:flex-initial sm:w-64">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, phone, GSTIN..."
              className="w-full pl-8 pr-8 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B] transition-colors"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Type Filter Segmented Control */}
          <div className="inline-flex p-0.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            {TYPE_FILTERS.map((f) => {
              const active = typeFilter === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setTypeFilter(f.value)}
                  className={`px-2.5 py-1.5 text-xs rounded-[2px] transition-all duration-150 cursor-pointer ${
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

          {canWrite && (
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Contact</span>
            </button>
          )}
        </div>
      </div>

      {/* Content Area: Loading / Empty / Table + Mobile Cards */}
      {loading ? (
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-11 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse"
            />
          ))}
        </div>
      ) : contacts.length === 0 ? (
        <div className="p-10 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-4">
          <div className="w-10 h-10 mx-auto rounded-[2px] bg-[#6B5B7B]/10 border border-[#6B5B7B]/20 text-[#6B5B7B] flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[var(--text-main)]">
              No contacts found
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {debouncedSearch || typeFilter !== "all"
                ? "Try adjusting your search or filter."
                : "Create your first customer or vendor to get started."}
            </p>
          </div>
          {!debouncedSearch && typeFilter === "all" && (
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Contact</span>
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
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">GSTIN</th>
                  <th className="py-3 px-4 text-right">Opening Balance</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {contacts.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-[var(--bg-elevated)]/50 transition-colors"
                  >
                    <td className="py-3 px-4 font-medium text-[var(--text-main)]">
                      {c.name}
                    </td>
                    <td className="py-3 px-4">
                      <ContactTypeBadge type={c.type} />
                    </td>
                    <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                      {c.phone || "—"}
                    </td>
                    <td className="py-3 px-4 text-[var(--text-muted)]">
                      {c.email || "—"}
                    </td>
                    <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                      {c.gstin || "—"}
                    </td>
                    <td className="py-3 px-4 font-mono text-right text-[var(--text-main)]">
                      {formatINR(c.opening_balance)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {(c.type === "customer" || c.type === "both") && (
                          <>
                            <Link
                              href={`/accounting/statements/receivable/${c.id}`}
                              className="px-2 py-1 text-[11px] rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[#6B5B7B]"
                            >
                              Statement
                            </Link>
                            <Link
                              href={`/accounting/reminders?contactId=${c.id}`}
                              className="px-2 py-1 text-[11px] rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[#6B5B7B]"
                            >
                              Send reminder
                            </Link>
                            <Link
                              href={`/accounting/reminders?tab=history&contactId=${c.id}`}
                              className="px-2 py-1 text-[11px] rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)]"
                            >
                              Reminder history
                            </Link>
                          </>
                        )}
                        {(c.type === "vendor" || c.type === "both") && (
                          <Link
                            href={`/accounting/statements/payable/${c.id}`}
                            className="px-2 py-1 text-[11px] rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[#6B5B7B]"
                          >
                            {c.type === "both" ? "Vendor Stmt" : "Statement"}
                          </Link>
                        )}
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer"
                            title="Edit contact"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            className="p-1.5 rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 transition-colors cursor-pointer"
                            title="Delete contact"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-3">
            {contacts.map((c) => (
              <div
                key={c.id}
                className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] transition-colors duration-150 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-main)]">
                      {c.name}
                    </p>
                    <div className="mt-1">
                      <ContactTypeBadge type={c.type} />
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(c)}
                      className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer"
                      aria-label="Edit contact"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(c)}
                      className="p-1.5 rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 transition-colors cursor-pointer"
                      aria-label="Delete contact"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-[var(--border-subtle)]">
                  <div>
                    <span className="text-[11px] text-[var(--text-muted)] block">
                      Phone
                    </span>
                    <span className="font-mono text-[var(--text-main)]">
                      {c.phone || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[var(--text-muted)] block">
                      Opening Balance
                    </span>
                    <span className="font-mono text-[var(--text-main)]">
                      {formatINR(c.opening_balance)}
                    </span>
                  </div>
                  {c.email && (
                    <div className="col-span-2">
                      <span className="text-[11px] text-[var(--text-muted)] block">
                        Email
                      </span>
                      <span className="text-[var(--text-main)] truncate block">
                        {c.email}
                      </span>
                    </div>
                  )}
                  {c.gstin && (
                    <div className="col-span-2">
                      <span className="text-[11px] text-[var(--text-muted)] block">
                        GSTIN
                      </span>
                      <span className="font-mono text-[var(--text-main)]">
                        {c.gstin}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Create / Edit Contact Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-pop-in">
          <div
            role="dialog"
            aria-modal="true"
            className={`w-full max-w-md max-h-[90vh] overflow-y-auto bg-[var(--bg-surface)] rounded-[2px] border border-[var(--border-subtle)] shadow-2xl p-6 space-y-5 ${
              shakeForm ? "animate-shake" : ""
            }`}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-sm font-bold text-[var(--text-main)]">
                {editingContact ? "Edit Contact" : "New Contact"}
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={closeModal}
                className="p-1 rounded-[2px] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)]/40 transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => {
                    setForm({ ...form, name: e.target.value });
                    if (nameError) setNameError(null);
                  }}
                  placeholder="e.g. Acme Enterprises"
                  className={`w-full px-3 py-2 text-sm rounded-[2px] border text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none transition-colors ${
                    nameError
                      ? "border-rose-500 bg-rose-500/5 focus:ring-1 focus:ring-rose-500"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  }`}
                />
                {nameError && (
                  <p className="text-[11px] text-rose-500 font-medium">
                    {nameError}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Type
                </label>
                <AccountingSelect
                  ariaLabel="Contact type"
                  value={form.type}
                  options={TYPE_OPTIONS}
                  onChange={(val) => setForm({ ...form, type: val })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    WhatsApp Number (optional override)
                  </label>
                  <input
                    type="text"
                    value={form.whatsapp_number}
                    onChange={(e) =>
                      setForm({ ...form, whatsapp_number: e.target.value })
                    }
                    placeholder="Same as phone if blank"
                    className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-main)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.reminders_enabled}
                      onChange={(e) =>
                        setForm({ ...form, reminders_enabled: e.target.checked })
                      }
                      className="rounded-[2px]"
                    />
                    <span>Payment reminders enabled</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Email
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="billing@company.in"
                    className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    WhatsApp Number (optional override)
                  </label>
                  <input
                    type="text"
                    value={form.whatsapp_number}
                    onChange={(e) =>
                      setForm({ ...form, whatsapp_number: e.target.value })
                    }
                    placeholder="Same as phone if blank"
                    className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-main)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.reminders_enabled}
                      onChange={(e) =>
                        setForm({ ...form, reminders_enabled: e.target.checked })
                      }
                      className="rounded-[2px]"
                    />
                    <span>Payment reminders enabled</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    GSTIN
                  </label>
                  <input
                    type="text"
                    maxLength={15}
                    value={form.gstin}
                    onChange={(e) => {
                      const next = e.target.value.toUpperCase();
                      setForm({ ...form, gstin: next });
                      setGstinError(validateGstin(next));
                    }}
                    placeholder="29ABCDE1234F1Z5"
                    className={`w-full px-3 py-2 text-sm font-mono rounded-[2px] border text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none transition-colors ${
                      gstinError
                        ? "border-rose-500 bg-rose-500/5 focus:ring-1 focus:ring-rose-500"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                    }`}
                  />
                  {gstinError && (
                    <p className="text-[11px] text-rose-500 font-medium">
                      {gstinError}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    PAN
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={form.pan}
                    onChange={(e) =>
                      setForm({ ...form, pan: e.target.value.toUpperCase() })
                    }
                    placeholder="ABCDE1234F"
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Opening Balance (₹)
                </label>
                <div className={form.type === "both" ? "grid grid-cols-1 sm:grid-cols-2 gap-2.5" : ""}>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.opening_balance}
                    onChange={(e) =>
                      setForm({ ...form, opening_balance: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                  {form.type === "both" && (
                    <AccountingSelect
                      ariaLabel="Opening balance side"
                      value={form.opening_balance_side}
                      options={OPENING_SIDE_OPTIONS}
                      onChange={(val) =>
                        setForm({ ...form, opening_balance_side: val })
                      }
                    />
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {form.type === "customer"
                    ? "Amount they owe you"
                    : form.type === "vendor"
                      ? "Amount you owe them"
                      : "Positive balance at start of books."}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Billing Address
                </label>
                <textarea
                  rows={2}
                  value={form.billing_address}
                  onChange={(e) =>
                    setForm({ ...form, billing_address: e.target.value })
                  }
                  placeholder="Street, City, State, PIN"
                  className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Shipping Address
                </label>
                <textarea
                  rows={2}
                  value={form.shipping_address}
                  onChange={(e) =>
                    setForm({ ...form, shipping_address: e.target.value })
                  }
                  placeholder="Leave blank if same as billing"
                  className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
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
                  <span>
                    {editingContact ? "Save Changes" : "Create Contact"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete contact?"
        description={`Are you sure you want to delete "${deleteTarget?.name || ""}"? This removes the contact from active lists.`}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </main>
  );
}
