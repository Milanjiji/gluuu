"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { FileSpreadsheet, Landmark, Settings2, Upload } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { formatINR, formatIsoDate } from "@/components/accounting/format";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { getLocalTodayIso } from "@/lib/accounting/estimates";

interface BankAccountSummary {
  accountId: string;
  code: string;
  name: string;
  subtype: "bank" | "upi";
  configured: boolean;
  startDate: string | null;
  openingStatementBalance: string | null;
  openingDifference: string | null;
  bookBalancePaise: number;
  bookBalance: string;
  lastReconciledDate: string | null;
  lastReconciledBalance: string | null;
  unmatchedStatementCount: number;
  unmatchedLedgerCount: number;
}

export function BankingAccountsList() {
  const router = useRouter();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canWrite = role === "owner" || role === "accountant";
  const toast = useToast();

  const [accounts, setAccounts] = useState<BankAccountSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [setupAcc, setSetupAcc] = useState<BankAccountSummary | null>(null);
  const [startDate, setStartDate] = useState(() => getLocalTodayIso());
  const [openingBalance, setOpeningBalance] = useState("0.00");
  const [savingSetup, setSavingSetup] = useState(false);

  useEffect(() => {
    let active = true;
    async function run() {
      try {
        const res = await fetch("/api/accounting/bank/accounts");
        if (!active) return;
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        const data = (await res.json()) as {
          success?: boolean;
          accounts?: BankAccountSummary[];
          error?: string;
        };
        if (!res.ok || !data.success) {
          setError(data.error || "Failed to load bank accounts");
          setLoading(false);
          return;
        }
        setAccounts(data.accounts || []);
        setError(null);
      } catch {
        if (active) setError("Unable to reach server");
      } finally {
        if (active) setLoading(false);
      }
    }
    void run();
    return () => {
      active = false;
    };
  }, [reloadTick, router]);

  const handleSaveSetup = async () => {
    if (!setupAcc || savingSetup) return;
    setSavingSetup(true);
    try {
      const res = await fetch(
        `/api/accounting/bank/accounts/${setupAcc.accountId}/settings`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            start_date: startDate,
            opening_statement_balance: openingBalance,
          }),
        }
      );
      const data = (await res.json()) as {
        success?: boolean;
        settings?: { openingDifference: string; openingDifferencePaise: number };
        error?: string;
      };
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to save setup", variant: "error" });
        setSavingSetup(false);
        return;
      }
      const diffMsg =
        data.settings && data.settings.openingDifferencePaise !== 0
          ? ` (Opening difference: ₹${data.settings.openingDifference})`
          : "";
      toast.show({
        title: `Bank setup saved${diffMsg}`,
        variant: "success",
      });
      setSetupAcc(null);
      setReloadTick((t) => t + 1);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setSavingSetup(false);
    }
  };

  return (
    <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-[var(--text-main)]">
          Banking & Reconciliation
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Import bank statements, match transactions with your books, and complete reconciliations
        </p>
      </div>

      {loading ? (
        <div className="p-8 text-center text-xs text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[2px] bg-[var(--bg-surface)]">
          Loading bank accounts...
        </div>
      ) : error ? (
        <div className="p-6 text-center text-xs text-rose-600 border border-rose-500/30 rounded-[2px] bg-rose-500/5">
          {error}
        </div>
      ) : accounts.length === 0 ? (
        <div className="p-10 text-center border border-[var(--border-subtle)] rounded-[2px] bg-[var(--bg-surface)] space-y-2">
          <Landmark className="w-8 h-8 text-[var(--text-faint)] mx-auto" />
          <div className="text-sm font-medium text-[var(--text-main)]">
            No bank or UPI accounts found
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Add a bank or UPI asset account in the Chart of accounts to reconcile it.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {accounts.map((acc) => (
            <div
              key={acc.accountId}
              className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-[var(--text-muted)]">
                      {acc.code}
                    </span>
                    <h2 className="text-sm font-semibold text-[var(--text-main)]">
                      {acc.name}
                    </h2>
                    <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                      {acc.subtype}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--text-muted)] mt-1">
                    {acc.lastReconciledDate
                      ? `Last reconciled ${formatIsoDate(acc.lastReconciledDate)} (₹${acc.lastReconciledBalance})`
                      : acc.configured
                        ? `Starts ${formatIsoDate(acc.startDate!)}`
                        : "Not configured yet"}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-[var(--text-muted)]">Book Balance</div>
                  <div className="text-sm font-mono font-semibold text-[var(--text-main)]">
                    {formatINR(fromPaiseNumber(acc.bookBalancePaise))}
                  </div>
                </div>
              </div>

              {acc.configured && acc.openingDifference && toPaise(acc.openingDifference) !== 0 && (
                <div className="p-2 rounded-[2px] border border-amber-500/30 bg-amber-500/10 text-[11px] text-amber-700 dark:text-amber-400">
                  Opening difference at start date: ₹{acc.openingDifference} (statement minus books)
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                  <div className="text-[11px] text-[var(--text-muted)]">Unmatched Statement</div>
                  <div className="font-mono font-semibold text-[var(--text-main)]">
                    {acc.unmatchedStatementCount}
                  </div>
                </div>
                <div className="p-2.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                  <div className="text-[11px] text-[var(--text-muted)]">Unmatched Books</div>
                  <div className="font-mono font-semibold text-[var(--text-main)]">
                    {acc.unmatchedLedgerCount}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {!acc.configured ? (
                  canWrite && (
                    <button
                      type="button"
                      onClick={() => {
                        setSetupAcc(acc);
                        setStartDate(getLocalTodayIso());
                        setOpeningBalance("0.00");
                      }}
                      className="px-3.5 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      <span>Set up</span>
                    </button>
                  )
                ) : (
                  <>
                    <Link
                      href={`/accounting/banking/${acc.accountId}?tab=import`}
                      className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 inline-flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Import statement</span>
                    </Link>
                    <Link
                      href={`/accounting/banking/${acc.accountId}`}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5"
                    >
                      <span>Reconcile</span>
                    </Link>
                    <Link
                      href={`/accounting/banking/${acc.accountId}/brs`}
                      className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 inline-flex items-center gap-1.5"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>BRS</span>
                    </Link>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {setupAcc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[var(--text-main)]">
              Set up {setupAcc.name}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Transactions dated on or before the start date are assumed already cleared.
            </p>
            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="block font-medium text-[var(--text-main)]">
                  Start Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-medium text-[var(--text-main)]">
                  Bank Statement Balance on Start Date (₹)
                </label>
                <input
                  type="text"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={savingSetup}
                onClick={() => setSetupAcc(null)}
                className="px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingSetup}
                onClick={handleSaveSetup}
                className="px-4 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] cursor-pointer"
              >
                {savingSetup ? "Saving..." : "Save Setup"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
