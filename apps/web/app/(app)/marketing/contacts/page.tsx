"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookUser,
  Check,
  Copy,
  Loader2,
  Mail,
  RefreshCw,
  Search,
} from "lucide-react";
import type { GmailContactRow } from "@/lib/gmail/gmail";
import { stageToMediator } from "@/lib/outbox/client";

export default function MarketingContactsPage() {
  const [accounts, setAccounts] = useState<Array<{ id: string; email: string }>>([]);
  const [contacts, setContacts] = useState<GmailContactRow[]>([]);
  const [selectedGmail, setSelectedGmail] = useState<string>("ALL");
  const [searchQ, setSearchQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const loadContacts = useCallback(async (allowAutoSync = false) => {
    setLoading(true);
    try {
      const res = await fetch("/api/gmail/contacts", { cache: "no-store" });
      if (res.ok) {
        const d = (await res.json()) as {
          accounts?: Array<{ id: string; email: string }>;
          contacts?: GmailContactRow[];
        };
        const accs = d.accounts ?? [];
        const list = d.contacts ?? [];
        setAccounts(accs);
        setContacts(list);

        if (allowAutoSync && accs.length > 0 && list.length === 0) {
          setSyncing(true);
          try {
            const syncRes = await fetch("/api/gmail/contacts", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({}),
            });
            if (syncRes.ok) {
              const refresh = await fetch("/api/gmail/contacts", { cache: "no-store" });
              if (refresh.ok) {
                const rd = (await refresh.json()) as { contacts?: GmailContactRow[] };
                setContacts(rd.contacts ?? []);
              }
            }
          } finally {
            setSyncing(false);
          }
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadContacts(true), 0);
    return () => window.clearTimeout(t);
  }, [loadContacts]);

  const handleSync = async (accountEmail?: string) => {
    setSyncing(true);
    setBanner(null);
    try {
      const res = await fetch("/api/gmail/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountEmail:
            accountEmail && accountEmail !== "ALL" ? accountEmail : undefined,
        }),
      });
      const d = (await res.json()) as {
        success?: boolean;
        results?: Array<{ syncedFrom: string; count: number }>;
        error?: string;
      };
      if (!res.ok || !d.success) {
        setBanner(d.error || "Sync failed");
      } else {
        const summary = (d.results ?? [])
          .map((r) => `${r.syncedFrom}: ${r.count} contacts`)
          .join(" • ");
        setBanner(`Synced successfully (${summary || "up to date"}).`);
        await loadContacts();
      }
    } finally {
      setSyncing(false);
    }
  };

  const filteredContacts = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return contacts.filter((c) => {
      const matchGmail =
        selectedGmail === "ALL" || c.source_gmail === selectedGmail;
      const matchQ =
        !q ||
        c.contact_email.toLowerCase().includes(q) ||
        (c.contact_name || "").toLowerCase().includes(q);
      return matchGmail && matchQ;
    });
  }, [contacts, selectedGmail, searchQ]);

  return (
    <div className="w-full p-6 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center">
            <BookUser className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-main)]">
              Mail Contacts
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Email contacts synced from your connected Gmail accounts
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/marketing/gmail"
            className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Mail className="w-3.5 h-3.5 text-[#6B5B7B]" />
            <span>Open Gmail</span>
          </Link>
          {accounts.length > 0 && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSync(selectedGmail)}
              className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {syncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>{syncing ? "Syncing..." : "Sync Contacts"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Connected Gmail Accounts Strip */}
      <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[var(--text-main)]">
            Connected Gmail Accounts ({accounts.length})
          </span>
          {accounts.length === 0 && (
            <Link
              href="/marketing/gmail"
              className="px-3 py-1 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-semibold"
            >
              Connect Gmail →
            </Link>
          )}
        </div>

        {accounts.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedGmail("ALL")}
              className={`px-3 py-1.5 rounded-[2px] border text-xs font-medium cursor-pointer ${
                selectedGmail === "ALL"
                  ? "border-[#6B5B7B] bg-[#6B5B7B] text-white"
                  : "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[#6B5B7B]"
              }`}
            >
              All Connected ({contacts.length})
            </button>
            {accounts.map((acc) => {
              const active = selectedGmail === acc.email;
              const accCount = contacts.filter(
                (c) => c.source_gmail === acc.email
              ).length;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setSelectedGmail(acc.email)}
                  className={`px-3 py-1.5 rounded-[2px] border text-xs font-medium inline-flex items-center gap-2 cursor-pointer ${
                    active
                      ? "border-[#6B5B7B] bg-[#6B5B7B] text-white"
                      : "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-main)] hover:border-[#6B5B7B]"
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      active ? "bg-[#F2C14E]" : "bg-emerald-500"
                    }`}
                  />
                  <span>
                    {acc.email} ({accCount})
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {banner && (
        <div className="px-3.5 py-2 rounded-[2px] border border-[#F2C14E] bg-[#FEF9EC] dark:bg-[#2C2535] text-xs text-[var(--text-main)]">
          {banner}
        </div>
      )}

      {/* Contacts Search + List */}
      <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] overflow-hidden">
        <div className="p-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-3">
          <div className="flex-1 max-w-md flex items-center gap-2 px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search contacts by name or email..."
              className="w-full bg-transparent text-xs outline-none text-[var(--text-main)]"
            />
          </div>
          <span className="text-xs font-mono text-[var(--text-muted)]">
            {filteredContacts.length} contacts
          </span>
        </div>

        {loading && contacts.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            Loading contacts...
          </div>
        ) : filteredContacts.length === 0 ? (
          <div className="p-10 text-center text-xs text-[var(--text-muted)] space-y-2">
            <p>No mail contacts synced yet.</p>
            {accounts.length > 0 && (
              <p>
                Click <strong>Sync Contacts</strong> above to extract contacts from your connected Gmail Inbox &amp; Sent messages.
              </p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-[var(--border-subtle)] text-[11px] uppercase text-[var(--text-muted)] bg-[var(--bg-page)]/40">
                <tr>
                  <th className="py-2.5 px-4">Name</th>
                  <th className="py-2.5 px-4">Email Address</th>
                  <th className="py-2.5 px-4">Connected Gmail Source</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredContacts.map((c) => (
                  <tr key={c.id} className="hover:bg-[var(--bg-page)]/60">
                    <td className="py-2.5 px-4 font-medium text-[var(--text-main)]">
                      {c.contact_name || "—"}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[var(--text-main)]">
                      {c.contact_email}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B] text-[11px] font-medium">
                        {c.source_gmail}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(c.contact_email);
                          await stageToMediator({
                            source_module: "marketing",
                            title: c.contact_name || c.contact_email,
                            payload_type: "text",
                            message_text: "",
                            recipient_name: c.contact_name,
                            recipient_email: c.contact_email,
                          });
                          setCopiedEmail(c.contact_email);
                          setTimeout(() => setCopiedEmail(null), 1500);
                        }}
                        className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedEmail === c.contact_email ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-500" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-[#6B5B7B]" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
