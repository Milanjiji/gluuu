"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AuditEntityHistory } from "@/components/accounting/accounting-audit";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  BookOpen,
  Edit3,
  ExternalLink,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect, type SelectOption } from "@/components/accounting/accounting-ui";
import { fromPaise, toPaise } from "@/lib/accounting/money";

interface EntryLine {
  id: string;
  account_id: string;
  account_code: string;
  account_name: string;
  account_type: string;
  debit: string;
  credit: string;
  line_narration: string | null;
  contact_id: string | null;
}

interface EntryDetail {
  id: string;
  entry_number: string;
  entry_date: string;
  narration: string;
  source_type: string;
  voucher_type: string;
  is_reversal: boolean;
  source_id: string | null;
  reverses_entry_id: string | null;
  reversed_by_entry_id: string | null;
  lines: EntryLine[];
}

interface AccountOption {
  id: string;
  code: string;
  name: string;
  type: string;
  subtype: string | null;
}

interface EditLineRow {
  key: string;
  accountId: string;
  side: "debit" | "credit";
  amount: string;
  narration: string;
}

export function JournalEntryDetail({ entryId }: { entryId: string }) {
  const router = useRouter();
  const toast = useToast();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canEdit = role === "owner" || role === "accountant";

  const [entry, setEntry] = useState<EntryDetail | null>(null);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [reversing, setReversing] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editDate, setEditDate] = useState("");
  const [editNarration, setEditNarration] = useState("");
  const [editLines, setEditLines] = useState<EditLineRow[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadEntry = useCallback(async () => {
    setLoading(true);
    try {
      const [eRes, aRes] = await Promise.all([
        fetch(`/api/accounting/ledger/entries/${encodeURIComponent(entryId)}`),
        fetch("/api/accounting/accounts?active=true"),
      ]);
      if (eRes.status === 401) {
        router.push(`/login?callbackUrl=/accounting/journal/${entryId}`);
        return;
      }
      const [eData, aData] = await Promise.all([eRes.json(), aRes.json()]);
      if (!eRes.ok || !eData.success) {
        toast.show({ title: eData.error || "Entry not found", variant: "error" });
        return;
      }
      setEntry(eData.entry);
      if (aData?.success) setAccounts(aData.accounts || []);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [entryId, router, toast]);

  useEffect(() => {
    const t = setTimeout(() => void loadEntry(), 0);
    return () => clearTimeout(t);
  }, [loadEntry]);

  const accountOptions: SelectOption<string>[] = useMemo(
    () =>
      accounts.map((a) => ({
        value: a.id,
        label: `${a.code} — ${a.name} (${a.type})`,
      })),
    [accounts]
  );

  const handleCancelEntry = async () => {
    if (!entry || !canEdit || reversing) return;
    setReversing(true);
    try {
      const res = await fetch(
        `/api/accounting/ledger/entries/${encodeURIComponent(entry.id)}/reverse`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to cancel entry", variant: "error" });
        return;
      }
      toast.show({ title: "Reversal entry posted", variant: "success" });
      await loadEntry();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setReversing(false);
    }
  };

  const openEditModal = () => {
    if (!entry) return;
    setEditDate(entry.entry_date);
    setEditNarration(entry.narration);
    setEditLines(
      entry.lines.map((l, idx) => ({
        key: `el_${idx}`,
        accountId: l.account_id,
        side: Number(l.debit) > 0 ? "debit" : "credit",
        amount: Number(l.debit) > 0 ? l.debit : l.credit,
        narration: l.line_narration || "",
      }))
    );
    setEditOpen(true);
  };

  const editTotals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    let valid = editLines.length >= 2 && editNarration.trim().length > 0;
    for (const l of editLines) {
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
  }, [editLines, editNarration]);

  const handleSaveCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entry || !editTotals.canSave || savingEdit) return;
    setSavingEdit(true);
    try {
      const res = await fetch(
        `/api/accounting/ledger/entries/${encodeURIComponent(entry.id)}/correct`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            entry_date: editDate,
            narration: editNarration.trim(),
            lines: editLines.map((l) => ({
              accountId: l.accountId,
              debit: l.side === "debit" ? l.amount.trim() : "0",
              credit: l.side === "credit" ? l.amount.trim() : "0",
              narration: l.narration.trim() || null,
            })),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to post correction", variant: "error" });
        return;
      }
      toast.show({ title: "Correction posted", variant: "success" });
      setEditOpen(false);
      router.push(`/accounting/journal/${data.entry_id}`);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setSavingEdit(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#6B5B7B] mx-auto mb-2" />
        <p className="text-xs text-[var(--text-muted)]">Loading entry...</p>
      </div>
    );
  }

  if (!entry) {
    return (
      <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-3">
        <Link href="/accounting/journal" className="text-xs text-[#6B5B7B] hover:underline">
          ← Back to Journal
        </Link>
        <p className="text-sm text-[var(--text-muted)]">Journal entry not found.</p>
      </div>
    );
  }

  const isActive = !entry.reversed_by_entry_id;
  const isManual = entry.source_type === "manual";
  const canCorrect = canEdit && isActive && isManual;
  const canReverse = canEdit && isActive && !entry.is_reversal && isManual;

  const sourceDocHref =
    entry.source_type === "invoice" && entry.source_id
      ? `/accounting/invoices/${entry.source_id}`
      : entry.source_type === "bill" && entry.source_id
        ? `/accounting/bills/${entry.source_id}`
        : entry.source_type === "credit_note" && entry.source_id
          ? `/accounting/credit-notes/${entry.source_id}`
          : entry.source_type === "vendor_credit" && entry.source_id
            ? `/accounting/vendor-credits/${entry.source_id}`
            : entry.source_type === "payment"
          ? "/accounting/payments"
          : entry.source_type === "expense"
            ? "/accounting/expenses"
            : entry.source_type === "transfer"
              ? "/accounting/expenses?tab=transfers"
              : null;
  const sourceDocLabel =
    entry.source_type === "invoice"
      ? "View source invoice"
      : entry.source_type === "bill"
        ? "View source bill"
        : entry.source_type === "credit_note"
          ? "View credit note"
          : entry.source_type === "vendor_credit"
            ? "View vendor credit"
            : entry.source_type === "payment"
          ? "View payments"
          : entry.source_type === "expense"
            ? "View expenses"
            : entry.source_type === "transfer"
              ? "View transfers"
              : null;

  return (
    <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {role === "owner" && (
        <AuditEntityHistory entityType="ledger_entry" entityId={entryId} />
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/accounting/journal"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[#6B5B7B]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Journal</span>
          </Link>
          <h1 className="text-lg font-semibold text-[var(--text-main)] flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#6B5B7B]" />
            <span>Entry #{entry.entry_number}</span>
            <span className="px-2 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
              {entry.voucher_type}
            </span>
            {entry.is_reversal && (
              <span className="px-2 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-rose-500/10 text-rose-600">
                Reversal
              </span>
            )}
            <span
              className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded-[2px] ${
                isActive
                  ? "bg-emerald-500/10 text-emerald-600"
                  : "bg-amber-500/15 text-amber-600"
              }`}
            >
              {isActive ? "Active" : "Reversed"}
            </span>
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Date: <span className="font-mono">{entry.entry_date}</span> · {entry.narration}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canCorrect && (
            <button
              type="button"
              onClick={openEditModal}
              className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit (Reverse &amp; Repost)</span>
            </button>
          )}
          {canReverse && (
            <button
              type="button"
              disabled={reversing}
              onClick={() => void handleCancelEntry()}
              className="px-3 py-2 text-xs font-semibold rounded-[2px] bg-rose-600 hover:bg-rose-700 text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {reversing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
              <span>Cancel entry</span>
            </button>
          )}
        </div>
      </div>

      {/* Reversal & Source links */}
      {(entry.reverses_entry_id || entry.reversed_by_entry_id || sourceDocHref) && (
        <div className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-xs flex flex-wrap items-center gap-4">
          {sourceDocHref && sourceDocLabel && (
            <Link
              href={sourceDocHref}
              className="text-[#6B5B7B] font-medium hover:underline inline-flex items-center gap-1"
            >
              <span>{sourceDocLabel}</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          )}
          {!isManual && (
            <span className="text-[11px] text-[var(--text-muted)]">
              Read-only ledger posting (edit or delete from the source document).
            </span>
          )}
          {entry.reverses_entry_id && (
            <Link
              href={`/accounting/journal/${entry.reverses_entry_id}`}
              className="text-[#6B5B7B] hover:underline inline-flex items-center gap-1"
            >
              <span>Reverses original entry</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          )}
          {entry.reversed_by_entry_id && (
            <Link
              href={`/accounting/journal/${entry.reversed_by_entry_id}`}
              className="text-amber-600 hover:underline inline-flex items-center gap-1"
            >
              <span>Reversed by entry</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          )}
        </div>
      )}

      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xs overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <th className="py-2.5 px-4 w-24">Code</th>
              <th className="py-2.5 px-4">Account</th>
              <th className="py-2.5 px-4">Line Note</th>
              <th className="py-2.5 px-4 w-32 text-right">Debit</th>
              <th className="py-2.5 px-4 w-32 text-right">Credit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
            {entry.lines.map((l) => (
              <tr key={l.id}>
                <td className="py-2.5 px-4 font-mono text-[var(--text-muted)]">
                  {l.account_code}
                </td>
                <td className="py-2.5 px-4 font-medium">
                  <Link
                    href={`/accounting/accounts/${l.account_id}/ledger`}
                    className="text-[var(--text-main)] hover:text-[#6B5B7B] hover:underline"
                  >
                    {l.account_name}
                  </Link>
                </td>
                <td className="py-2.5 px-4 text-[var(--text-muted)]">
                  {l.line_narration || "—"}
                </td>
                <td className="py-2.5 px-4 text-right font-mono text-[var(--text-main)]">
                  {l.debit !== "0.00" ? `₹${l.debit}` : "—"}
                </td>
                <td className="py-2.5 px-4 text-right font-mono text-[var(--text-main)]">
                  {l.credit !== "0.00" ? `₹${l.credit}` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Edit / Correct Modal */}
      {editOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !savingEdit && setEditOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--text-main)]">
                Correct Entry #{entry.entry_number} (Reverses &amp; Reposts)
              </h2>
              <button
                type="button"
                onClick={() => !savingEdit && setEditOpen(false)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveCorrection(e)}
              className="p-5 space-y-4 overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                    Narration *
                  </label>
                  <input
                    type="text"
                    value={editNarration}
                    onChange={(e) => setEditNarration(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                {editLines.map((row, idx) => (
                  <div key={row.key} className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-5">
                      <AccountingSelect
                        value={row.accountId}
                        options={accountOptions}
                        onChange={(val) =>
                          setEditLines((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, accountId: val } : r))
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
                          setEditLines((prev) =>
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
                        value={row.amount}
                        onChange={(e) =>
                          setEditLines((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, amount: e.target.value } : r))
                          )
                        }
                        className="w-full px-2.5 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                    </div>
                    <div className="col-span-1 text-right">
                      <button
                        type="button"
                        disabled={editLines.length <= 2}
                        onClick={() =>
                          setEditLines((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-1.5 text-rose-500 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setEditLines((prev) => [
                      ...prev,
                      {
                        key: `el_${Date.now()}`,
                        accountId: accounts[0]?.id || "",
                        side: "debit",
                        amount: "",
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
                  Debit: ₹{fromPaise(editTotals.debit)} · Credit: ₹{fromPaise(editTotals.credit)}
                </span>
                <span className={editTotals.diff === 0 ? "text-emerald-600" : "text-rose-500"}>
                  Diff: ₹{fromPaise(Math.abs(editTotals.diff))}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditOpen(false)}
                  className="px-4 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!editTotals.canSave || savingEdit}
                  className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {savingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Post Correction</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
