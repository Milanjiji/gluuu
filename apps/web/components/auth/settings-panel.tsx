"use client";

import { AlertTriangle, Eye, EyeOff, Loader2 } from "lucide-react";
import { signOut } from "next-auth/react";
import React, { useEffect, useState } from "react";

interface MeData {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  emailVerified: boolean;
  hasPassword: boolean;
  accountsUsed: number;
  accountsLimit: number;
}

export function SettingsPanel() {
  const [me, setMe] = useState<MeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/me")
      .then((r) => r.json())
      .then((data: MeData) => {
        if (active && data?.id) {
          setMe(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const expectedEmail = (me?.email || "").trim().toLowerCase();
  const emailMatches = Boolean(expectedEmail) && confirmation.trim().toLowerCase() === expectedEmail;

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleting) return;
    setErrorMsg(null);
    if (!emailMatches) {
      setErrorMsg("Type your email address to confirm.");
      return;
    }

    setDeleting(true);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmation,
          password: me?.hasPassword ? password : undefined,
        }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to delete account.");
        setDeleting(false);
        return;
      }
      await signOut({ callbackUrl: "/login" });
    } catch {
      setErrorMsg("Unable to reach server. Please try again.");
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] text-xs text-[var(--text-muted)]">
        Loading account details...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Account Summary */}
      <section className="p-6 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] space-y-4">
        <h2 className="text-sm font-semibold text-[var(--text-main)]">Account</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <p className="text-[var(--text-muted)]">Name</p>
            <p className="font-medium text-[var(--text-main)] mt-0.5">{me?.name || "—"}</p>
          </div>
          <div>
            <p className="text-[var(--text-muted)]">Email</p>
            <p className="font-medium text-[var(--text-main)] mt-0.5">{me?.email || "—"}</p>
          </div>
          <div>
            <p className="text-[var(--text-muted)]">Email status</p>
            <p className="font-medium text-[var(--text-main)] mt-0.5">
              {me?.emailVerified ? "Verified" : "Unverified"}
            </p>
          </div>
          <div>
            <p className="text-[var(--text-muted)]">WhatsApp accounts</p>
            <p className="font-medium text-[var(--text-main)] mt-0.5">
              {me ? `${me.accountsUsed} / ${me.accountsLimit}` : "—"}
            </p>
          </div>
        </div>
      </section>

      {/* Danger Zone: Delete my account */}
      <section className="p-6 bg-[var(--bg-surface)] border border-red-500/30 rounded-[2px] space-y-4">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[var(--text-main)]">Delete my account</h2>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Permanently unlinks all your WhatsApp sessions and deletes your user profile, chats,
              messages, and contacts. If you own a business, all its accounting data will be purged
              and any team members will lose access. This action cannot be undone.
            </p>
          </div>
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="p-3 rounded-[2px] border border-red-500/40 bg-red-500/10 text-xs text-red-600 dark:text-red-400"
          >
            {errorMsg}
          </div>
        ) : null}

        <form onSubmit={handleDelete} className="space-y-4 max-w-md">
          {me?.hasPassword ? (
            <div className="space-y-1.5">
              <label htmlFor="delete-password" className="block text-xs font-medium text-[var(--text-main)]">
                Current password
              </label>
              <div className="relative">
                <input
                  id="delete-password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-3 pr-9 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 px-2.5 flex items-center text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-[var(--text-muted)]">
              Signed in with Google. Type your email address below to confirm.
            </p>
          )}

          <div className="space-y-1.5">
            <label htmlFor="delete-confirm" className="block text-xs font-medium text-[var(--text-main)]">
              Type <span className="font-mono">{me?.email || "your email"}</span> to confirm
            </label>
            <input
              id="delete-confirm"
              type="text"
              required
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              placeholder={me?.email || "you@example.com"}
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500"
            />
          </div>

          <button
            type="submit"
            disabled={deleting || !emailMatches}
            className="px-4 py-2 rounded-[2px] bg-red-600 hover:bg-red-700 text-white font-medium text-xs inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            <span>{deleting ? "Deleting account..." : "Delete my account"}</span>
          </button>
        </form>
      </section>
    </div>
  );
}
