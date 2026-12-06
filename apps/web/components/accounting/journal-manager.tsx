"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeftRight,
  BookOpen,
  Edit3,
  ExternalLink,
  Loader2,
  Plus,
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
import { fromPaise, toPaise } from "@/lib/accounting/money";

interface LedgerEntrySummary {
  id: string;
  entry_number: string;
  entry_date: string;
  narration: string;
  source_type: string;
  voucher_type: string;
  is_reversal: boolean;
  reversed_by_entry_id: string | null;
  total_debit: string;
  total_credit: string;
  line_count: number;
}

interface AccountOption {
  id: string;
  code: string;
  name: string;
  type: "asset" | "liability" | "equity" | "income" | "expense";
  subtype: string | null;
}

interface ContactOption {
  id: string;
  name: string;
}

interface TransferRecord {
  id: string;
  from_account_id: string;
  to_account_id: string;
  from_account_name: string | null;
  to_account_name: string | null;
  amount: number;
  transfer_date: string;
  notes: string | null;
}

interface JournalLineInput {
  key: string;
  accountId: string;
  side: "debit" | "credit";
  amount: string;
  contactId: string;
  narration: string;
}

const TYPE_GROUP_LABEL: Record<string, string> = {
  asset: "Asset",
  liability: "Liability",
  equity: "Equity",
  income: "Income",
  expense: "Expense",
};

