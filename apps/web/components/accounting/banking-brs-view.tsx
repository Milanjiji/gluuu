"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, Printer } from "lucide-react";
import { formatINR, formatIsoDate } from "@/components/accounting/format";
import { escapeCsvCell } from "@/lib/accounting/bank-parse";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { getLocalTodayIso } from "@/lib/accounting/estimates";

interface BrsItem {
  id: string;
  date: string;
  entryNumber?: string;
  description: string;
  contactName?: string | null;
  amount: string;
}

interface BrsData {
  account: { id: string; code: string; name: string; subtype: string };
  asOf: string;
  startDate: string;
  booksBalance: string;
  depositsInTransit: { total: string; count: number; items: BrsItem[] };
  paymentsNotCleared: { total: string; count: number; items: BrsItem[] };
  clearedEarly: { total: string; count: number; items: BrsItem[] };
  adjustedBooksBalance: string;
  openingDifference: string;
  adjustedWithOpeningDiff: string;
  statementBalance: string;
  difference: string;
  matches: boolean;
}

export function BankingBrsView({
  accountId,
  initialAsOf,
}: {
  accountId: string;
  initialAsOf?: string;
}) {
  const router = useRouter();
  const [asOf, setAsOf] = useState(initialAsOf || getLocalTodayIso());
  const [businessName, setBusinessName] = useState("Your Business");
  const [brs, setBrs] = useState<BrsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandDeposits, setExpandDeposits] = useState(true);
  const [expandPayments, setExpandPayments] = useState(true);

  useEffect(() => {
    let active = true;
    async function run() {
      try {
        const [brsRes, setRes] = await Promise.all([
          fetch(`/api/accounting/bank/accounts/${accountId}/brs?asOf=${asOf}`),
          fetch("/api/accounting/settings"),
        ]);
        if (!active) return;
        if (brsRes.status === 401 || setRes.status === 401) {
          router.push("/login");
          return;
        }
        const brsJson = (await brsRes.json()) as {
          success?: boolean;
          brs?: BrsData;
          error?: string;
        };
        const setJson = (await setRes.json()) as {
          settings?: { business_name?: string | null };
        };
        if (!brsRes.ok || !brsJson.success || !brsJson.brs) {
          setError(brsJson.error || "Failed to load Bank Reconciliation Statement");
          setLoading(false);
          return;
        }
        setBrs(brsJson.brs);
        if (setJson.settings?.business_name) {
          setBusinessName(setJson.settings.business_name);
        }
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
  }, [accountId, asOf, router]);

  const handleExportCsv = () => {
    if (!brs) return;
    const rows: string[][] = [
      ["Bank Reconciliation Statement"],
      ["Business", businessName],
      ["Account", `${brs.account.code} - ${brs.account.name}`],
      ["As of", brs.asOf],
      [],
      ["Section", "Date", "Entry #", "Description", "Amount (INR)"],
      ["Balance per books", brs.asOf, "", "", brs.booksBalance],
      ...brs.depositsInTransit.items.map((it) => [
        "Less: Deposit in transit",
        it.date,
        it.entryNumber || "",
        it.description,
        `-${it.amount}`,
      ]),
      ...brs.paymentsNotCleared.items.map((it) => [
        "Add: Payment not cleared",
        it.date,
        it.entryNumber || "",
        it.description,
        it.amount,
      ]),
      ...brs.clearedEarly.items.map((it) => [
        "Cleared early",
        it.date,
        it.entryNumber || "",
        it.description,
        it.amount,
      ]),
      ["Adjusted books balance", brs.asOf, "", "", brs.adjustedBooksBalance],
      ["Opening difference", brs.startDate, "", "", brs.openingDifference],
      ["Adjusted + Opening diff", brs.asOf, "", "", brs.adjustedWithOpeningDiff],
      ["Balance per bank statement", brs.asOf, "", "", brs.statementBalance],
      ["Difference", brs.asOf, "", "", brs.difference],
    ];
    const csv = rows.map((r) => r.map(escapeCsvCell).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `brs-${brs.account.code}-${brs.asOf}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Link
            href={`/accounting/banking/${accountId}`}
            className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <h1 className="text-lg font-semibold text-[var(--text-main)]">
            Bank Reconciliation Statement
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={asOf}
            onChange={(e) => setAsOf(e.target.value)}
            className="px-3 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          />
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!brs}
            className="px-3 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-xs text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[2px] bg-[var(--bg-surface)]">
          Loading Bank Reconciliation Statement...
        </div>
      ) : error || !brs ? (
        <div className="p-6 text-center text-xs text-rose-600 border border-rose-500/30 rounded-[2px] bg-rose-500/5">
          {error || "Unable to load BRS"}
        </div>
      ) : (
        <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4 text-xs">
          <div className="flex flex-wrap justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <div className="text-sm font-semibold text-[var(--text-main)]">
                {businessName}
              </div>
              <div className="text-[var(--text-muted)]">
                {brs.account.code} — {brs.account.name}
              </div>
            </div>
            <div className="text-right">
              <div className="font-mono text-[var(--text-muted)]">
                As of {formatIsoDate(brs.asOf)}
              </div>
              <span
                className={`inline-block mt-1 px-2 py-0.5 text-[11px] font-medium rounded-[2px] border ${
                  brs.matches
                    ? "bg-emerald-500/15 text-emerald-700 border-emerald-500/30"
                    : "bg-rose-500/15 text-rose-700 border-rose-500/30"
                }`}
              >
                {brs.matches ? "Matches" : `Differs by ₹${brs.difference}`}
              </span>
            </div>
          </div>

          <div className="space-y-2 font-mono">
            <div className="flex justify-between py-1.5 border-b border-[var(--border-subtle)]">
              <span className="font-sans font-medium">Balance per books</span>
              <span>{formatINR(fromPaiseNumber(toPaise(brs.booksBalance)))}</span>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setExpandDeposits((v) => !v)}
                className="w-full flex justify-between py-1.5 text-left cursor-pointer hover:text-[#6B5B7B]"
              >
                <span className="font-sans">
                  Less: Deposits in transit ({brs.depositsInTransit.count})
                </span>
                <span>-{formatINR(fromPaiseNumber(toPaise(brs.depositsInTransit.total)))}</span>
              </button>
              {expandDeposits && brs.depositsInTransit.items.length > 0 && (
                <div className="pl-4 space-y-1 text-[11px] text-[var(--text-muted)]">
                  {brs.depositsInTransit.items.map((it) => (
                    <div key={it.id} className="flex justify-between">
                      <span className="font-sans">
                        {formatIsoDate(it.date)} · #{it.entryNumber} · {it.description}
                      </span>
                      <span>-{formatINR(fromPaiseNumber(toPaise(it.amount)))}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <button
                type="button"
                onClick={() => setExpandPayments((v) => !v)}
                className="w-full flex justify-between py-1.5 text-left cursor-pointer hover:text-[#6B5B7B]"
              >
                <span className="font-sans">
                  Add: Payments not yet cleared ({brs.paymentsNotCleared.count})
                </span>
                <span>+{formatINR(fromPaiseNumber(toPaise(brs.paymentsNotCleared.total)))}</span>
              </button>
              {expandPayments && brs.paymentsNotCleared.items.length > 0 && (
                <div className="pl-4 space-y-1 text-[11px] text-[var(--text-muted)]">
                  {brs.paymentsNotCleared.items.map((it) => (
                    <div key={it.id} className="flex justify-between">
                      <span className="font-sans">
                        {formatIsoDate(it.date)} · #{it.entryNumber} · {it.description}
                      </span>
                      <span>+{formatINR(fromPaiseNumber(toPaise(it.amount)))}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {brs.clearedEarly.count > 0 && (
              <div className="flex justify-between py-1.5">
                <span className="font-sans">
                  Cleared early items ({brs.clearedEarly.count})
                </span>
                <span>{formatINR(fromPaiseNumber(toPaise(brs.clearedEarly.total)))}</span>
              </div>
            )}

            <div className="flex justify-between py-1.5 border-t border-[var(--border-subtle)] font-semibold">
              <span className="font-sans">Adjusted books balance</span>
              <span>{formatINR(fromPaiseNumber(toPaise(brs.adjustedBooksBalance)))}</span>
            </div>

            <div className="flex justify-between py-1.5">
              <span className="font-sans">Opening difference</span>
              <span>{formatINR(fromPaiseNumber(toPaise(brs.openingDifference)))}</span>
            </div>

            <div className="flex justify-between py-1.5 border-t border-[var(--border-subtle)]">
              <span className="font-sans">Balance per bank statement</span>
              <span>{formatINR(fromPaiseNumber(toPaise(brs.statementBalance)))}</span>
            </div>

            <div className="flex justify-between py-2 border-t border-[var(--border-subtle)] font-semibold text-sm">
              <span className="font-sans">Difference</span>
              <span>{formatINR(fromPaiseNumber(toPaise(brs.difference)))}</span>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
