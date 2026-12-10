"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  Loader2,
  Search,
  UserPlus,
  X,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { formatINR, localTodayIso } from "@/components/accounting/format";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";

export type PaymentDirection = "received" | "paid";
export type PaymentMethod =
  | "cash"
  | "upi"
  | "bank_transfer"
  | "card"
  | "cheque"
  | "other";

export interface PaymentRecord {
  id: string;
  direction: PaymentDirection;
  contact_id: string | null;
  contact_name: string | null;
  invoice_id: string | null;
  bill_id?: string | null;
  bill_number?: string | null;
  credit_note_id?: string | null;
  vendor_credit_id?: string | null;
  amount: number;
  payment_date: string;
  method: PaymentMethod;
  reference: string | null;
  notes: string | null;
}

export interface PaymentModalPreset {
  direction?: PaymentDirection;
  contact_id?: string;
  invoice_id?: string;
  bill_id?: string;
  credit_note_id?: string;
  vendor_credit_id?: string;
  amount?: number;
}

interface ContactOption {
  id: string;
  name: string;
  type: "customer" | "vendor" | "both";
}

interface InvoiceOption {
  id: string;
  invoice_number: string;
  status: string;
  total: number;
  amount_paid: number;
}

interface BillOption {
  id: string;
  bill_number: string;
  internal_number: string;
  status: string;
  total: number;
  amount_paid: number;
}

const DIRECTION_OPTIONS: { value: PaymentDirection; label: string }[] = [
  { value: "received", label: "Received from customer" },
  { value: "paid", label: "Paid to vendor" },
];

export const PAYMENT_METHOD_OPTIONS: {
  value: PaymentMethod;
  label: string;
}[] = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "card", label: "Card" },
  { value: "cheque", label: "Cheque" },
  { value: "other", label: "Other" },
];

