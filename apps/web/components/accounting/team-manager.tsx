"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Copy,
  Loader2,
  Mail,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
  LogOut,
  X,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { CustomRolesMatrix } from "@/components/accounting/custom-roles-matrix";
import type { CustomRoleRecord } from "@/lib/accounting/custom-roles-schema";
import {
  invalidateActiveBusinessCache,
  useActiveBusinessRole,
} from "@/components/accounting/use-active-business-role";
import { MAX_MEMBERS, MAX_PENDING_INVITES } from "@/lib/accounting/team-config";

interface MemberRow {
  userId: string;
  name: string | null;
  email: string;
  role: "owner" | "accountant" | "staff" | "cashier";
  addedAt: string;
}

interface InviteRow {
  id: string;
  email: string;
  role: "accountant" | "staff" | "cashier";
  isExpired: boolean;
  invitedByLabel: string | null;
  expiresAt: string;
  lastSentAt: string | null;
  sendCount: number;
  createdAt: string;
}

export function TeamManager() {
  const { role, activeBusiness } = useActiveBusinessRole();
  const isOwner = role === "owner";

  const [meId, setMeId] = useState<string>("");
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Invite modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"accountant" | "staff" | "cashier">("accountant");
  const [showAdvancedInvite, setShowAdvancedInvite] = useState(false);
  const [selectedCustomRole, setSelectedCustomRole] = useState<CustomRoleRecord | null>(null);
  const [inviteSubmitting, setInviteSubmitting] = useState(false);

  // One-time copyable invite link returned immediately after send/resend
  const [recentLinks, setRecentLinks] = useState<Record<string, { url: string; emailSent: boolean }>>({});

  // Confirm modals
  const [removeTarget, setRemoveTarget] = useState<MemberRow | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<InviteRow | null>(null);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 4000);
  };

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [meRes, memRes] = await Promise.all([
        fetch("/api/me", { cache: "no-store" }),
        fetch("/api/team/members", { cache: "no-store" }),
      ]);
      if (meRes.ok) {
        const meJson = (await meRes.json()) as { id?: string };
        setMeId(meJson.id || "");
      }
      if (!memRes.ok) {
        const errBody = (await memRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || "Failed to load team members");
      }
      const memJson = (await memRes.json()) as { members?: MemberRow[] };
      setMembers(memJson.members || []);

      if (isOwner) {
        const invRes = await fetch("/api/team/invites", { cache: "no-store" });
        if (invRes.ok) {
          const invJson = (await invRes.json()) as { invites?: InviteRow[] };
          setInvites(invJson.invites || []);
        }
      } else {
        setInvites([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load team");
    } finally {
      setLoading(false);
    }
  }, [isOwner]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  const nonOwnerCount = members.filter((m) => m.role !== "owner").length;
  const livePendingCount = invites.filter((i) => !i.isExpired).length;

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inviteSubmitting) return;
    setInviteSubmitting(true);
    try {
      const res = await fetch("/api/team/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: inviteEmail.trim(),
          role: inviteRole,
          customRoleId: selectedCustomRole?.id ?? null,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        invite?: InviteRow;
        inviteUrl?: string;
        emailSent?: boolean;
      };
      if (!res.ok) {
        showToast(data.error || "Could not send invitation");
        return;
      }
      if (data.invite && data.inviteUrl) {
        setRecentLinks((prev) => ({
          ...prev,
          [data.invite!.id]: { url: data.inviteUrl!, emailSent: Boolean(data.emailSent) },
        }));
      }
      setInviteEmail("");
      setSelectedCustomRole(null);
      setShowAdvancedInvite(false);
      setInviteOpen(false);
      showToast(
        data.emailSent
          ? "Invitation email sent."
          : "Invitation created, but email failed to send. Use Copy invite link."
      );
      await loadData();
    } finally {
      setInviteSubmitting(false);
    }
  };

  const handleChangeRole = async (member: MemberRow, newRole: "accountant" | "staff" | "cashier") => {
    if (member.role === newRole) return;
    const res = await fetch(`/api/team/members/${member.userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: newRole }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      showToast(data.error || "Could not update role");
      return;
    }
    showToast(`Updated ${member.name || member.email} to ${newRole}.`);
    await loadData();
  };

  const handleRemoveMember = async () => {
    if (!removeTarget || actionBusy) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/team/members/${removeTarget.userId}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        showToast(data.error || "Could not remove member");
        return;
      }
      showToast(`Removed ${removeTarget.name || removeTarget.email} from the team.`);
      setRemoveTarget(null);
      await loadData();
    } finally {
      setActionBusy(false);
    }
  };

  const handleResendInvite = async (inv: InviteRow) => {
    const res = await fetch(`/api/team/invites/${inv.id}/resend`, { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      inviteUrl?: string;
      emailSent?: boolean;
    };
    if (!res.ok) {
      showToast(data.error || "Could not resend invitation");
      return;
    }
    if (data.inviteUrl) {
      setRecentLinks((prev) => ({
        ...prev,
        [inv.id]: { url: data.inviteUrl!, emailSent: Boolean(data.emailSent) },
      }));
    }
    showToast(
      data.emailSent
        ? `Resent invitation to ${inv.email}.`
        : "Rotated invite link, but email failed. Use Copy link."
    );
    await loadData();
  };

  const handleRevokeInvite = async () => {
    if (!revokeTarget || actionBusy) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/team/invites/${revokeTarget.id}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        showToast(data.error || "Could not revoke invitation");
        return;
      }
      showToast(`Revoked invitation for ${revokeTarget.email}.`);
      setRevokeTarget(null);
      await loadData();
    } finally {
      setActionBusy(false);
    }
  };

  const handleLeaveBusiness = async () => {
    if (!activeBusiness || actionBusy) return;
    setActionBusy(true);
    try {
      const res = await fetch("/api/team/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId: activeBusiness.id }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        showToast(data.error || "Could not leave business");
        return;
      }
      invalidateActiveBusinessCache();
      window.location.href = "/accounting";
    } finally {
      setActionBusy(false);
    }
  };

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast("Invite link copied to clipboard.");
    } catch {
      showToast("Could not copy link automatically.");
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-main)]">Team</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Manage who has access to {activeBusiness?.ownerLabel || "this business"}&apos;s books.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!isOwner && activeBusiness && !activeBusiness.isOwnBusiness ? (
            <button
              type="button"
              onClick={() => setLeaveConfirmOpen(true)}
              className="px-3 py-1.5 rounded-[2px] border border-rose-500/40 text-rose-600 hover:bg-rose-500/10 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Leave this business</span>
            </button>
          ) : null}
          {isOwner ? (
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="px-3.5 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Invite someone</span>
            </button>
          ) : null}
        </div>
      </div>

      {toastMsg ? (
        <div className="px-3 py-2 rounded-[2px] border border-[#6B5B7B]/40 bg-[#F4F0F7] dark:bg-[#2C2535] text-xs text-[var(--text-main)]">
          {toastMsg}
        </div>
      ) : null}

      {error ? (
        <div className="p-4 rounded-[2px] border border-rose-500/40 bg-rose-500/10 text-xs text-rose-600">
          {error}
        </div>
      ) : null}

      {/* Members Table */}
      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#6B5B7B]" />
            <h2 className="text-sm font-semibold text-[var(--text-main)]">Members</h2>
          </div>
          <span className="text-xs font-mono text-[var(--text-muted)]">
            {nonOwnerCount} / {MAX_MEMBERS} team members
          </span>
        </div>

        {loading ? (
          <div className="p-6 flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading members...</span>
          </div>
        ) : members.length === 0 ? (
          <div className="p-6 text-xs text-[var(--text-muted)]">No members found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                  <th className="py-2.5 px-4 font-medium">Name</th>
                  <th className="py-2.5 px-4 font-medium">Email</th>
                  <th className="py-2.5 px-4 font-medium">Role</th>
                  <th className="py-2.5 px-4 font-medium">Added</th>
                  {isOwner ? <th className="py-2.5 px-4 font-medium text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.userId} className="border-b border-[var(--border-subtle)] last:border-b-0">
                    <td className="py-2.5 px-4 font-medium text-[var(--text-main)]">
                      <span>{m.name || "—"}</span>
                      {m.userId === meId ? (
                        <span className="ml-2 px-1.5 py-0.5 text-[10px] font-mono bg-[#6B5B7B]/15 text-[#6B5B7B] rounded-[2px]">
                          You
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-4 text-[var(--text-muted)]">{m.email}</td>
                    <td className="py-2.5 px-4">
                      {isOwner && m.role !== "owner" ? (
                        <div className="w-36">
                          <AccountingSelect
                            ariaLabel={`Role for ${m.email}`}
                            value={m.role}
                            onChange={(val) => handleChangeRole(m, val)}
                            options={[
                              { value: "accountant", label: "Accountant" },
                              { value: "staff", label: "Staff" },
                              { value: "cashier", label: "Cashier" },
                            ]}
                          />
                        </div>
                      ) : (
                        <span className="px-2 py-0.5 text-[11px] font-medium rounded-[2px] bg-[#6B5B7B]/10 text-[#6B5B7B] capitalize">
                          {m.role}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-[var(--text-muted)]">
                      {m.addedAt.slice(0, 10)}
                    </td>
                    {isOwner ? (
                      <td className="py-2.5 px-4 text-right">
                        {m.role !== "owner" ? (
                          <button
                            type="button"
                            onClick={() => setRemoveTarget(m)}
                            className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-rose-500 text-rose-600 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[var(--text-faint)]">—</span>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Pending Invites Table (Owner only) */}
      {isOwner ? (
        <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#6B5B7B]" />
              <h2 className="text-sm font-semibold text-[var(--text-main)]">Pending invitations</h2>
            </div>
            <span className="text-xs font-mono text-[var(--text-muted)]">
              {livePendingCount} / {MAX_PENDING_INVITES} pending
            </span>
          </div>

          {invites.length === 0 ? (
            <div className="p-6 text-xs text-[var(--text-muted)]">
              No pending invitations. Click &ldquo;Invite someone&rdquo; to invite an accountant or staff member.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                    <th className="py-2.5 px-4 font-medium">Email</th>
                    <th className="py-2.5 px-4 font-medium">Role</th>
                    <th className="py-2.5 px-4 font-medium">Sent</th>
                    <th className="py-2.5 px-4 font-medium">Expires</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {invites.map((inv) => {
                    const recent = recentLinks[inv.id];
                    return (
                      <tr key={inv.id} className="border-b border-[var(--border-subtle)] last:border-b-0">
                        <td className="py-2.5 px-4 font-medium text-[var(--text-main)]">{inv.email}</td>
                        <td className="py-2.5 px-4 capitalize text-[var(--text-muted)]">{inv.role}</td>
                        <td className="py-2.5 px-4 text-[var(--text-muted)]">
                          {(inv.lastSentAt || inv.createdAt).slice(0, 10)} ({inv.sendCount}x)
                        </td>
                        <td className="py-2.5 px-4 text-[var(--text-muted)]">{inv.expiresAt.slice(0, 10)}</td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`px-2 py-0.5 text-[11px] font-medium rounded-[2px] ${
                              inv.isExpired
                                ? "bg-rose-500/10 text-rose-600"
                                : "bg-[#F2C14E]/20 text-[#9A7210]"
                            }`}
                          >
                            {inv.isExpired ? "Expired" : "Pending"}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                          {recent ? (
                            <button
                              type="button"
                              onClick={() => copyLink(recent.url)}
                              className="px-2 py-1 rounded-[2px] border border-[#6B5B7B] text-[#6B5B7B] hover:bg-[#6B5B7B]/10 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                              <span>Copy link</span>
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => handleResendInvite(inv)}
                            className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-main)] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Resend</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRevokeTarget(inv)}
                            className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-rose-500 text-rose-600 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            <span>Revoke</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {/* Invite Modal */}
      {inviteOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            className={`w-full ${
              showAdvancedInvite ? "max-w-2xl" : "max-w-md"
            } max-h-[90vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-5 space-y-4 shadow-lg transition-all`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-main)]">Invite someone</h3>
              <button
                type="button"
                onClick={() => {
                  setInviteOpen(false);
                  setShowAdvancedInvite(false);
                }}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSendInvite} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="invite-email" className="block text-xs font-medium text-[var(--text-main)]">
                  Email address
                </label>
                <input
                  id="invite-email"
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="accountant@example.com"
                  className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">Role</label>
                <AccountingSelect
                  ariaLabel="Invite role"
                  value={inviteRole}
                  onChange={(v) => setInviteRole(v)}
                  options={[
                    { value: "accountant", label: "Accountant — can view, create & edit" },
                    { value: "staff", label: "Staff — read-only access" },
                    { value: "cashier", label: "Cashier — counter billing (/billing) only" },
                  ]}
                />
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  Only the owner can delete records, change settings, lock books, or view the audit trail.
                </p>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-3">
                <button
                  type="button"
                  onClick={() => setShowAdvancedInvite((prev) => !prev)}
                  className="w-full flex items-center justify-between text-xs font-medium text-[#6B5B7B] hover:text-[#8E7D9F] cursor-pointer"
                >
                  <span>
                    Advanced settings — Custom role &amp; permissions
                    {selectedCustomRole ? ` (${selectedCustomRole.name})` : ""}
                  </span>
                  {showAdvancedInvite ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
                {showAdvancedInvite ? (
                  <div className="mt-3">
                    <CustomRolesMatrix embedded onSelectRole={setSelectedCustomRole} />
                  </div>
                ) : null}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={inviteSubmitting}
                  className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {inviteSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>Send invite</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Remove Member Confirm */}
      {removeTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-5 space-y-3 shadow-lg">
            <h3 className="text-sm font-semibold text-[var(--text-main)]">Remove team member?</h3>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              <strong>{removeTarget.name || removeTarget.email}</strong> will immediately lose access to this business&apos;s books, reports, and documents. Existing audit records stay intact.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRemoveTarget(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleRemoveMember}
                className="px-3 py-1.5 rounded-[2px] bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {actionBusy ? "Removing..." : "Remove"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Revoke Invite Confirm */}
      {revokeTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-5 space-y-3 shadow-lg">
            <h3 className="text-sm font-semibold text-[var(--text-main)]">Revoke invitation?</h3>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              The invite link sent to <strong>{revokeTarget.email}</strong> will stop working immediately.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleRevokeInvite}
                className="px-3 py-1.5 rounded-[2px] bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {actionBusy ? "Revoking..." : "Revoke"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Leave Business Confirm */}
      {leaveConfirmOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-5 space-y-3 shadow-lg">
            <h3 className="text-sm font-semibold text-[var(--text-main)]">Leave this business?</h3>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              You will immediately lose access to {activeBusiness?.ownerLabel || "this business"} and be switched back to your own business.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLeaveConfirmOpen(false)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleLeaveBusiness}
                className="px-3 py-1.5 rounded-[2px] bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {actionBusy ? "Leaving..." : "Leave business"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
