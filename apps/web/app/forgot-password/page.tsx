"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import React, { useState } from "react";
import { AuthCard } from "@/components/auth/auth-card";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to send reset link.");
      } else {
        setInfoMsg(
          data.message || "If an account exists for that email, we sent a password reset link."
        );
      }
    } catch {
      setErrorMsg("Unable to reach server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard
      title="Reset your password"
      subtitle="Enter your email address and we will send you a password reset link."
    >
      {infoMsg ? (
        <div
          role="status"
          className="p-3 rounded-[2px] border border-[#6B5B7B]/40 bg-[var(--dusty-purple-subtle)] text-xs text-[var(--text-main)]"
        >
          {infoMsg}
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="p-3 rounded-[2px] border border-red-500/40 bg-red-500/10 text-xs text-red-600 dark:text-red-400"
        >
          {errorMsg}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="forgot-email" className="block text-xs font-medium text-[var(--text-main)]">
            Email
          </label>
          <input
            id="forgot-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder:text-[var(--text-faint)] outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 px-4 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium text-xs flex items-center justify-center gap-2 transition-colors active:scale-[0.98] cursor-pointer disabled:opacity-60"
        >
          {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
          <span>{submitting ? "Sending..." : "Send reset link"}</span>
        </button>
      </form>

      <div className="pt-2 border-t border-[var(--border-subtle)] text-center">
        <Link href="/login" className="text-xs text-[#6B5B7B] hover:text-[#8E7D9F] transition-colors">
          Back to sign in
        </Link>
      </div>
    </AuthCard>
  );
}