export function RecordPaymentModal(props: {
  open: boolean;
  editingPayment?: PaymentRecord | null;
  preset?: PaymentModalPreset | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  if (!props.open) return null;
  const modalKey =
    props.editingPayment?.id ||
    `${props.preset?.direction || "received"}:${props.preset?.contact_id || ""}:${props.preset?.invoice_id || ""}:${props.preset?.bill_id || ""}`;
  return <RecordPaymentModalInner key={modalKey} {...props} />;
}

function RecordPaymentModalInner({
  open,
  editingPayment,
  preset,
  onClose,
  onSaved,
}: {
  open: boolean;
  editingPayment?: PaymentRecord | null;
  preset?: PaymentModalPreset | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const router = useRouter();
  const toast = useToast();

  const [direction, setDirection] = useState<PaymentDirection>(
    editingPayment ? editingPayment.direction : preset?.direction || "received"
  );
  const [contactId, setContactId] = useState<string>(
    editingPayment ? editingPayment.contact_id || "" : preset?.contact_id || ""
  );
  const [invoiceId, setInvoiceId] = useState<string>(
    editingPayment ? editingPayment.invoice_id || "" : preset?.invoice_id || ""
  );
  const [billId, setBillId] = useState<string>(
    editingPayment ? editingPayment.bill_id || "" : preset?.bill_id || ""
  );
  const [creditNoteId] = useState<string>(
    editingPayment ? editingPayment.credit_note_id || "" : preset?.credit_note_id || ""
  );
  const [vendorCreditId] = useState<string>(
    editingPayment ? editingPayment.vendor_credit_id || "" : preset?.vendor_credit_id || ""
  );
  const [amount, setAmount] = useState<string>(
    editingPayment
      ? String(editingPayment.amount)
      : preset?.amount !== undefined && preset.amount > 0
      ? String(fromPaiseNumber(toPaise(preset.amount)))
      : ""
  );
  const [method, setMethod] = useState<PaymentMethod>(
    editingPayment ? editingPayment.method : "upi"
  );
  const [paymentDate, setPaymentDate] = useState<string>(
    editingPayment ? editingPayment.payment_date.slice(0, 10) : ""
  );
  const [reference, setReference] = useState<string>(
    editingPayment ? editingPayment.reference || "" : ""
  );
  const [notes, setNotes] = useState<string>(
    editingPayment ? editingPayment.notes || "" : ""
  );

  const [bankAccountId, setBankAccountId] = useState<string>("");
  const [cashBankAccounts, setCashBankAccounts] = useState<
    Array<{ id: string; code: string; name: string; subtype: string | null }>
  >([]);
  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [invoices, setInvoices] = useState<InvoiceOption[]>([]);
  const [bills, setBills] = useState<BillOption[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [loadingBills, setLoadingBills] = useState(false);

  const [contactOpen, setContactOpen] = useState(false);
  const [contactSearch, setContactSearch] = useState("");
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickName, setQuickName] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);
  const contactRef = useRef<HTMLDivElement>(null);

  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const invoiceRef = useRef<HTMLDivElement>(null);

  const [amountError, setAmountError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [saving, setSaving] = useState(false);

  // Load contacts when modal opens
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetch("/api/accounting/contacts?limit=100&active=true", { signal: controller.signal })
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        const data = (await res.json()) as {
          success?: boolean;
          contacts?: ContactOption[];
        };
        if (data?.success) setContacts(data.contacts || []);
        if (!editingPayment) {
          setPaymentDate((prev) => prev || localTodayIso());
        }
      })
      .catch(() => {});
    fetch("/api/accounting/accounts?type=asset&active=true", { signal: controller.signal })
      .then(async (res) => {
        const data = (await res.json()) as {
          success?: boolean;
          accounts?: Array<{ id: string; code: string; name: string; subtype: string | null }>;
        };
        if (data?.success) {
          setCashBankAccounts(
            (data.accounts || []).filter((a) =>
              ["cash", "bank", "upi"].includes(a.subtype || "")
            )
          );
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [open, editingPayment, router]);

  // Load contact's unpaid/partially-paid/draft invoices when contactId changes
  useEffect(() => {
    if (!open || direction !== "received" || !contactId) {
      return;
    }
    const controller = new AbortController();
    fetch(`/api/accounting/invoices?contact_id=${contactId}&limit=100`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        const data = (await res.json()) as {
          success?: boolean;
          invoices?: InvoiceOption[];
        };
        if (data?.success) {
          const eligible = (data.invoices || []).filter(
            (inv) =>
              inv.status === "sent" ||
              inv.status === "partially_paid" ||
              inv.id === editingPayment?.invoice_id ||
              inv.id === preset?.invoice_id
          );
          setInvoices(eligible);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoadingInvoices(false);
      });
    return () => controller.abort();
  }, [
    open,
    direction,
    contactId,
    editingPayment?.invoice_id,
    preset?.invoice_id,
    router,
  ]);

  useEffect(() => {
    if (!open || direction !== "paid" || !contactId) {
      return;
    }
    const controller = new AbortController();
    fetch(`/api/accounting/bills?contactId=${contactId}&limit=100`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        const data = (await res.json()) as {
          success?: boolean;
          bills?: BillOption[];
        };
        if (data?.success) {
          const eligible = (data.bills || []).filter(
            (b) =>
              b.status === "open" ||
              b.status === "partially_paid" ||
              b.id === editingPayment?.bill_id ||
              b.id === preset?.bill_id
          );
          setBills(eligible);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoadingBills(false);
      });
    return () => controller.abort();
  }, [
    open,
    direction,
    contactId,
    editingPayment?.bill_id,
    preset?.bill_id,
    router,
  ]);

  // Outside click handlers
  useEffect(() => {
    if (!contactOpen && !invoiceOpen) return;
    const onDown = (e: MouseEvent) => {
      if (
        contactOpen &&
        contactRef.current &&
        !contactRef.current.contains(e.target as Node)
      ) {
        setContactOpen(false);
      }
      if (
        invoiceOpen &&
        invoiceRef.current &&
        !invoiceRef.current.contains(e.target as Node)
      ) {
        setInvoiceOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [contactOpen, invoiceOpen]);

  const handleClose = useCallback(() => {
    if (!saving) onClose();
  }, [saving, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, handleClose]);

  const eligibleContacts = useMemo(() => {
    const allowed = vendorCreditId
      ? ["vendor", "both"]
      : creditNoteId
        ? ["customer", "both"]
        : direction === "received"
          ? ["customer", "both"]
          : ["vendor", "both"];
    const byDirection = contacts.filter((c) => allowed.includes(c.type));
    const q = contactSearch.trim().toLowerCase();
    if (!q) return byDirection;
    return byDirection.filter((c) => c.name.toLowerCase().includes(q));
  }, [contacts, direction, contactSearch, vendorCreditId, creditNoteId]);

  const filteredInvoices = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase();
    if (!q) return invoices;
    return invoices.filter((i) => i.invoice_number.toLowerCase().includes(q));
  }, [invoices, invoiceSearch]);

  const filteredBills = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase();
    if (!q) return bills;
    return bills.filter(
      (b) =>
        b.bill_number.toLowerCase().includes(q) ||
        b.internal_number.toLowerCase().includes(q)
    );
  }, [bills, invoiceSearch]);

  const selectedContact = contacts.find((c) => c.id === contactId);
  const selectedInvoice =
    direction === "received"
      ? invoices.find((i) => i.id === invoiceId)
      : undefined;
  const selectedBill =
    direction === "paid" ? bills.find((b) => b.id === billId) : undefined;

  const maxAllowedForInvoice = useMemo(() => {
    if (selectedInvoice) {
      const baseDuePaise = Math.max(
        0,
        toPaise(selectedInvoice.total) - toPaise(selectedInvoice.amount_paid)
      );
      if (
        editingPayment &&
        editingPayment.invoice_id === selectedInvoice.id
      ) {
        return fromPaiseNumber(baseDuePaise + toPaise(editingPayment.amount));
      }
      return fromPaiseNumber(baseDuePaise);
    }
    if (selectedBill) {
      const baseDuePaise = Math.max(
        0,
        toPaise(selectedBill.total) - toPaise(selectedBill.amount_paid)
      );
      if (editingPayment && editingPayment.bill_id === selectedBill.id) {
        return fromPaiseNumber(baseDuePaise + toPaise(editingPayment.amount));
      }
      return fromPaiseNumber(baseDuePaise);
    }
    return null;
  }, [selectedInvoice, selectedBill, editingPayment]);

  const handleQuickAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickName.trim() || quickSaving) return;
    setQuickSaving(true);
    try {
      const res = await fetch("/api/accounting/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: direction === "received" ? "customer" : "vendor",
          name: quickName.trim(),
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
          title: data.error || "Failed to add contact",
          variant: "error",
        });
        setQuickSaving(false);
        return;
      }
      setContacts((prev) => [data.contact!, ...prev]);
      setContactId(data.contact.id);
      setInvoiceId("");
      setQuickName("");
      setQuickAddOpen(false);
      setContactOpen(false);
      toast.show({ title: "Contact added", variant: "success" });
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setQuickSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    let numAmount = 0;
    try {
      numAmount = fromPaiseNumber(toPaise(amount));
    } catch {
      numAmount = 0;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setAmountError("Amount must be greater than 0");
      setShake(true);
      setTimeout(() => setShake(false), 300);
      return;
    }

    if (
      maxAllowedForInvoice !== null &&
      numAmount > maxAllowedForInvoice
    ) {
      setAmountError(
        `Amount cannot exceed balance due (${formatINR(maxAllowedForInvoice)})`
      );
      setShake(true);
      setTimeout(() => setShake(false), 300);
      return;
    }

    setSaving(true);
    try {
      const linkedInvId =
        direction === "received" && invoiceId ? invoiceId : null;
      const linkedBillId =
        direction === "paid" && billId ? billId : null;
      const linkedCreditNoteId =
        direction === "paid" && creditNoteId ? creditNoteId : null;
      const linkedVendorCreditId =
        direction === "received" && vendorCreditId ? vendorCreditId : null;
      const payload = {
        direction,
        contact_id: contactId || null,
        invoice_id: linkedInvId,
        bill_id: linkedBillId,
        credit_note_id: linkedCreditNoteId,
        vendor_credit_id: linkedVendorCreditId,
        amount: numAmount,
        payment_date: paymentDate || localTodayIso(),
        method,
        bank_account_id: bankAccountId || null,
        reference: reference.trim() || null,
        notes: notes.trim() || null,
      };

      const url = editingPayment
        ? `/api/accounting/payments/${editingPayment.id}`
        : "/api/accounting/payments";
      const httpMethod = editingPayment ? "PATCH" : "POST";

      const res = await fetch(url, {
        method: httpMethod,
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
          title: data.error || "Failed to save payment",
          variant: "error",
        });
        setSaving(false);
        return;
      }

      let toastTitle = editingPayment ? "Payment updated" : "Payment recorded";
      if (linkedInvId) {
        try {
          const invRes = await fetch(`/api/accounting/invoices/${linkedInvId}`);
          const invData = (await invRes.json()) as {
            success?: boolean;
            invoice?: { invoice_number: string; status: string };
          };
          if (invData?.success && invData.invoice) {
            const label = invData.invoice.status.replace("_", " ");
            toastTitle = `${toastTitle} — Invoice ${invData.invoice.invoice_number} marked as ${label}`;
          }
        } catch {}
      }

      toast.show({ title: toastTitle, variant: "success" });
      setSaving(false);
      onSaved();
      onClose();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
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
            {editingPayment ? "Edit Payment" : "Record Payment"}
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={handleClose}
            className="p-1.5 rounded-[2px] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)]/40 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Direction (Required first field) */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Direction <span className="text-rose-500">*</span>
            </label>
            <AccountingSelect
              ariaLabel="Payment direction"
              value={direction}
              options={DIRECTION_OPTIONS}
              onChange={(val) => {
                setDirection(val);
                setContactId("");
                setInvoiceId("");
                setInvoices([]);
                setAmountError(null);
              }}
            />
          </div>

          {/* Searchable Contact Picker + Quick Add */}
          <div className="space-y-1.5" ref={contactRef}>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                {vendorCreditId
                  ? "Vendor"
                  : creditNoteId
                    ? "Customer"
                    : direction === "received"
                      ? "Customer"
                      : "Vendor"}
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
                onClick={() => setContactOpen((p) => !p)}
                className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:border-[#6B5B7B] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B] cursor-pointer text-left min-h-[40px]"
              >
                <span className="truncate">
                  {selectedContact
                    ? selectedContact.name
                    : `Select ${direction === "received" ? "customer" : "vendor"} (optional)...`}
                </span>
                <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              </button>

              {contactOpen && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-lg p-1.5 z-40 animate-pop-in space-y-1">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      autoFocus
                      value={contactSearch}
                      onChange={(e) => setContactSearch(e.target.value)}
                      placeholder="Search contacts..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-0.5">
                    {eligibleContacts.length === 0 ? (
                      <p className="px-2.5 py-2 text-xs text-[var(--text-muted)]">
                        No matching contacts.
                      </p>
                    ) : (
                      eligibleContacts.map((c) => {
                        const selected = c.id === contactId;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setContactId(c.id);
                              setInvoiceId("");
                              if (direction === "received") {
                                setLoadingInvoices(true);
                              }
                              setContactOpen(false);
                            }}
                            className={`w-full px-2.5 py-1.5 text-xs rounded-[2px] cursor-pointer flex items-center justify-between text-left ${
                              selected
                                ? "bg-[#6B5B7B]/15 text-[#6B5B7B] font-semibold"
                                : "hover:bg-[#6B5B7B]/10 hover:text-[#6B5B7B] text-[var(--text-main)]"
                            }`}
                          >
                            <span className="truncate">{c.name}</span>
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

            {quickAddOpen && (
              <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[var(--bg-elevated)]/50 flex items-center gap-2 animate-slide-down">
                <input
                  type="text"
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  placeholder="Contact name *"
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                />
                <button
                  type="button"
                  disabled={!quickName.trim() || quickSaving}
                  onClick={handleQuickAddContact}
                  className="px-3 py-1.5 text-xs font-medium rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white cursor-pointer disabled:opacity-50"
                >
                  {quickSaving ? "Saving..." : "Add"}
                </button>
              </div>
            )}
          </div>

          {/* Optional Link to Bill (when direction=paid and contact selected) */}
          {direction === "paid" && contactId && (
            <div className="space-y-1.5" ref={invoiceRef}>
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Link to Bill (optional)
              </label>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setInvoiceOpen((p) => !p)}
                  className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:border-[#6B5B7B] focus:outline-none focus:border-[#6B5B7B] cursor-pointer text-left min-h-[40px]"
                >
                  <span className="truncate font-mono text-xs">
                    {loadingBills
                      ? "Loading bills..."
                      : selectedBill
                      ? `${selectedBill.bill_number} (Due: ${formatINR(
                          maxAllowedForInvoice
                        )})`
                      : "None (vendor advance / unlinked payment)"}
                  </span>
                  <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                </button>

                {invoiceOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-lg p-1.5 z-40 animate-pop-in space-y-1">
                    <input
                      type="text"
                      autoFocus
                      value={invoiceSearch}
                      onChange={(e) => setInvoiceSearch(e.target.value)}
                      placeholder="Search bill #..."
                      className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                    />
                    <div className="max-h-40 overflow-y-auto space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setBillId("");
                          setAmountError(null);
                          setInvoiceOpen(false);
                        }}
                        className="w-full px-2.5 py-1.5 text-xs rounded-[2px] hover:bg-[#6B5B7B]/10 text-left text-[var(--text-muted)] cursor-pointer"
                      >
                        None (vendor advance)
                      </button>
                      {filteredBills.map((b) => {
                        const due = fromPaiseNumber(
                          Math.max(0, toPaise(b.total) - toPaise(b.amount_paid))
                        );
                        const selected = b.id === billId;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              setBillId(b.id);
                              if (!amount) setAmount(String(due));
                              setAmountError(null);
                              setInvoiceOpen(false);
                            }}
                            className={`w-full px-2.5 py-1.5 text-xs rounded-[2px] cursor-pointer flex items-center justify-between text-left ${
                              selected
                                ? "bg-[#6B5B7B]/15 text-[#6B5B7B] font-semibold"
                                : "hover:bg-[#6B5B7B]/10 text-[var(--text-main)]"
                            }`}
                          >
                            <span className="font-mono">
                              {b.bill_number}
                            </span>
                            <span className="font-mono text-[11px] text-[var(--text-muted)]">
                              Due: {formatINR(due)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              {maxAllowedForInvoice !== null && (
                <p className="text-[11px] text-[var(--text-muted)] font-mono">
                  Balance due: {formatINR(maxAllowedForInvoice)}
                </p>
              )}
            </div>
          )}

          {/* Optional Link to Invoice (only when direction=received and contact selected) */}
          {direction === "received" && contactId && (
            <div className="space-y-1.5" ref={invoiceRef}>
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Link to Invoice (optional)
              </label>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setInvoiceOpen((p) => !p)}
                  className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:border-[#6B5B7B] focus:outline-none focus:border-[#6B5B7B] cursor-pointer text-left min-h-[40px]"
                >
                  <span className="truncate font-mono text-xs">
                    {loadingInvoices
                      ? "Loading invoices..."
                      : selectedInvoice
                      ? `${selectedInvoice.invoice_number} (Due: ${formatINR(
                          maxAllowedForInvoice
                        )})`
                      : "None (unlinked advance/payment)"}
                  </span>
                  <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                </button>

                {invoiceOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-lg p-1.5 z-40 animate-pop-in space-y-1">
                    <input
                      type="text"
                      autoFocus
                      value={invoiceSearch}
                      onChange={(e) => setInvoiceSearch(e.target.value)}
                      placeholder="Search invoice #..."
                      className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                    />
                    <div className="max-h-40 overflow-y-auto space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setInvoiceId("");
                          setAmountError(null);
                          setInvoiceOpen(false);
                        }}
                        className="w-full px-2.5 py-1.5 text-xs rounded-[2px] hover:bg-[#6B5B7B]/10 text-left text-[var(--text-muted)] cursor-pointer"
                      >
                        None (no linked invoice)
                      </button>
                      {filteredInvoices.map((inv) => {
                        const due = fromPaiseNumber(
                          Math.max(0, toPaise(inv.total) - toPaise(inv.amount_paid))
                        );
                        const selected = inv.id === invoiceId;
                        return (
                          <button
                            key={inv.id}
                            type="button"
                            onClick={() => {
                              setInvoiceId(inv.id);
                              if (!amount) setAmount(String(due));
                              setAmountError(null);
                              setInvoiceOpen(false);
                            }}
                            className={`w-full px-2.5 py-1.5 text-xs rounded-[2px] cursor-pointer flex items-center justify-between text-left ${
                              selected
                                ? "bg-[#6B5B7B]/15 text-[#6B5B7B] font-semibold"
                                : "hover:bg-[#6B5B7B]/10 text-[var(--text-main)]"
                            }`}
                          >
                            <span className="font-mono">
                              {inv.invoice_number}
                            </span>
                            <span className="font-mono text-[11px] text-[var(--text-muted)]">
                              Due: {formatINR(due)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              {maxAllowedForInvoice !== null && (
                <p className="text-[11px] text-[var(--text-muted)] font-mono">
                  Balance due: {formatINR(maxAllowedForInvoice)}
                </p>
              )}
            </div>
          )}

          {/* Amount & Date */}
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
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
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
                Payment Date
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
              />
            </div>
          </div>

          {/* Method & Reference */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Method
              </label>
              <AccountingSelect
                ariaLabel="Payment method"
                value={method}
                options={PAYMENT_METHOD_OPTIONS}
                onChange={(val) => setMethod(val)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Reference
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="UTR / Cheque #"
                className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B]"
              />
            </div>
          </div>

          {/* Paid from / Deposited to */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Paid from / Deposited to
            </label>
            <AccountingSelect
              ariaLabel="Bank or cash account"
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

          {/* Notes */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional payment notes"
              className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              disabled={saving}
              onClick={handleClose}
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
              <span>{editingPayment ? "Save Changes" : "Record Payment"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
