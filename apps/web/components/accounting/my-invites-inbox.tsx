"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MailCheck, Check, X } from "lucide-react";

interface PendingInvite {
  id: string;
  business_id: string;
  business_name: string;
  role: string;
  custom_role_name: string | null;
  expires_at: string;
}

export function MyInvitesInbox() {
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/team/invites/my", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { invites?: PendingInvite[] };
        setInvites(data.invites ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const onRefresh = () => void load();
    window.addEventListener("gluuu:invites-updated", onRefresh);
    return () => window.removeEventListener("gluuu:invites-updated", onRefresh);
  }, [load]);

  const handleAction = async (invite: PendingInvite, action: "accept" | "decline") => {
    setBusyId(invite.id);
    setMessage(null);
    try {
      const res = await fetch("/api/team/invites/my", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteId: invite.id, action }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setMessage(data.error || `Failed to ${action} invitation`);
        return;
      }
      window.dispatchEvent(new Event("gluuu:invites-updated"));
      if (action === "accept") {
        setMessage(`Joined ${invite.business_name}`);
        await load();
        window.location.reload();
      } else {
        setInvites((prev) => prev.filter((i) => i.id !== invite.id));
      }
    } finally {
      setBusyId(null);
    }
  };

  if (loading || invites.length === 0) return null;

  return (
    <section className="mb-6 rounded-[2px] border border-[#E3E0E8] dark:border-[#373440] bg-[var(--bg-surface)] p-4">
      <div className="flex items-center gap-2 mb-3">
        <MailCheck className="w-4 h-4 text-[#6B5B7B]" />
        <h2 className="text-sm font-semibold">Pending Invitations for You</h2>
        <span className="ml-auto rounded-[2px] bg-[#F2C14E] text-[#28282E] px-2 py-0.5 text-xs font-medium">
          {invites.length}
        </span>
      </div>
      {message && (
        <p className="mb-3 text-xs text-[#6B5B7B] font-medium">{message}</p>
      )}
      <div className="space-y-2">
        {invites.map((inv) => (
          <div
            key={inv.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[#E3E0E8] dark:border-[#373440] px-3 py-2"
          >
            <div>
              <p className="text-sm font-medium">{inv.business_name}</p>
              <p className="text-xs text-[var(--text-muted)]">
                Role: {inv.custom_role_name ? `${inv.custom_role_name} (${inv.role})` : inv.role}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busyId === inv.id}
                onClick={() => handleAction(inv, "accept")}
                className="inline-flex items-center gap-1 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Accept
              </button>
              <button
                type="button"
                disabled={busyId === inv.id}
                onClick={() => handleAction(inv, "decline")}
                className="inline-flex items-center gap-1 rounded-[2px] border border-[#E3E0E8] dark:border-[#373440] hover:bg-[#6B5B7B]/10 px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Decline
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
