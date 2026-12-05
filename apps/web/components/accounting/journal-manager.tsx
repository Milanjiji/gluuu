"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  Edit3,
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
} from "@/components/accounting/accounting-ui";
import {
  formatINR,
  formatIsoDate,
  round2,
} from "@/components/accounting/format";

type ActiveTab = "journal" | "transfers";
type AccountType = "cash" | "bank" | "upi";

interface JournalLineRecord {
  id?: string;
  account_name: string;
  is_debit: boolean;
  amount: number;
}

interface JournalEntryRecord {
  id: string;
  entry_date: string;
  narration: string;
  lines: JournalLineRecord[];
}

interface TransferRecord {
  id: string;
  from_account: AccountType;
  to_account: AccountType;
  amount: number;
  transfer_date: string;
  notes: string | null;
}

interface JournalLineForm {
  key: string;
  account_name: string;
  dc: "debit" | "credit";
  amount: string;
}

interface PaginationState {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const ACCOUNT_OPTIONS: { value: AccountType; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank" },
  { value: "upi", label: "UPI" },
];

const DC_OPTIONS: { value: "debit" | "credit"; label: string }[] = [
  { value: "debit", label: "Debit" },
  { value: "credit", label: "Credit" },
];

function AccountBadge({ account }: { account: AccountType }) {
  const cls =
    account === "cash"
      ? "bg-emerald-500/10 text-emerald-600"
      : account === "bank"
      ? "bg-[#6B5B7B]/15 text-[#6B5B7B]"
      : "bg-[#F2C14E]/20 text-[#B8891B]";
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-[2px] text-[10px] uppercase font-mono font-medium tracking-wider ${cls}`}
    >
      {account}
    </span>
  );
}

function summarizeLines(lines: JournalLineRecord[], isDebit: boolean): string {
  const matching = lines.filter((l) => l.is_debit === isDebit);
  if (matching.length === 0) return "—";
  if (matching.length === 1) {
    return `${matching[0].account_name} ${formatINR(matching[0].amount)}`;
  }
  const sum = round2(matching.reduce((acc, l) => acc + l.amount, 0));
  return `${matching.length} ${isDebit ? "debits" : "credits"} (${formatINR(sum)})`;
}

export function JournalManager() {
  const router = useRouter();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<ActiveTab>("journal");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // Journal state
  const [entries, setEntries] = useState<JournalEntryRecord[]>([]);
  const [journalPage, setJournalPage] = useState(1);
  const [journalPagination, setJournalPagination] = useState<PaginationState>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  // Transfer state
  const [transfers, setTransfers] = useState<TransferRecord[]>([]);
  const [transferPage, setTransferPage] = useState(1);
  const [transferPagination, setTransferPagination] = useState<PaginationState>(
    {
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 1,
    }
  );

  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  // Journal Modal state
  const [journalModalOpen, setJournalModalOpen] = useState(false);
  const [editingJournal, setEditingJournal] =
    useState<JournalEntryRecord | null>(null);
  const [entryDate, setEntryDate] = useState("");
  const [narration, setNarration] = useState("");
  const [lines, setLines] = useState<JournalLineForm[]>([]);
  const [savingJournal, setSavingJournal] = useState(false);
  const lineSeqRef = useRef(1);

  // Transfer Modal state
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [editingTransfer, setEditingTransfer] = useState<TransferRecord | null>(
    null
  );
  const [fromAccount, setFromAccount] = useState<AccountType>("cash");
  const [toAccount, setToAccount] = useState<AccountType>("bank");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferDate, setTransferDate] = useState("");
  const [transferNotes, setTransferNotes] = useState("");
  const [savingTransfer, setSavingTransfer] = useState(false);

  // Delete state
  const [deleteJournalTarget, setDeleteJournalTarget] =
    useState<JournalEntryRecord | null>(null);
  const [deleteTransferTarget, setDeleteTransferTarget] =
    useState<TransferRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setJournalPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();

    if (activeTab === "journal") {
      const qs = new URLSearchParams({
        page: String(journalPage),
        limit: "20",
      });
      if (fromDate) qs.set("from", fromDate);
      if (toDate) qs.set("to", toDate);
      if (debouncedSearch) qs.set("search", debouncedSearch);

      fetch(`/api/accounting/journal?${qs.toString()}`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          if (res.status === 401) {
            router.push("/login?callbackUrl=/accounting/journal");
            return;
          }
          const data = (await res.json()) as {
            success?: boolean;
            entries?: JournalEntryRecord[];
            pagination?: PaginationState;
            error?: string;
          };
          if (!res.ok || !data.success) {
            toast.show({
              title: data.error || "Failed to load journal entries",
              variant: "error",
            });
            return;
          }
          setEntries(data.entries || []);
          if (data.pagination) setJournalPagination(data.pagination);
        })
        .catch((err) => {
          if ((err as { name?: string })?.name === "AbortError") return;
          toast.show({ title: "Unable to reach server", variant: "error" });
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    } else {
      const qs = new URLSearchParams({
        page: String(transferPage),
        limit: "20",
      });
      if (fromDate) qs.set("from", fromDate);
      if (toDate) qs.set("to", toDate);

      fetch(`/api/accounting/transfers?${qs.toString()}`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          if (res.status === 401) {
            router.push("/login?callbackUrl=/accounting/journal");
            return;
          }
          const data = (await res.json()) as {
            success?: boolean;
            transfers?: TransferRecord[];
            pagination?: PaginationState;
            error?: string;
          };
          if (!res.ok || !data.success) {
            toast.show({
              title: data.error || "Failed to load transfers",
              variant: "error",
            });
            return;
          }
          setTransfers(data.transfers || []);
          if (data.pagination) setTransferPagination(data.pagination);
        })
        .catch((err) => {
          if ((err as { name?: string })?.name === "AbortError") return;
          toast.show({ title: "Unable to reach server", variant: "error" });
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }

    return () => controller.abort();
  }, [
    activeTab,
    fromDate,
    toDate,
    debouncedSearch,
    journalPage,
    transferPage,
    reloadTick,
    router,
    toast,
  ]);

  const triggerReload = useCallback(() => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }, []);

  const openCreateJournal = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditingJournal(null);
    setEntryDate(today);
    setNarration("");
    const k1 = `line_${lineSeqRef.current++}`;
    const k2 = `line_${lineSeqRef.current++}`;
    setLines([
      { key: k1, account_name: "", dc: "debit", amount: "" },
      { key: k2, account_name: "", dc: "credit", amount: "" },
    ]);
    setJournalModalOpen(true);
  };

  const openEditJournal = (entry: JournalEntryRecord) => {
    setEditingJournal(entry);
    setEntryDate(entry.entry_date.slice(0, 10));
    setNarration(entry.narration);
    setLines(
      entry.lines.map((l) => ({
        key: `line_${lineSeqRef.current++}`,
        account_name: l.account_name,
        dc: l.is_debit ? "debit" : "credit",
        amount: String(l.amount),
      }))
    );
    setJournalModalOpen(true);
  };

  const openCreateTransfer = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditingTransfer(null);
    setFromAccount("cash");
    setToAccount("bank");
    setTransferAmount("");
    setTransferDate(today);
    setTransferNotes("");
    setTransferModalOpen(true);
  };

  const openEditTransfer = (tr: TransferRecord) => {
    setEditingTransfer(tr);
    setFromAccount(tr.from_account);
    setToAccount(tr.to_account);
    setTransferAmount(String(tr.amount));
    setTransferDate(tr.transfer_date.slice(0, 10));
    setTransferNotes(tr.notes || "");
    setTransferModalOpen(true);
  };

  const handleOpenNew = () => {
    if (activeTab === "journal") openCreateJournal();
    else openCreateTransfer();
  };

  const journalBalance = useMemo(() => {
    let debits = 0;
    let credits = 0;
    let allValid = lines.length >= 2;
    for (const l of lines) {
      const amt = round2(Number(l.amount || "0"));
      if (!l.account_name.trim() || !Number.isFinite(amt) || amt <= 0) {
        allValid = false;
      }
      if (l.dc === "debit") debits = round2(debits + (Number.isFinite(amt) ? amt : 0));
      else credits = round2(credits + (Number.isFinite(amt) ? amt : 0));
    }
    const balanced = debits > 0 && debits === credits;
    return { debits, credits, balanced, canSave: allValid && balanced };
  }, [lines]);

  const handleSaveJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingJournal || !journalBalance.canSave) return;
    if (!narration.trim()) {
      toast.show({ title: "Narration is required", variant: "error" });
      return;
    }

    setSavingJournal(true);
    try {
      const payload = {
        entry_date: entryDate || new Date().toISOString().slice(0, 10),
        narration: narration.trim(),
        lines: lines.map((l) => ({
          account_name: l.account_name.trim(),
          is_debit: l.dc === "debit",
          amount: round2(Number(l.amount)),
        })),
      };

      const url = editingJournal
        ? `/api/accounting/journal/${editingJournal.id}`
        : "/api/accounting/journal";
      const method = editingJournal ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/journal");
        return;
      }

      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to save journal entry",
          variant: "error",
        });
        setSavingJournal(false);
        return;
      }

      toast.show({
        title: editingJournal ? "Journal entry updated" : "Journal entry saved",
        variant: "success",
      });
      setJournalModalOpen(false);
      setSavingJournal(false);
      triggerReload();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setSavingJournal(false);
    }
  };

  const handleSaveTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingTransfer) return;

    const amt = round2(Number(transferAmount));
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.show({ title: "Amount must be greater than 0", variant: "error" });
      return;
    }
    if (fromAccount === toAccount) {
      toast.show({
        title: "Source and destination accounts must be different",
        variant: "error",
      });
      return;
    }

    setSavingTransfer(true);
    try {
      const payload = {
        from_account: fromAccount,
        to_account: toAccount,
        amount: amt,
        transfer_date: transferDate || new Date().toISOString().slice(0, 10),
        notes: transferNotes.trim() || null,
      };

      const url = editingTransfer
        ? `/api/accounting/transfers/${editingTransfer.id}`
        : "/api/accounting/transfers";
      const method = editingTransfer ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/journal");
        return;
      }

      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to save transfer",
          variant: "error",
        });
        setSavingTransfer(false);
        return;
      }

      toast.show({
        title: editingTransfer ? "Transfer updated" : "Transfer recorded",
        variant: "success",
      });
      setTransferModalOpen(false);
      setSavingTransfer(false);
      triggerReload();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setSavingTransfer(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (deleting) return;
    const isJournal = Boolean(deleteJournalTarget);
    const id = deleteJournalTarget?.id || deleteTransferTarget?.id;
    if (!id) return;

    setDeleting(true);
    try {
      const res = await fetch(
        `/api/accounting/${isJournal ? "journal" : "transfers"}/${id}`,
        { method: "DELETE" }
      );
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/journal");
        return;
      }
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to delete entry",
          variant: "error",
        });
        setDeleting(false);
        return;
      }

      toast.show({
        title: isJournal ? "Journal entry deleted" : "Transfer deleted",
        variant: "success",
      });
      setDeleteJournalTarget(null);
      setDeleteTransferTarget(null);
      setDeleting(false);
      triggerReload();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setDeleting(false);
    }
  };

  const toAccountOptions = ACCOUNT_OPTIONS.filter(
    (o) => o.value !== fromAccount
  );

  return (
    <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
            Journal &amp; Transfers
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            {activeTab === "journal"
              ? "Manual debit/credit journal adjustments (saved as records only; do not yet feed financial reports)."
              : "Move funds between Cash, Bank, and UPI accounts without affecting profit or GST."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeTab === "journal" && (
            <div className="relative flex-1 sm:flex-initial sm:w-56">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search narration, account..."
                className="w-full pl-8 pr-8 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B]"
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
          )}

          <input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => {
              setLoading(true);
              setFromDate(e.target.value);
            }}
            className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[40px]"
          />
          <span className="text-xs text-[var(--text-muted)]">to</span>
          <input
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => {
              setLoading(true);
              setToDate(e.target.value);
            }}
            className="px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] min-h-[40px]"
          />

          <button
            type="button"
            onClick={handleOpenNew}
            className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>New Entry</span>
          </button>
        </div>
      </div>

      {/* Segmented View Switcher */}
      <div>
        <div className="inline-flex p-0.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
          {(
            [
              { id: "journal", label: "Journal Entries" },
              { id: "transfers", label: "Contra / Transfers" },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (active) return;
                  setLoading(true);
                  setActiveTab(tab.id);
                }}
                className={`px-3 py-1.5 text-xs rounded-[2px] transition-all duration-150 cursor-pointer min-h-[34px] ${
                  active
                    ? "bg-[#6B5B7B] text-white shadow-xs font-semibold"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)] font-medium"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-11 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse"
            />
          ))}
        </div>
      ) : activeTab === "journal" ? (
        entries.length === 0 ? (
          <div className="p-10 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-4">
            <div className="w-10 h-10 mx-auto rounded-[2px] bg-[#6B5B7B]/10 border border-[#6B5B7B]/20 text-[#6B5B7B] flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[var(--text-main)]">
                No journal entries yet
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Record balanced debit and credit entries for manual adjustments.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateJournal}
              className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Entry</span>
            </button>
          </div>
        ) : (
          <>
            <div className="hidden md:block rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Narration</th>
                    <th className="py-3 px-4">Debit</th>
                    <th className="py-3 px-4">Credit</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {entries.map((entry) => (
                    <tr
                      key={entry.id}
                      className="hover:bg-[var(--bg-elevated)]/50 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                        {formatIsoDate(entry.entry_date)}
                      </td>
                      <td
                        className="py-3 px-4 font-medium text-[var(--text-main)] max-w-[240px] truncate"
                        title={entry.narration}
                      >
                        {entry.narration}
                      </td>
                      <td className="py-3 px-4 font-mono text-[var(--text-main)]">
                        {summarizeLines(entry.lines, true)}
                      </td>
                      <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                        {summarizeLines(entry.lines, false)}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] text-[10px] uppercase font-mono font-medium tracking-wider bg-emerald-500/10 text-emerald-600">
                          Balanced
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditJournal(entry)}
                            className="p-2 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer"
                            title="Edit journal entry"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteJournalTarget(entry)}
                            className="p-2 rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 transition-colors cursor-pointer"
                            title="Delete journal entry"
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

            <div className="md:hidden space-y-3">
              {entries.map((entry) => (
                <div
                  key={entry.id}
                  className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-mono text-[var(--text-muted)]">
                        {formatIsoDate(entry.entry_date)}
                      </span>
                      <p className="text-sm font-semibold text-[var(--text-main)]">
                        {entry.narration}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-[2px] text-[10px] uppercase font-mono bg-emerald-500/10 text-emerald-600">
                      Balanced
                    </span>
                  </div>
                  <div className="text-xs font-mono space-y-1 pt-2 border-t border-[var(--border-subtle)]">
                    <div>Dr: {summarizeLines(entry.lines, true)}</div>
                    <div className="text-[var(--text-muted)]">
                      Cr: {summarizeLines(entry.lines, false)}
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => openEditJournal(entry)}
                      className="p-2 rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)] cursor-pointer"
                      aria-label="Edit journal entry"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteJournalTarget(entry)}
                      className="p-2 rounded-[2px] bg-rose-600/10 text-rose-600 border border-rose-600/20 cursor-pointer"
                      aria-label="Delete journal entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {journalPagination.totalPages > 1 && (
              <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>
                  Page {journalPagination.page} of{" "}
                  {journalPagination.totalPages}
                </span>
                <div className="flex items-center gap-1 font-mono">
                  <button
                    type="button"
                    disabled={journalPagination.page <= 1}
                    onClick={() => setJournalPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={
                      journalPagination.page >= journalPagination.totalPages
                    }
                    onClick={() => setJournalPage((p) => p + 1)}
                    className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )
      ) : transfers.length === 0 ? (
        <div className="p-10 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-4">
          <div className="w-10 h-10 mx-auto rounded-[2px] bg-[#6B5B7B]/10 border border-[#6B5B7B]/20 text-[#6B5B7B] flex items-center justify-center">
            <ArrowLeftRight className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[var(--text-main)]">
              No contra transfers yet
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Record movements between Cash, Bank, and UPI accounts.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateTransfer}
            className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Entry</span>
          </button>
        </div>
      ) : (
        <>
          <div className="hidden md:block rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Transfer</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Notes</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {transfers.map((tr) => (
                  <tr
                    key={tr.id}
                    className="hover:bg-[var(--bg-elevated)]/50 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                      {formatIsoDate(tr.transfer_date)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="inline-flex items-center gap-2">
                        <AccountBadge account={tr.from_account} />
                        <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        <AccountBadge account={tr.to_account} />
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-right font-semibold text-[var(--text-main)]">
                      {formatINR(tr.amount)}
                    </td>
                    <td
                      className="py-3 px-4 text-[var(--text-muted)] max-w-[240px] truncate"
                      title={tr.notes || undefined}
                    >
                      {tr.notes || "—"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditTransfer(tr)}
                          className="p-2 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer"
                          title="Edit transfer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTransferTarget(tr)}
                          className="p-2 rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 transition-colors cursor-pointer"
                          title="Delete transfer"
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

          <div className="md:hidden space-y-3">
            {transfers.map((tr) => (
              <div
                key={tr.id}
                className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center gap-2">
                    <AccountBadge account={tr.from_account} />
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    <AccountBadge account={tr.to_account} />
                  </div>
                  <span className="font-mono text-sm font-bold text-[var(--text-main)]">
                    {formatINR(tr.amount)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs pt-2 border-t border-[var(--border-subtle)]">
                  <span className="font-mono text-[var(--text-muted)]">
                    {formatIsoDate(tr.transfer_date)}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditTransfer(tr)}
                      className="p-2 rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)] cursor-pointer"
                      aria-label="Edit transfer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTransferTarget(tr)}
                      className="p-2 rounded-[2px] bg-rose-600/10 text-rose-600 border border-rose-600/20 cursor-pointer"
                      aria-label="Delete transfer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {transferPagination.totalPages > 1 && (
            <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                Page {transferPagination.page} of{" "}
                {transferPagination.totalPages}
              </span>
              <div className="flex items-center gap-1 font-mono">
                <button
                  type="button"
                  disabled={transferPagination.page <= 1}
                  onClick={() => setTransferPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={
                    transferPagination.page >= transferPagination.totalPages
                  }
                  onClick={() => setTransferPage((p) => p + 1)}
                  className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* New / Edit Journal Modal */}
      {journalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-pop-in">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[var(--bg-surface)] rounded-[2px] border border-[var(--border-subtle)] shadow-2xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-sm font-bold text-[var(--text-main)]">
                {editingJournal ? "Edit Journal Entry" : "New Journal Entry"}
              </h2>
              <button
                type="button"
                disabled={savingJournal}
                onClick={() => setJournalModalOpen(false)}
                className="p-1.5 rounded-[2px] text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveJournal} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Entry Date
                  </label>
                  <input
                    type="date"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Narration <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={narration}
                    onChange={(e) => setNarration(e.target.value)}
                    placeholder="e.g. Monthly office rent adjustment"
                    className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Lines
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const k = `line_${lineSeqRef.current++}`;
                      setLines((prev) => [
                        ...prev,
                        { key: k, account_name: "", dc: "debit", amount: "" },
                      ]);
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Line</span>
                  </button>
                </div>

                {lines.map((line) => (
                  <div
                    key={line.key}
                    className="grid grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      value={line.account_name}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l) =>
                            l.key === line.key
                              ? { ...l, account_name: e.target.value }
                              : l
                          )
                        )
                      }
                      placeholder="Account (e.g. Rent)"
                      className="col-span-5 px-2.5 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                    />
                    <div className="col-span-3">
                      <AccountingSelect
                        ariaLabel="Debit or Credit"
                        value={line.dc}
                        options={DC_OPTIONS}
                        onChange={(val) =>
                          setLines((prev) =>
                            prev.map((l) =>
                              l.key === line.key ? { ...l, dc: val } : l
                            )
                          )
                        }
                      />
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={line.amount}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l) =>
                            l.key === line.key
                              ? { ...l, amount: e.target.value }
                              : l
                          )
                        )
                      }
                      placeholder="0.00"
                      className="col-span-3 px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                    />
                    <button
                      type="button"
                      disabled={lines.length <= 2}
                      onClick={() =>
                        setLines((prev) =>
                          prev.filter((l) => l.key !== line.key)
                        )
                      }
                      className="col-span-1 p-2 rounded-[2px] text-rose-600 hover:bg-rose-600/10 disabled:opacity-30 cursor-pointer flex items-center justify-center"
                      aria-label="Remove line"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Live Balance Footer */}
              <div
                className={`p-3 rounded-[2px] border text-xs flex items-center justify-between ${
                  journalBalance.balanced
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600"
                    : "border-rose-500/30 bg-rose-500/10 text-rose-600"
                }`}
              >
                <div className="font-mono">
                  Dr {formatINR(journalBalance.debits)} · Cr{" "}
                  {formatINR(journalBalance.credits)}
                </div>
                <span className="font-medium">
                  {journalBalance.balanced
                    ? "Balanced"
                    : "Debits must equal credits"}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  disabled={savingJournal}
                  onClick={() => setJournalModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] cursor-pointer min-h-[40px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingJournal || !journalBalance.canSave}
                  className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed min-h-[40px]"
                >
                  {savingJournal && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>{editingJournal ? "Save Changes" : "Save Entry"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New / Edit Transfer Modal */}
      {transferModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-pop-in">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-[var(--bg-surface)] rounded-[2px] border border-[var(--border-subtle)] shadow-2xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-sm font-bold text-[var(--text-main)]">
                {editingTransfer ? "Edit Transfer" : "New Contra Transfer"}
              </h2>
              <button
                type="button"
                disabled={savingTransfer}
                onClick={() => setTransferModalOpen(false)}
                className="p-1.5 rounded-[2px] text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTransfer} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    From Account
                  </label>
                  <AccountingSelect
                    ariaLabel="From account"
                    value={fromAccount}
                    options={ACCOUNT_OPTIONS}
                    onChange={(val) => {
                      setFromAccount(val);
                      if (toAccount === val) {
                        const fallback = ACCOUNT_OPTIONS.find(
                          (o) => o.value !== val
                        );
                        if (fallback) setToAccount(fallback.value);
                      }
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    To Account
                  </label>
                  <AccountingSelect
                    ariaLabel="To account"
                    value={toAccount}
                    options={toAccountOptions}
                    onChange={(val) => setToAccount(val)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Amount (₹) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Transfer Date
                  </label>
                  <input
                    type="date"
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  placeholder="Optional reference or notes"
                  className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                />
              </div>

              <p className="text-[11px] text-[var(--text-muted)]">
                Moves money between your own accounts — doesn&apos;t affect
                profit or GST.
              </p>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  disabled={savingTransfer}
                  onClick={() => setTransferModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] cursor-pointer min-h-[40px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTransfer}
                  className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 min-h-[40px]"
                >
                  {savingTransfer && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>
                    {editingTransfer ? "Save Changes" : "Record Transfer"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DeleteConfirmModal
        open={Boolean(deleteJournalTarget || deleteTransferTarget)}
        title={
          deleteJournalTarget ? "Delete journal entry?" : "Delete transfer?"
        }
        description={
          deleteJournalTarget
            ? `Are you sure you want to delete "${deleteJournalTarget.narration}"?`
            : "Are you sure you want to delete this contra transfer?"
        }
        deleting={deleting}
        onCancel={() => {
          setDeleteJournalTarget(null);
          setDeleteTransferTarget(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </main>
  );
}
