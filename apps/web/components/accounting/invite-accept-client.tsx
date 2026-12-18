"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { CheckCircle2, Loader2, AlertTriangle, LogIn, UserPlus } from "lucide-react";
import { invalidateActiveBusinessCache } from "@/components/accounting/use-active-business-role";

interface PreviewPayload {
  valid: boolean;
  businessName?: string;
  role?: "accountant" | "staff";
  invitedEmailMasked?: string;
  emailMatches?: boolean;
  emailVerified?: boolean;
  error?: string;
}

export function InviteAcceptClient({ token }: { token: string }) {
  const { data: session, status } = useSession();
  const [preview, setPreview] = useState<PreviewPayload | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [resendingVerify, setResendingVerify] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const invitePath = `/invite/${encodeURIComponent(token)}`;
  const loading = status === "loading" || (status === "authenticated" && preview === null);

  useEffect(() => {
    if (status !== "authenticated") return;
    let active = true;
    fetch(`/api/team/invites/preview?token=${encodeURIComponent(token)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const data = (await res.json()) as PreviewPayload;
        if (!active) return;
        setPreview(res.ok ? data : { valid: false, error: data.error || "This invite link is not valid or has expired." });
      })
      .catch(() => {
        if (active) {
          setPreview({ valid: false, error: "This invite link is not valid or has expired." });
        }
      });
    return () => {
      active = false;
    };
  }, [status, token]);

  const handleAccept = async () => {
    if (accepting) return;
    setAccepting(true);
    setErrMsg(null);
    try {
      const res = await fetch("/api/team/invites/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok) {
        setErrMsg(data.error || "Could not accept invitation.");
        return;
      }
      invalidateActiveBusinessCache();
      window.location.href = "/accounting";
    } catch {
      setErrMsg("Unable to reach server. Please try again.");
    } finally {
      setAccepting(false);
    }
  };

  const handleResendVerification = async () => {
    const email = session?.user?.email;
    if (!email || resendingVerify) return;
    setResendingVerify(true);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      setInfoMsg(res.ok ? data.message || "Verification email sent." : data.error || "Could not send verification email.");
    } finally {
      setResendingVerify(false);
    }
  };

  if (status === "loading" || loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Checking invitation...</span>
      </div>
    );
  }

  if (status === "unauthenticated") {
    return (
      <div className="space-y-4">
        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
          Sign in or create an account to join this business. Use the email address this invitation was sent to.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <Link
            href={`/login?callbackUrl=${encodeURIComponent(invitePath)}`}
            className="flex-1 py-2 px-3 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium text-xs inline-flex items-center justify-center gap-1.5"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign in</span>
          </Link>
          <Link
            href={`/login?mode=signup&callbackUrl=${encodeURIComponent(invitePath)}`}
            className="flex-1 py-2 px-3 rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white font-medium text-xs inline-flex items-center justify-center gap-1.5"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Create account</span>
          </Link>
        </div>
      </div>
    );
  }

  if (!preview || !preview.valid) {
    return (
      <div className="space-y-4">
        <div className="p-3 rounded-[2px] border border-rose-500/40 bg-rose-500/10 text-xs text-rose-600 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{preview?.error || "This invite link is not valid or has expired."}</span>
        </div>
        <Link
          href="/accounting"
          className="inline-block text-xs text-[#6B5B7B] hover:text-[#8E7D9F]"
        >
          Go to accounting
        </Link>
      </div>
    );
  }

  if (!preview.emailMatches) {
    return (
      <div className="space-y-4">
        <div className="p-3 rounded-[2px] border border-[#F2C14E]/60 bg-[#FEF9EC] dark:bg-[#2C2535] text-xs text-[var(--text-main)] leading-relaxed">
          You&apos;re signed in as <strong>{session?.user?.email}</strong>. This invite was sent to{" "}
          <strong className="font-mono">{preview.invitedEmailMasked}</strong>. Sign out and use the invited email.
        </div>
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: invitePath })}
          className="w-full py-2 px-3 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white text-xs font-medium cursor-pointer"
        >
          Sign out and switch account
        </button>
      </div>
    );
  }

  if (!preview.emailVerified) {
    return (
      <div className="space-y-4">
        <div className="p-3 rounded-[2px] border border-[#F2C14E]/60 bg-[#FEF9EC] dark:bg-[#2C2535] text-xs text-[var(--text-main)]">
          Verify your email address first before accepting this invitation.
        </div>
        {infoMsg ? <p className="text-xs text-[#6B5B7B]">{infoMsg}</p> : null}
        <button
          type="button"
          disabled={resendingVerify}
          onClick={handleResendVerification}
          className="w-full py-2 px-3 rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
        >
          {resendingVerify ? "Sending..." : "Resend verification email"}
        </button>
      </div>
    );
  }

  const roleDesc =
    preview.role === "accountant"
      ? "Accountant: can view, create, and edit records"
      : "Staff: can view records only";

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2 text-xs">
        <p className="text-[var(--text-muted)]">You have been invited to join</p>
        <p className="text-sm font-semibold text-[var(--text-main)]">{preview.businessName}</p>
        <p className="text-[var(--text-main)]">{roleDesc}</p>
        <p className="text-[11px] text-[var(--text-muted)]">
          Invited email: <span className="font-mono">{preview.invitedEmailMasked}</span>
        </p>
      </div>

      {errMsg ? (
        <div className="p-3 rounded-[2px] border border-rose-500/40 bg-rose-500/10 text-xs text-rose-600">
          {errMsg}
        </div>
      ) : null}

      <button
        type="button"
        disabled={accepting}
        onClick={handleAccept}
        className="w-full py-2.5 px-4 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
      >
        {accepting ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <CheckCircle2 className="w-4 h-4" />
        )}
        <span>{accepting ? "Accepting..." : "Accept invitation"}</span>
      </button>
    </div>
  );
}
