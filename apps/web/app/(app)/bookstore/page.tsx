"use client";

import React, { useEffect, useState } from "react";
import { Gift, Plus, Trash2 } from "lucide-react";
import { formatINR } from "@/components/accounting/format";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

interface VoucherRow {
  id: string;
  code: string;
  initial_amount: number;
  remaining_balance: number;
  recipient_name: string | null;
  is_active: boolean;
  created_at: string;
}

export default function BookstoreHubPage() {
  const { storeType } = useActiveBusinessRole();
  const [vouchers, setVouchers] = useState<VoucherRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [code, setCode] = useState("");
  const [amount, setAmount] = useState("500");
  const [recipient, setRecipient] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const loadVouchers = async () => {
    const res = await fetch("/api/accounting/bookstore/vouchers", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      if (d?.vouchers) setVouchers(d.vouchers);
    }
  };

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void fetch("/api/accounting/bookstore/vouchers", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (active && d?.vouchers) setVouchers(d.vouchers);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  if (storeType !== "bookstore") {
    return (
      <main className="p-6 max-w-4xl mx-auto">
        <div className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-muted)]">
          Switch the left sidebar Store Type to <strong>Bookstore &amp; Gifts</strong> to issue and manage Gift Vouchers.
        </div>
      </main>
    );
  }

  return (
    <main className="p-4 sm:p-6 max-w-5xl mx-auto space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[var(--text-main)]">Bookstore &amp; Gifts Hub</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Issue store gift vouchers for Counter Billing redemption and track remaining balances.
        </p>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setErr(null);
          if (!code.trim() || !(Number(amount) > 0)) return;
          setSaving(true);
          try {
            const res = await fetch("/api/accounting/bookstore/vouchers", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                code: code.trim().toUpperCase(),
                amount: Number(amount),
                recipientName: recipient.trim() || null,
              }),
            });
            const d = await res.json();
            if (!res.ok) {
              setErr(d?.error || "Could not issue voucher");
            } else {
              setCode("");
              setRecipient("");
              await loadVouchers();
            }
          } finally {
            setSaving(false);
          }
        }}
        className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
      >
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Gift className="w-4 h-4 text-[#6B5B7B]" />
          <span>Issue Gift Voucher</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Code (e.g. GIFT-500) *"
            className="px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
          />
          <input
            type="number"
            required
            min={1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount (₹) *"
            className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
          />
          <input
            type="text"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder="Recipient Name (optional)"
            className="px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
          />
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{saving ? "Issuing…" : "Issue Voucher"}</span>
          </button>
        </div>
        {err && <p className="text-xs text-rose-600">{err}</p>}
      </form>

      <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
        <h2 className="text-sm font-semibold">Issued Gift Vouchers</h2>
        {loading ? (
          <p className="text-xs text-[var(--text-muted)]">Loading vouchers…</p>
        ) : vouchers.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No gift vouchers issued yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                  <th className="py-2 text-left">Code</th>
                  <th className="py-2 text-left">Recipient</th>
                  <th className="py-2 text-right">Issued</th>
                  <th className="py-2 text-right">Balance</th>
                  <th className="py-2 text-right">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {vouchers.map((v) => (
                  <tr key={v.id} className="border-b border-[var(--border-subtle)]/50">
                    <td className="py-2.5 font-mono font-semibold text-[#6B5B7B]">{v.code}</td>
                    <td className="py-2.5">{v.recipient_name || "—"}</td>
                    <td className="py-2.5 text-right font-mono">{formatINR(v.initial_amount)}</td>
                    <td className="py-2.5 text-right font-mono font-semibold">
                      {formatINR(v.remaining_balance)}
                    </td>
                    <td className="py-2.5 text-right">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded-[2px] ${
                          v.is_active && v.remaining_balance > 0
                            ? "bg-emerald-500/10 text-emerald-600"
                            : "bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                        }`}
                      >
                        {v.is_active && v.remaining_balance > 0 ? "Active" : "Used"}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch(`/api/accounting/bookstore/vouchers?id=${v.id}`, {
                            method: "DELETE",
                          });
                          if (res.ok) await loadVouchers();
                        }}
                        className="p-1 rounded-[2px] border border-[var(--border-subtle)] text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