export function JournalManager() {
  const router = useRouter();
  const toast = useToast();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canEdit = role === "owner" || role === "accountant";
  const canDelete = role === "owner";

  const [tab, setTab] = useState<"journal" | "transfers">("journal");
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [contacts, setContacts] = useState<ContactOption[]>([]);

  // Journal Entries state
  const [entries, setEntries] = useState<LedgerEntrySummary[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(true);
  const [journalModalOpen, setJournalModalOpen] = useState(false);
  const [entryDate, setEntryDate] = useState("");
  const [narration, setNarration] = useState("");
  const [accountSearch, setAccountSearch] = useState("");
  const [lines, setLines] = useState<JournalLineInput[]>([]);
  const [savingJournal, setSavingJournal] = useState(false);

  // Transfers state
  const [transfers, setTransfers] = useState<TransferRecord[]>([]);
  const [loadingTransfers, setLoadingTransfers] = useState(true);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [editingTransfer, setEditingTransfer] = useState<TransferRecord | null>(null);
  const [fromAccountId, setFromAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferDate, setTransferDate] = useState("");
  const [transferNotes, setTransferNotes] = useState("");
  const [savingTransfer, setSavingTransfer] = useState(false);
  const [deleteTransferTarget, setDeleteTransferTarget] = useState<TransferRecord | null>(null);
  const [deletingTransfer, setDeletingTransfer] = useState(false);

  const loadMetadata = useCallback(async () => {
    try {
      const [aRes, cRes] = await Promise.all([
        fetch("/api/accounting/accounts?active=true"),
        fetch("/api/accounting/contacts?limit=100&active=true"),
      ]);
      const [aData, cData] = await Promise.all([aRes.json(), cRes.json()]);
      if (aData?.success) setAccounts(aData.accounts || []);
      if (cData?.success) setContacts(cData.contacts || []);
    } catch {}
  }, []);

  const loadEntries = useCallback(async () => {
    setLoadingEntries(true);
    try {
      const res = await fetch("/api/accounting/ledger/entries?sourceType=manual&limit=50");
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/journal");
        return;
      }
      const data = await res.json();
      if (data?.success) setEntries(data.entries || []);
    } catch {
      toast.show({ title: "Failed to load journal entries", variant: "error" });
    } finally {
      setLoadingEntries(false);
    }
  }, [router, toast]);

  const loadTransfers = useCallback(async () => {
    setLoadingTransfers(true);
    try {
      const res = await fetch("/api/accounting/transfers?limit=50");
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/journal");
        return;
      }
      const data = await res.json();
      if (data?.success) setTransfers(data.transfers || []);
    } catch {
      toast.show({ title: "Failed to load transfers", variant: "error" });
    } finally {
      setLoadingTransfers(false);
    }
  }, [router, toast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadMetadata();
      void loadEntries();
      void loadTransfers();
    }, 0);
    return () => clearTimeout(t);
  }, [loadEntries, loadMetadata, loadTransfers]);

  const filteredAccountOptions: SelectOption<string>[] = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    const list = q
      ? accounts.filter(
          (a) =>
            a.code.toLowerCase().includes(q) ||
            a.name.toLowerCase().includes(q) ||
            a.type.toLowerCase().includes(q)
        )
      : accounts;
    return [
      { value: "", label: "Select account..." },
      ...list.map((a) => ({
        value: a.id,
        label: `[${TYPE_GROUP_LABEL[a.type] || a.type}] ${a.code} — ${a.name}`,
      })),
    ];
  }, [accountSearch, accounts]);

  const cashBankAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.type === "asset" &&
          (a.subtype === "cash" || a.subtype === "bank" || a.subtype === "upi")
      ),
    [accounts]
  );

  const transferAccountOptions: SelectOption<string>[] = useMemo(
    () =>
      cashBankAccounts.map((a) => ({
        value: a.id,
        label: `${a.code} — ${a.name}`,
      })),
    [cashBankAccounts]
  );

  const contactOptions: SelectOption<string>[] = useMemo(
    () => [
      { value: "", label: "No contact" },
      ...contacts.map((c) => ({ value: c.id, label: c.name })),
    ],
    [contacts]
  );

  const accountById = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const journalTotals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    let valid = lines.length >= 2 && narration.trim().length > 0;
    for (const l of lines) {
      if (!l.accountId) valid = false;
      try {
        const p = toPaise(l.amount.trim() || "0");
        if (p <= 0) valid = false;
        if (l.side === "debit") debit += p;
        else credit += p;
      } catch {
        valid = false;
      }
    }
    return {
      debit,
      credit,
      diff: debit - credit,
      canSave: valid && debit > 0 && debit === credit,
    };
  }, [lines, narration]);

  const openNewJournal = () => {
    setEntryDate(new Date().toISOString().slice(0, 10));
    setNarration("");
    setAccountSearch("");
    setLines([
      { key: "l1", accountId: "", side: "debit", amount: "", contactId: "", narration: "" },
      { key: "l2", accountId: "", side: "credit", amount: "", contactId: "", narration: "" },
    ]);
    setJournalModalOpen(true);
  };

  const handleSaveJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !journalTotals.canSave || savingJournal) return;
    setSavingJournal(true);
    try {
      const res = await fetch("/api/accounting/ledger/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entry_date: entryDate,
          narration: narration.trim(),
          lines: lines.map((l) => ({
            accountId: l.accountId,
            debit: l.side === "debit" ? l.amount.trim() : "0",
            credit: l.side === "credit" ? l.amount.trim() : "0",
            contactId: l.contactId || null,
            narration: l.narration.trim() || null,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to post entry", variant: "error" });
        return;
      }
      toast.show({ title: "Journal entry posted", variant: "success" });
      setJournalModalOpen(false);
      await loadEntries();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setSavingJournal(false);
    }
  };

  const openNewTransfer = () => {
    setEditingTransfer(null);
    setFromAccountId(cashBankAccounts[0]?.id || "");
    setToAccountId(cashBankAccounts[1]?.id || cashBankAccounts[0]?.id || "");
    setTransferAmount("");
    setTransferDate(new Date().toISOString().slice(0, 10));
    setTransferNotes("");
    setTransferModalOpen(true);
  };

  const openEditTransfer = (t: TransferRecord) => {
    setEditingTransfer(t);
    setFromAccountId(t.from_account_id);
    setToAccountId(t.to_account_id);
    setTransferAmount(String(t.amount));
    setTransferDate(t.transfer_date.slice(0, 10));
    setTransferNotes(t.notes || "");
    setTransferModalOpen(true);
  };

  const handleSaveTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || savingTransfer) return;
    if (fromAccountId === toAccountId) {
      toast.show({ title: "Source and destination must be different", variant: "error" });
      return;
    }
    setSavingTransfer(true);
    try {
      const url = editingTransfer
        ? `/api/accounting/transfers/${editingTransfer.id}`
        : "/api/accounting/transfers";
      const method = editingTransfer ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from_account_id: fromAccountId,
          to_account_id: toAccountId,
          amount: transferAmount.trim(),
          transfer_date: transferDate,
          notes: transferNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to save transfer", variant: "error" });
        return;
      }
      toast.show({
        title: editingTransfer ? "Transfer updated" : "Transfer recorded",
        variant: "success",
      });
      setTransferModalOpen(false);
      await loadTransfers();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setSavingTransfer(false);
    }
  };

  const handleDeleteTransfer = async () => {
    if (!deleteTransferTarget || !canDelete || deletingTransfer) return;
    setDeletingTransfer(true);
    try {
      const res = await fetch(`/api/accounting/transfers/${deleteTransferTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to delete transfer", variant: "error" });
        return;
      }
      toast.show({ title: "Transfer deleted", variant: "success" });
      setDeleteTransferTarget(null);
      await loadTransfers();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setDeletingTransfer(false);
    }
  };

  return (
    <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-main)] flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#6B5B7B]" />
            <span>Journal &amp; Contra Transfers</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Immutable double-entry manual journals and cash/bank/UPI transfers
          </p>
        </div>

        {canEdit && (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            {tab === "journal" ? (
              <button
                type="button"
                onClick={openNewJournal}
                className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>New journal entry</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openNewTransfer}
                className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>New transfer</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setTab("journal")}
          className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
            tab === "journal"
              ? "border-[#6B5B7B] text-[#6B5B7B]"
              : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]"
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Journal Entries</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("transfers")}
          className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
            tab === "transfers"
              ? "border-[#6B5B7B] text-[#6B5B7B]"
              : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]"
          }`}
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span>Contra Transfers</span>
        </button>
      </div>

      {tab === "journal" ? (
        loadingEntries ? (
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-12 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-[#6B5B7B] mx-auto mb-2" />
            <p className="text-xs text-[var(--text-muted)]">Loading journal entries...</p>
          </div>
        ) : entries.length === 0 ? (
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-12 text-center space-y-2">
            <BookOpen className="w-8 h-8 text-[var(--text-faint)] mx-auto" />
            <p className="text-sm font-medium text-[var(--text-main)]">No journal entries yet</p>
          </div>
        ) : (
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xs overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2.5 px-4 w-28">Date</th>
                  <th className="py-2.5 px-4 w-24">Entry #</th>
                  <th className="py-2.5 px-4">Narration</th>
                  <th className="py-2.5 px-4 w-32 text-right">Total</th>
                  <th className="py-2.5 px-4 w-28">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {entries.map((entry) => {
                  const isActive = !entry.reversed_by_entry_id;
                  return (
                    <tr key={entry.id} className="hover:bg-[var(--bg-elevated)]/60">
                      <td className="py-2.5 px-4 font-mono text-[var(--text-muted)]">
                        {entry.entry_date}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold">
                        <Link
                          href={`/accounting/journal/${entry.id}`}
                          className="text-[#6B5B7B] hover:underline inline-flex items-center gap-1"
                        >
                          <span>#{entry.entry_number}</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      </td>
                      <td className="py-2.5 px-4 text-[var(--text-main)]">
                        <Link
                          href={`/accounting/journal/${entry.id}`}
                          className="hover:underline"
                        >
                          {entry.narration}
                        </Link>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-[var(--text-main)]">
                        ₹{entry.total_debit}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded-[2px] ${
                            isActive
                              ? "bg-emerald-500/10 text-emerald-600"
                              : "bg-amber-500/15 text-amber-600"
                          }`}
                        >
                          {isActive ? "Active" : "Reversed"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : loadingTransfers ? (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-12 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#6B5B7B] mx-auto mb-2" />
          <p className="text-xs text-[var(--text-muted)]">Loading transfers...</p>
        </div>
      ) : transfers.length === 0 ? (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-12 text-center space-y-2">
          <ArrowLeftRight className="w-8 h-8 text-[var(--text-faint)] mx-auto" />
          <p className="text-sm font-medium text-[var(--text-main)]">No contra transfers yet</p>
        </div>
      ) : (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xs overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-2.5 px-4 w-28">Date</th>
                <th className="py-2.5 px-4">From</th>
                <th className="py-2.5 px-4">To</th>
                <th className="py-2.5 px-4">Notes</th>
                <th className="py-2.5 px-4 w-32 text-right">Amount</th>
                {(canEdit || canDelete) && (
                  <th className="py-2.5 px-4 w-24 text-right">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {transfers.map((t) => (
                <tr key={t.id} className="hover:bg-[var(--bg-elevated)]/60">
                  <td className="py-2.5 px-4 font-mono text-[var(--text-muted)]">
                    {formatIsoDate(t.transfer_date)}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-[var(--text-main)]">
                    {t.from_account_name || "Source"}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-[var(--text-main)]">
                    {t.to_account_name || "Destination"}
                  </td>
                  <td className="py-2.5 px-4 text-[var(--text-muted)]">
                    {t.notes || "—"}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold text-[var(--text-main)]">
                    {formatINR(t.amount)}
                  </td>
                  {(canEdit || canDelete) && (
                    <td className="py-2.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditTransfer(t)}
                            className="p-1.5 rounded-[2px] text-[var(--text-muted)] hover:text-[#6B5B7B] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTransferTarget(t)}
                            className="p-1.5 rounded-[2px] text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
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
      )}

      {/* New Journal Entry Modal */}
      {journalModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !savingJournal && setJournalModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--text-main)]">
                New journal entry
              </h2>
              <button
                type="button"
                onClick={() => !savingJournal && setJournalModalOpen(false)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveJournal(e)}
              className="p-5 space-y-4 overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                    Narration *
                  </label>
                  <input
                    type="text"
                    value={narration}
                    onChange={(e) => setNarration(e.target.value)}
                    placeholder="e.g. Monthly depreciation adjustment"
                    className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  />
                </div>
              </div>

              <div>
                <input
                  type="text"
                  value={accountSearch}
                  onChange={(e) => setAccountSearch(e.target.value)}
                  placeholder="Filter account dropdowns by code, name, or type..."
                  className="w-full px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                />
              </div>

              <div className="space-y-2.5">
                {lines.map((row, idx) => {
                  const selectedAcc = accountById.get(row.accountId);
                  const needsContact =
                    selectedAcc?.subtype === "receivable" ||
                    selectedAcc?.subtype === "payable";
                  return (
                    <div
                      key={row.key}
                      className="p-2.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 space-y-2"
                    >
                      <div className="grid grid-cols-12 gap-2 items-center">
                        <div className="col-span-5">
                          <AccountingSelect
                            value={row.accountId}
                            options={filteredAccountOptions}
                            onChange={(val) =>
                              setLines((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, accountId: val, contactId: "" } : r
                                )
                              )
                            }
                          />
                        </div>
                        <div className="col-span-2">
                          <AccountingSelect
                            value={row.side}
                            options={[
                              { value: "debit", label: "Debit" },
                              { value: "credit", label: "Credit" },
                            ]}
                            onChange={(val) =>
                              setLines((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, side: val } : r))
                              )
                            }
                          />
                        </div>
                        <div className="col-span-4">
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            placeholder="0.00"
                            value={row.amount}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, amount: e.target.value } : r
                                )
                              )
                            }
                            className="w-full px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                          />
                        </div>
                        <div className="col-span-1 text-right">
                          <button
                            type="button"
                            disabled={lines.length <= 2}
                            onClick={() =>
                              setLines((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1.5 text-rose-500 disabled:opacity-30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={row.narration}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, narration: e.target.value } : r
                              )
                            )
                          }
                          placeholder="Line note (optional)"
                          className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                        />
                        {needsContact && (
                          <AccountingSelect
                            value={row.contactId}
                            options={contactOptions}
                            onChange={(val) =>
                              setLines((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, contactId: val } : r))
                              )
                            }
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() =>
                    setLines((prev) => [
                      ...prev,
                      {
                        key: `l_${Date.now()}`,
                        accountId: "",
                        side: "debit",
                        amount: "",
                        contactId: "",
                        narration: "",
                      },
                    ])
                  }
                  className="text-xs text-[#6B5B7B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add line</span>
                </button>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)] text-xs font-mono">
                <span>
                  Debit: ₹{fromPaise(journalTotals.debit)} · Credit: ₹{fromPaise(journalTotals.credit)}
                </span>
                <span className={journalTotals.diff === 0 ? "text-emerald-600" : "text-rose-500"}>
                  Difference: ₹{fromPaise(Math.abs(journalTotals.diff))}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={savingJournal}
                  onClick={() => setJournalModalOpen(false)}
                  className="px-4 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!journalTotals.canSave || savingJournal}
                  className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {savingJournal && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Entry</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Contra Transfer Modal */}
      {transferModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !savingTransfer && setTransferModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--text-main)]">
                {editingTransfer ? "Edit Transfer" : "New Contra Transfer"}
              </h2>
              <button
                type="button"
                onClick={() => !savingTransfer && setTransferModalOpen(false)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveTransfer(e)} className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  From Account
                </label>
                <AccountingSelect
                  value={fromAccountId}
                  options={transferAccountOptions}
                  onChange={setFromAccountId}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  To Account
                </label>
                <AccountingSelect
                  value={toAccountId}
                  options={transferAccountOptions}
                  onChange={setToAccountId}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Date
                  </label>
                  <input
                    type="date"
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Notes
                </label>
                <input
                  type="text"
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  placeholder="Optional note"
                  className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={savingTransfer}
                  onClick={() => setTransferModalOpen(false)}
                  className="px-4 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTransfer}
                  className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {savingTransfer && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingTransfer ? "Save Changes" : "Record Transfer"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DeleteConfirmModal
        open={Boolean(deleteTransferTarget)}
        title="Delete transfer?"
        description="This reverses its ledger entry and soft-deletes the transfer."
        deleting={deletingTransfer}
        onCancel={() => !deletingTransfer && setDeleteTransferTarget(null)}
        onConfirm={() => void handleDeleteTransfer()}
      />
    </main>
  );
}
