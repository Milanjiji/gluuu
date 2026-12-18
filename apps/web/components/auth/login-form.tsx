"use client";

import { Eye, EyeOff, Loader2 } from "lucide-react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useState } from "react";

interface LoginFormProps {
  googleEnabled: boolean;
  callbackUrl: string;
  initialVerified?: boolean;
  initialMode?: "login" | "signup";
  initialError?: string;
}

export function LoginForm({
  googleEnabled,
  callbackUrl,
  initialVerified = false,
  initialMode = "login",
  initialError,
}: LoginFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [resending, setResending] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(initialError || null);
  const [infoMsg, setInfoMsg] = useState<string | null>(
    initialVerified ? "Your email is confirmed. You can sign in now." : null
  );
  const [needsVerification, setNeedsVerification] = useState(false);

  const switchMode = (nextMode: "login" | "signup") => {
    setMode(nextMode);
    setErrorMsg(null);
    setInfoMsg(null);
    setNeedsVerification(false);
  };

  const handleGoogleSignIn = async () => {
    if (submitting || googleSubmitting) return;
    setGoogleSubmitting(true);
    setErrorMsg(null);
    await signIn("google", { callbackUrl });
  };

  const handleResendVerification = async () => {
    if (!email.trim() || resending) return;
    setResending(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json()) as { success?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || "Could not resend confirmation email.");
      } else {
        setInfoMsg(data.message || "If this account needs confirmation, we sent a new link.");
      }
    } catch {
      setErrorMsg("Unable to reach server. Please try again.");
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || googleSubmitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);
    setNeedsVerification(false);

    try {
      if (mode === "signup") {
        const res = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            password,
          }),
        });
        const data = (await res.json()) as { success?: boolean; message?: string; error?: string };
        if (!res.ok) {
          setErrorMsg(data.error || "Could not create account.");
        } else {
          setInfoMsg(data.message || "If this address can be used, we sent a confirmation email.");
          setPassword("");
        }
        return;
      }

      const result = await signIn("credentials", {
        email: email.trim(),
        password,
        redirect: false,
      });

      if (!result || result.error) {
        if (result?.code === "email_not_verified") {
          setNeedsVerification(true);
          setErrorMsg("Please confirm your email");
        } else if (result?.code?.startsWith("rate_limited:")) {
          const mins = result.code.split(":")[1] || "15";
          setErrorMsg(`Too many attempts, try again in ${mins} minutes`);
        } else {
          setErrorMsg("Invalid email or password.");
        }
        return;
      }

      router.push(callbackUrl);
      router.refresh();
    } catch {
      setErrorMsg("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Mode toggle */}
      <div className="grid grid-cols-2 gap-1 p-1 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-[2px]">
        <button
          type="button"
          onClick={() => switchMode("login")}
          className={`py-1.5 text-xs font-medium rounded-[2px] transition-colors cursor-pointer ${
            mode === "login"
              ? "bg-[#6B5B7B] text-white"
              : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
          }`}
        >
          Sign in
        </button>
        <button
          type="button"
          onClick={() => switchMode("signup")}
          className={`py-1.5 text-xs font-medium rounded-[2px] transition-colors cursor-pointer ${
            mode === "signup"
              ? "bg-[#6B5B7B] text-white"
              : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
          }`}
        >
          Create account
        </button>
      </div>

      {googleEnabled ? (
        <>
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={submitting || googleSubmitting}
            className="w-full py-2.5 px-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-main)] text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            {googleSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
            )}
            <span>Continue with Google</span>
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[var(--border-subtle)]" />
            <span className="px-3 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              or
            </span>
            <div className="flex-grow border-t border-[var(--border-subtle)]" />
          </div>
        </>
      ) : null}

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
          className="p-3 rounded-[2px] border border-red-500/40 bg-red-500/10 text-xs text-red-600 dark:text-red-400 space-y-2"
        >
          <p>{errorMsg}</p>
          {needsVerification ? (
            <button
              type="button"
              onClick={handleResendVerification}
              disabled={resending}
              className="px-2.5 py-1 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white text-[11px] font-medium cursor-pointer disabled:opacity-60"
            >
              {resending ? "Sending..." : "Resend email"}
            </button>
          ) : null}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "signup" ? (
          <div className="space-y-1.5">
            <label htmlFor="auth-name" className="block text-xs font-medium text-[var(--text-main)]">
              Name
            </label>
            <input
              id="auth-name"
              name="name"
              type="text"
              autoComplete="name"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder:text-[var(--text-faint)] outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
            />
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label htmlFor="auth-email" className="block text-xs font-medium text-[var(--text-main)]">
            Email
          </label>
          <input
            id="auth-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder:text-[var(--text-faint)] outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="auth-password"
              className="block text-xs font-medium text-[var(--text-main)]"
            >
              Password
            </label>
            {mode === "login" ? (
              <Link
                href="/forgot-password"
                className="text-[11px] text-[#6B5B7B] hover:text-[#8E7D9F] transition-colors"
              >
                Forgot password?
              </Link>
            ) : null}
          </div>
          <div className="relative">
            <input
              id="auth-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              required
              minLength={mode === "signup" ? 10 : 1}
              maxLength={72}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "signup" ? "At least 10 characters" : "Enter your password"}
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

        <button
          type="submit"
          disabled={submitting || googleSubmitting}
          className="w-full py-2.5 px-4 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium text-xs flex items-center justify-center gap-2 transition-colors active:scale-[0.98] cursor-pointer disabled:opacity-60"
        >
          {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
          <span>
            {mode === "signup"
              ? submitting
                ? "Creating account..."
                : "Create account"
              : submitting
              ? "Signing in..."
              : "Sign in"}
          </span>
        </button>
      </form>
    </div>
  );
}
