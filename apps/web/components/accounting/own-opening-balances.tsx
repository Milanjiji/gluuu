"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { ArrowLeft, Loader2, Save, Wallet } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect, type SelectOption } from "@/components/accounting/accounting-ui";

interface AccountOpeningRow {
  id: string;
  code: string;
  name: string;
  type: "asset" | "liability";
  subtype: string | null;
  opening_amount: string;
  opening_side: "debit" | "credit";
}

const SIDE_OPTIONS: SelectOption<"debit" | "credit">[] = [
  { value: "debit", label: "Debit" },
  { value: "credit", label: "Credit" },
];

export function OwnOpeningBalances() {
  const router = useRouter();
  const toast = useToast();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canEdit = role === "owner" || role === "accountant";

  const [rows, setRows] = useState<AccountOpeningRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/accounting/accounts/opening-balances");
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/accounts/opening-balances");
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to load accounts", variant: "error" });
        return;
      }
      setRows(data.accounts || []);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [router, toast]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const updateRow = (id: string, patch: Partial<AccountOpeningRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleSave = async () => {
    if (!canEdit || saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/accounting/accounts/opening-balances", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          balances: rows.map((r) => ({
            account_id: r.id,
            amount: r.opening_amount.trim() || "0",
            side: r.opening_side,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to save opening balances", variant: "error" });
        return;
      }
      toast.show({ title: "Opening balances saved", variant: "success" });
      await load();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/accounting/accounts"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[#6B5B7B]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Chart of accounts</span>
          </Link>
          <h1 className="text-lg font-semibold text-[var(--text-main)] flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[#6B5B7B]" />
            <span>Opening balances for your own accounts</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Set starting balances for Cash, Bank, UPI, and other asset or liability accounts. Each posts against Opening Balance Equity.
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            disabled={saving || loading}
            onClick={() => void handleSave()}
            className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 self-start sm:self-auto"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Opening Balances</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-12 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#6B5B7B] mx-auto mb-2" />
          <p className="text-xs text-[var(--text-muted)]">Loading accounts...</p>
        </div>
      ) : (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2.5 px-4 w-24">Code</th>
                  <th className="py-2.5 px-4">Account</th>
                  <th className="py-2.5 px-4 w-28">Type</th>
                  <th className="py-2.5 px-4 w-44">Amount (₹)</th>
                  <th className="py-2.5 px-4 w-36">Side</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-[var(--bg-elevated)]/40">
                    <td className="py-2.5 px-4 font-mono font-semibold text-[var(--text-main)]">
                      {r.code}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[var(--text-main)]">
                      {r.name}
                    </td>
                    <td className="py-2.5 px-4 font-mono uppercase text-[var(--text-muted)]">
                      {r.type}
                    </td>
                    <td className="py-2 px-4">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        disabled={!canEdit}
                        value={r.opening_amount}
                        onChange={(e) =>
                          updateRow(r.id, { opening_amount: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] disabled:opacity-60"
                      />
                    </td>
                    <td className="py-2 px-4">
                      {canEdit ? (
                        <AccountingSelect
                          value={r.opening_side}
                          options={SIDE_OPTIONS}
                          onChange={(val) => updateRow(r.id, { opening_side: val })}
                        />
                      ) : (
                        <span className="font-mono uppercase">{r.opening_side}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
