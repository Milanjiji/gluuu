"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  AlertTriangle,
  ArrowLeft,
  Edit3,
  ExternalLink,
  Pause,
  Play,
  Trash2,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { DeleteConfirmModal } from "@/components/accounting/accounting-ui";
import { AuditEntityHistory } from "@/components/accounting/accounting-audit";
import { formatIsoDate } from "@/components/accounting/format";

interface ProfileDetail {
  id: string;
  kind: "invoice" | "expense";
  name: string;
  status: "active" | "paused" | "completed";
  frequency_label: string;
  start_date: string;
  end_date: string | null;
  max_occurrences: number | null;
  occurrences_created: number;
  next_run_date: string | null;
  last_error: string | null;
  consecutive_failures: number;
  contact_name: string | null;
  next_dates_preview: string[];
  payload: Record<string, unknown>;
}

interface RunRow {
  id: string;
  scheduled_date: string;
  status: "success" | "failed";
  document_type: "invoice" | "expense" | null;
  document_id: string | null;
  invoice_number: string | null;
  error: string | null;
  created_at: string;
}

export function RecurringDetail({ profileId }: { profileId: string }) {
  const router = useRouter();
  const { data: session } = useSession();
  const role = session?.user?.role || "owner";
  const canWrite = role === "owner" || role === "accountant";
  const canDelete = role === "owner";
  const toast = useToast();

  const [profile, setProfile] = useState<ProfileDetail | null>(null);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    async function run() {
      try {
        const [pRes, rRes] = await Promise.all([
          fetch(`/api/accounting/recurring/${profileId}`),
          fetch(`/api/accounting/recurring/${profileId}/runs`),
        ]);
        if (!active) return;
        if (pRes.status === 401 || rRes.status === 401) {
          router.push("/login");
          return;
        }
        const pJson = (await pRes.json()) as {
          success?: boolean;
          profile?: ProfileDetail;
          error?: string;
        };
        const rJson = (await rRes.json()) as {
          success?: boolean;
          runs?: RunRow[];
        };
        if (!pRes.ok || !pJson.success || !pJson.profile) {
          setError(pJson.error || "Recurring profile not found");
          setLoading(false);
          return;
        }
        setProfile(pJson.profile);
        setRuns(rJson.runs || []);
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
  }, [profileId, reloadTick, router]);

  const handleStatusToggle = async (nextStatus: "active" | "paused", backfill = false) => {
    if (!profile || busy) return;
    setBusy(true);
    try {
      const qs = backfill ? "?backfill=true" : "";
      const res = await fetch(`/api/accounting/recurring/${profile.id}/status${qs}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to update status", variant: "error" });
        return;
      }
      toast.show({
        title: nextStatus === "paused" ? "Profile paused" : "Profile resumed",
        variant: "success",
      });
      setReloadTick((t) => t + 1);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const handleRunNow = async () => {
    if (!profile || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/accounting/recurring/${profile.id}/run-now`, {
        method: "POST",
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Nothing is due yet.", variant: "error" });
      } else {
        toast.show({ title: "Generated scheduled document", variant: "success" });
      }
      setReloadTick((t) => t + 1);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!profile || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/accounting/recurring/${profile.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to delete profile", variant: "error" });
        setBusy(false);
        return;
      }
      toast.show({ title: "Recurring profile deleted", variant: "success" });
      router.push("/accounting/recurring");
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="p-8 text-center text-xs text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[2px] bg-[var(--bg-surface)]">
          Loading recurring profile...
        </div>
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="p-6 text-center text-xs text-rose-600 border border-rose-500/30 rounded-[2px] bg-rose-500/5">
          {error || "Recurring profile not found"}
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Link
            href="/accounting/recurring"
            className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-lg font-semibold text-[var(--text-main)]">
              {profile.name}
            </h1>
            <div className="text-xs text-[var(--text-muted)] capitalize">
              {profile.kind} · {profile.frequency_label} · Status: {profile.status}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canWrite && (
            <Link
              href={`/accounting/recurring/${profile.id}/edit`}
              className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] inline-flex items-center gap-1.5 min-h-[40px]"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit</span>
            </Link>
          )}
          {canWrite && profile.status === "active" && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={handleRunNow}
                className="px-3.5 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Run Now</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleStatusToggle("paused")}
                className="px-3 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </button>
            </>
          )}
          {canWrite && profile.status === "paused" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleStatusToggle("active", false)}
              className="px-3.5 py-2 text-xs font-semibold rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Resume</span>
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setDeleteOpen(true)}
              className="px-3 py-2 text-xs font-medium rounded-[2px] border border-rose-500/30 text-rose-600 hover:bg-rose-500/10 inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          )}
        </div>
      </div>

      {profile.last_error && (
        <div className="p-3 rounded-[2px] border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-400 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Last error ({profile.consecutive_failures} consecutive failure
            {profile.consecutive_failures === 1 ? "" : "s"}): {profile.last_error}
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="text-[11px] text-[var(--text-muted)]">Start Date</div>
          <div className="font-mono font-medium mt-0.5">
            {formatIsoDate(profile.start_date)}
          </div>
        </div>
        <div className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="text-[11px] text-[var(--text-muted)]">Next Run</div>
          <div className="font-mono font-medium mt-0.5">
            {profile.next_run_date ? formatIsoDate(profile.next_run_date) : "—"}
          </div>
        </div>
        <div className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="text-[11px] text-[var(--text-muted)]">Occurrences Created</div>
          <div className="font-mono font-medium mt-0.5">
            {profile.occurrences_created}
            {profile.max_occurrences ? ` / ${profile.max_occurrences}` : ""}
          </div>
        </div>
        <div className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="text-[11px] text-[var(--text-muted)]">Customer / Vendor</div>
          <div className="font-medium mt-0.5">{profile.contact_name || "—"}</div>
        </div>
      </div>

      {/* Run History */}
      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-main)]">
          Run History
        </div>
        {runs.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--text-muted)]">
            No runs recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-elevated)]/60 border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <tr>
                  <th className="text-left px-3 py-2 font-medium">Scheduled Date</th>
                  <th className="text-left px-3 py-2 font-medium">Status</th>
                  <th className="text-left px-3 py-2 font-medium">Document</th>
                  <th className="text-left px-3 py-2 font-medium">Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2 font-mono">{formatIsoDate(r.scheduled_date)}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`px-2 py-0.5 text-[11px] rounded-[2px] border capitalize ${
                          r.status === "success"
                            ? "bg-emerald-500/15 text-emerald-700 border-emerald-500/30"
                            : "bg-rose-500/15 text-rose-700 border-rose-500/30"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {r.document_type === "invoice" && r.document_id ? (
                        <Link
                          href={`/accounting/invoices/${r.document_id}`}
                          className="text-[#6B5B7B] hover:underline inline-flex items-center gap-1"
                        >
                          <span>{r.invoice_number || "View Invoice"}</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      ) : r.document_type === "expense" && r.document_id ? (
                        <Link
                          href="/accounting/expenses"
                          className="text-[#6B5B7B] hover:underline inline-flex items-center gap-1"
                        >
                          <span>View Expense</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-2 text-[var(--text-muted)]">{r.error || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {role === "owner" && (
        <AuditEntityHistory entityType="recurring_profile" entityId={profileId} />
      )}

      <DeleteConfirmModal
        open={deleteOpen}
        title="Delete Recurring Profile"
        description={`Delete "${profile.name}"? Already generated documents will be kept.`}
        deleting={busy}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
      />
    </main>
  );
}
