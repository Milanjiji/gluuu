"use client";

// TODO: DELETE /masterdelete AND /api/masterdelete BEFORE PRODUCTION DEPLOYMENT!

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Lock, Trash2 } from "lucide-react";

export default function MasterDeletePage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/masterdelete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const d = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!res.ok || !d.success) {
        setError(d.error || "Failed to reset database");
        return;
      }

      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch {}

      setDone(true);
      window.setTimeout(() => {
        router.push("/login");
        router.refresh();
      }, 1000);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-[var(--bg-page)] text-[var(--text-main)] p-4">
      <div className="w-full max-w-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl p-6 space-y-5">
        <div className="flex items-start gap-2.5 p-3 rounded-[2px] border border-rose-300 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold">Development Master Reset</p>
            <p>
              Wipes <strong>all accounts, businesses, items, invoices, and ledger history</strong>.
              Remove <code className="font-mono">/masterdelete</code> before production deployment.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#6B5B7B]" />
              <span>Master Delete Password</span>
            </label>
            <input
              type="password"
              required
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
            />
          </div>

          {error && <p className="text-xs text-rose-600">{error}</p>}
          {done && (
            <p className="text-xs text-emerald-600 font-medium">
              All data wiped. Redirecting to sign in...
            </p>
          )}

          <button
            type="submit"
            disabled={busy || done}
            className="w-full px-4 py-2.5 rounded-[2px] bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            <span>{busy ? "Resetting everything..." : "Wipe Everything & Reset"}</span>
          </button>
        </form>
      </div>
    </main>
  );
}
