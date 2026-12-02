"use client";

import { Eye, EyeOff, Loader2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import React, { Suspense, useState } from "react";
import { AuthCard } from "@/components/auth/auth-card";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    if (!token) {
      setErrorMsg("Missing reset token. Request a new password reset link.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to reset password.");
      } else {
        setDoneMsg(data.message || "Your password has been updated. You can now sign in.");
        setPassword("");
        setConfirmPassword("");
      }
    } catch {
      setErrorMsg("Unable to reach server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard
      title="Choose a new password"
      subtitle="Enter a strong password between 10 and 72 characters."
    >
      {doneMsg ? (
        <div className="space-y-4">
          <div
            role="status"
            className="p-3 rounded-[2px] border border-[#6B5B7B]/40 bg-[var(--dusty-purple-subtle)] text-xs text-[var(--text-main)]"
          >
            {doneMsg}
          </div>
          <Link
            href="/login"
            className="block w-full text-center py-2.5 px-4 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium text-xs transition-colors"
          >
            Go to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg ? (
            <div
              role="alert"
              className="p-3 rounded-[2px] border border-red-500/40 bg-red-500/10 text-xs text-red-600 dark:text-red-400"
            >
              {errorMsg}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="reset-password" className="block text-xs font-medium text-[var(--text-main)]">
              New password
            </label>
            <div className="relative">
              <input
                id="reset-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={10}
                maxLength={72}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 10 characters"
                className="w-full pl-3 pr-9 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder:text-[var(--text-faint)] outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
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

          <div className="space-y-1.5">
            <label htmlFor="reset-confirm" className="block text-xs font-medium text-[var(--text-main)]">
              Confirm password
            </label>
            <input
              id="reset-confirm"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={10}
              maxLength={72}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat new password"
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder:text-[var(--text-faint)] outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium text-xs flex items-center justify-center gap-2 transition-colors active:scale-[0.98] cursor-pointer disabled:opacity-60"
          >
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            <span>{submitting ? "Updating..." : "Update password"}</span>
          </button>
        </form>
      )}
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<AuthCard title="Choose a new password"><p className="text-xs text-[var(--text-muted)]">Loading...</p></AuthCard>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
