"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  Inbox,
  Loader2,
  Mail,
  Paperclip,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import type {
  GmailFolder,
  GmailMessageDetail,
  GmailMessageSummary,
} from "@/lib/gmail/gmail";
import { stageToMediator } from "@/lib/outbox/client";

const GMAIL_FOLDERS: Array<{ id: GmailFolder; label: string }> = [
  { id: "INBOX", label: "Inbox" },
  { id: "SENT", label: "Sent" },
  { id: "DRAFT", label: "Drafts" },
  { id: "STARRED", label: "Starred" },
  { id: "IMPORTANT", label: "Important" },
  { id: "TRASH", label: "Trash" },
];

export function GmailWorkspace() {
  const [statusLoading, setStatusLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [accounts, setAccounts] = useState<Array<{ id: string; email: string }>>([]);
  const [connectedEmail, setConnectedEmail] = useState<string | null>(null);
  const connected = accounts.length > 0;

  const [folder, setFolder] = useState<GmailFolder>("INBOX");
  const [folderMenuOpen, setFolderMenuOpen] = useState(false);
  const folderMenuRef = useRef<HTMLDivElement | null>(null);
  const [searchQ, setSearchQ] = useState("");
  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<GmailMessageDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Per-account/folder mail cache (in-memory + localStorage) + opened email cache
  const listCacheRef = useRef<Map<string, GmailMessageSummary[]>>(new Map());
  const detailCacheRef = useRef<Map<string, GmailMessageDetail>>(new Map());

  const getCacheKey = (email: string, f: GmailFolder) =>
    `gluuu_gmail_list:${email}:${f}`;

  const readFolderCache = useCallback(
    (email: string, f: GmailFolder): GmailMessageSummary[] | null => {
      const key = getCacheKey(email, f);
      const mem = listCacheRef.current.get(key);
      if (mem) return mem;
      if (typeof window === "undefined") return null;
      try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as GmailMessageSummary[];
        if (Array.isArray(parsed)) {
          listCacheRef.current.set(key, parsed);
          return parsed;
        }
      } catch {}
      return null;
    },
    []
  );

  const writeFolderCache = useCallback(
    (email: string, f: GmailFolder, list: GmailMessageSummary[]) => {
      const key = getCacheKey(email, f);
      listCacheRef.current.set(key, list);
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(key, JSON.stringify(list));
        } catch {}
      }
    },
    []
  );

  // Reply box on left half
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  // Compose inline Gmail box
  const [composeOpen, setComposeOpen] = useState(false);
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [ccEmail, setCcEmail] = useState("");
  const [bccEmail, setBccEmail] = useState("");
  const [toEmail, setToEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [attachUrl, setAttachUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [sendingCompose, setSendingCompose] = useState(false);

  const [banner, setBanner] = useState<string | null>(null);

  const loadMessages = useCallback(
    async (
      targetFolder = folder,
      q = searchQ,
      targetEmail = connectedEmail,
      opts?: { forceRefresh?: boolean }
    ) => {
      const forceRefresh = opts?.forceRefresh ?? false;
      const cleanQ = q.trim();

      if (!cleanQ && targetEmail && !forceRefresh) {
        const cached = readFolderCache(targetEmail, targetFolder);
        if (cached) {
          setMessages(cached);
          return;
        }
      }

      setLoadingList(true);
      try {
        const params = new URLSearchParams({ folder: targetFolder });
        if (cleanQ) params.set("q", cleanQ);
        if (targetEmail) params.set("accountEmail", targetEmail);
        const res = await fetch(`/api/gmail/messages?${params.toString()}`, {
          cache: "no-store",
        });
        const d = (await res.json()) as {
          success?: boolean;
          messages?: GmailMessageSummary[];
          error?: string;
        };
        if (res.ok && d.success) {
          const fresh = d.messages ?? [];
          if (!cleanQ && targetEmail) {
            // Merge new mails at the top while keeping existing cached entries if refreshing
            const existing = forceRefresh ? readFolderCache(targetEmail, targetFolder) : null;
            if (existing && existing.length > 0 && fresh.length > 0) {
              const freshIds = new Set(fresh.map((m) => m.id));
              const merged = [...fresh, ...existing.filter((m) => !freshIds.has(m.id))].slice(0, 50);
              setMessages(merged);
              writeFolderCache(targetEmail, targetFolder, merged);
            } else {
              setMessages(fresh);
              writeFolderCache(targetEmail, targetFolder, fresh);
            }
          } else {
            setMessages(fresh);
          }
        } else if (d.error) {
          setBanner(d.error);
        }
      } finally {
        setLoadingList(false);
      }
    },
    [folder, searchQ, connectedEmail, readFolderCache, writeFolderCache]
  );

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await fetch("/api/gmail/status", { cache: "no-store" });
      const d = (await res.json()) as {
        configured?: boolean;
        connected?: boolean;
        email?: string | null;
        accounts?: Array<{ id: string; email: string }>;
      };
      setConfigured(Boolean(d.configured));
      const list = d.accounts ?? (d.email ? [{ id: "default", email: d.email }] : []);
      setAccounts(list);
      const firstEmail = list[0]?.email ?? null;
      setConnectedEmail(firstEmail);
      if (firstEmail) {
        const cached = readFolderCache(firstEmail, "INBOX");
        if (cached) {
          setMessages(cached);
        }
        setLoadingList(true);
        try {
          const mRes = await fetch(
            `/api/gmail/messages?folder=INBOX&accountEmail=${encodeURIComponent(firstEmail)}`,
            { cache: "no-store" }
          );
          const mData = (await mRes.json()) as {
            success?: boolean;
            messages?: GmailMessageSummary[];
          };
          if (mRes.ok && mData.success) {
            const fresh = mData.messages ?? [];
            const freshIds = new Set(fresh.map((m) => m.id));
            const merged = cached
              ? [...fresh, ...cached.filter((m) => !freshIds.has(m.id))].slice(0, 50)
              : fresh;
            setMessages(merged);
            writeFolderCache(firstEmail, "INBOX", merged);
          }
        } finally {
          setLoadingList(false);
        }
      }
    } finally {
      setStatusLoading(false);
    }
  }, [readFolderCache, writeFolderCache]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        if (params.get("connected") === "1") {
          setBanner("Gmail connected successfully!");
          window.history.replaceState({}, "", "/marketing/gmail");
        } else if (params.get("error")) {
          setBanner(`Gmail connection error: ${params.get("error")}`);
          window.history.replaceState({}, "", "/marketing/gmail");
        }
      }
      void loadStatus();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadStatus]);

  useEffect(() => {
    if (!folderMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (folderMenuRef.current && !folderMenuRef.current.contains(e.target as Node)) {
        setFolderMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onOutside);
    return () => window.removeEventListener("mousedown", onOutside);
  }, [folderMenuOpen]);

  const handleSelectMessage = async (msg: GmailMessageSummary) => {
    setComposeOpen(false);
    setSelectedId(msg.id);
    setReplyText("");

    const cachedDetail = detailCacheRef.current.get(msg.id);
    if (cachedDetail) {
      setDetail(cachedDetail);
      return;
    }

    setLoadingDetail(true);
    try {
      const params = new URLSearchParams({ id: msg.id });
      if (connectedEmail) params.set("accountEmail", connectedEmail);
      const res = await fetch(`/api/gmail/messages?${params.toString()}`, {
        cache: "no-store",
      });
      const d = (await res.json()) as {
        success?: boolean;
        message?: GmailMessageDetail;
      };
      if (res.ok && d.success && d.message) {
        detailCacheRef.current.set(msg.id, d.message);
        setDetail(d.message);
      }
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !replyText.trim() || sendingReply) return;
    setSendingReply(true);
    setBanner(null);
    try {
      const replyTo = folder === "SENT" ? detail.to : detail.from;
      const replySubj = detail.subject.startsWith("Re:")
        ? detail.subject
        : `Re: ${detail.subject}`;
      const res = await fetch("/api/gmail/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: replyTo,
          subject: replySubj,
          body: replyText.trim(),
          threadId: detail.threadId,
          accountEmail: connectedEmail,
        }),
      });
      const d = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !d.success) {
        setBanner(d.error || "Failed to send reply");
      } else {
        setReplyText("");
        setBanner("Reply sent via Gmail!");
        void loadMessages(folder, searchQ, connectedEmail, { forceRefresh: true });
      }
    } finally {
      setSendingReply(false);
    }
  };

  const handleAttachUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/store/upload", { method: "POST", body: fd });
      const d = (await res.json()) as { url?: string };
      if (d.url) setAttachUrl(d.url);
    } finally {
      setUploading(false);
    }
  };

  const handleSendCompose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!toEmail.trim() || !subject.trim() || !body.trim() || sendingCompose) return;
    setSendingCompose(true);
    setBanner(null);
    try {
      const res = await fetch("/api/gmail/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: toEmail.trim(),
          cc: ccEmail.trim() || undefined,
          bcc: bccEmail.trim() || undefined,
          subject: subject.trim(),
          body: body.trim(),
          accountEmail: connectedEmail,
          fileUrl: attachUrl.trim() || null,
        }),
      });
      const d = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !d.success) {
        setBanner(d.error || "Could not send email");
      } else {
        setToEmail("");
        setCcEmail("");
        setBccEmail("");
        setShowCcBcc(false);
        setSubject("");
        setBody("");
        setAttachUrl("");
        setComposeOpen(false);
        setBanner("Email sent via Gmail!");
        void loadMessages(folder, searchQ, connectedEmail, { forceRefresh: true });
      }
    } finally {
      setSendingCompose(false);
    }
  };

  const handleSwitchAccount = (email: string) => {
    if (email === connectedEmail) return;
    setConnectedEmail(email);
    setSelectedId(null);
    setDetail(null);
    void loadMessages(folder, searchQ, email);
  };

  const handleDisconnect = async () => {
    const qs = connectedEmail ? `?email=${encodeURIComponent(connectedEmail)}` : "";
    await fetch(`/api/gmail/status${qs}`, { method: "DELETE" });
    const remaining = accounts.filter((a) => a.email !== connectedEmail);
    setAccounts(remaining);
    const nextEmail = remaining[0]?.email ?? null;
    setConnectedEmail(nextEmail);
    setMessages([]);
    setDetail(null);
    setSelectedId(null);
    setBanner(connectedEmail ? `Disconnected ${connectedEmail}.` : "Gmail disconnected.");
    if (nextEmail) {
      void loadMessages(folder, searchQ, nextEmail);
    }
  };

  return (
    <div className="w-full p-4 sm:p-5 max-w-7xl mx-auto space-y-4">
      {/* Page Title — shown only when no Gmail is connected yet */}
      {!connected && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-[var(--text-main)]">Gmail</h1>
              <p className="text-xs text-[var(--text-muted)]">
                Read incoming mail, reply directly, or compose &amp; send emails from Gluuu
              </p>
            </div>
          </div>
          <Link
            href="/marketing/outbox"
            className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium"
          >
            Mediator Outbox
          </Link>
        </div>
      )}

      {/* Horizontal Gmail Account Toggle Bar */}
      {configured && (
        <div className="flex flex-wrap items-center gap-2 pb-1">
          {accounts.map((acc) => {
            const active = acc.email === connectedEmail;
            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => handleSwitchAccount(acc.email)}
                className={`px-3 py-1.5 rounded-[2px] border text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  active
                    ? "border-[#6B5B7B] bg-[#6B5B7B] text-white"
                    : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-main)] hover:border-[#6B5B7B]"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    active ? "bg-[#F2C14E]" : "bg-emerald-500"
                  }`}
                />
                <span>{acc.email}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              window.location.href = "/api/gmail/oauth/start";
            }}
            className="px-3 py-1.5 rounded-[2px] border border-dashed border-[var(--border-subtle)] hover:border-[#6B5B7B] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#6B5B7B]" />
            <span>{connected ? "Add Another Gmail" : "Connect Gmail"}</span>
          </button>
        </div>
      )}

      {banner && (
        <div className="px-3.5 py-2 rounded-[2px] border border-[#F2C14E] bg-[#FEF9EC] dark:bg-[#2C2535] text-xs text-[var(--text-main)] flex items-center justify-between gap-2">
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Split Layout: Left = Controls + Reader/Reply, Right = Mail List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT HALF: Workspace, Actions, Reader & Reply */}
        <div className="lg:col-span-6 space-y-4">
          {/* Connection Details Card */}
          <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 text-xs">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    connected ? "bg-emerald-500" : "bg-[#DFAC37]"
                  }`}
                />
                {statusLoading ? (
                  <span className="text-[var(--text-muted)]">Checking Gmail...</span>
                ) : connected ? (
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text-main)] truncate">
                      {connectedEmail}
                    </div>
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                      Connected for reading &amp; direct sending
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="font-semibold text-[var(--text-main)]">
                      Gmail Not Connected
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {configured
                        ? "Connect your Google account to read & send mail here"
                        : "Add GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in .env"}
                    </div>
                  </div>
                )}
              </div>

              {connected ? (
                <button
                  type="button"
                  onClick={() => void handleDisconnect()}
                  title={`Disconnect ${connectedEmail || "Gmail"}`}
                  aria-label="Disconnect Gmail"
                  className="p-2 rounded-[2px] border border-[var(--border-subtle)] hover:border-rose-500 text-[var(--text-muted)] hover:text-rose-500 cursor-pointer shrink-0 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              ) : configured ? (
                <button
                  type="button"
                  onClick={() => {
                    window.location.href = "/api/gmail/oauth/start";
                  }}
                  className="px-3.5 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Connect Gmail</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Separate Big Compose Button */}
          {connected && (
            <button
              type="button"
              onClick={() => setComposeOpen((v) => !v)}
              className="w-full py-3 px-4 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-xs active:scale-[0.99] transition-all cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{composeOpen ? "Back to Mail Reader" : "Compose Mail"}</span>
            </button>
          )}

          {/* Active Box: Gmail Inline Compose OR Email Reader & Reply */}
          {connected && composeOpen ? (
            <form
              onSubmit={handleSendCompose}
              className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] overflow-hidden flex flex-col min-h-[460px] shadow-sm"
            >
              {/* Gmail Compose Top Bar */}
              <div className="px-4 py-2.5 bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-main)]">
                  New Message
                </span>
                <button
                  type="button"
                  onClick={() => setComposeOpen(false)}
                  className="text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                  title="Close compose"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* From / To / Cc / Bcc / Subject Rows */}
              <div className="divide-y divide-[var(--border-subtle)] text-xs">
                <div className="px-4 py-2 flex items-center gap-2 text-[var(--text-muted)]">
                  <span className="w-14 shrink-0">From</span>
                  <span className="text-[var(--text-main)] font-medium truncate">
                    {connectedEmail}
                  </span>
                </div>
                <div className="px-4 py-2 flex items-center gap-2">
                  <span className="w-14 shrink-0 text-[var(--text-muted)]">To</span>
                  <input
                    type="email"
                    required
                    value={toEmail}
                    onChange={(e) => setToEmail(e.target.value)}
                    placeholder="Recipient email"
                    className="flex-1 bg-transparent text-[var(--text-main)] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCcBcc((v) => !v)}
                    className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                  >
                    {showCcBcc ? "Hide Cc/Bcc" : "Cc / Bcc"}
                  </button>
                </div>
                {showCcBcc && (
                  <>
                    <div className="px-4 py-2 flex items-center gap-2">
                      <span className="w-14 shrink-0 text-[var(--text-muted)]">Cc</span>
                      <input
                        type="email"
                        value={ccEmail}
                        onChange={(e) => setCcEmail(e.target.value)}
                        placeholder="Cc"
                        className="flex-1 bg-transparent text-[var(--text-main)] outline-none"
                      />
                    </div>
                    <div className="px-4 py-2 flex items-center gap-2">
                      <span className="w-14 shrink-0 text-[var(--text-muted)]">Bcc</span>
                      <input
                        type="email"
                        value={bccEmail}
                        onChange={(e) => setBccEmail(e.target.value)}
                        placeholder="Bcc"
                        className="flex-1 bg-transparent text-[var(--text-main)] outline-none"
                      />
                    </div>
                  </>
                )}
                <div className="px-4 py-2 flex items-center gap-2">
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Subject"
                    className="w-full bg-transparent text-[var(--text-main)] font-medium outline-none"
                  />
                </div>
              </div>

              {/* Spacious Body */}
              <div className="flex-1 p-4 flex flex-col">
                <textarea
                  required
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Write your message..."
                  className="w-full flex-1 min-h-[220px] bg-transparent text-xs text-[var(--text-main)] leading-relaxed outline-none resize-none"
                />
                {attachUrl && (
                  <div className="mt-2 px-2.5 py-1 rounded-[2px] border border-[#6B5B7B]/40 bg-[#F4F0F7] dark:bg-[#2C2535] text-[11px] inline-flex items-center justify-between gap-2 w-fit">
                    <span className="truncate max-w-[220px]">Attachment ready ✓</span>
                    <button
                      type="button"
                      onClick={() => setAttachUrl("")}
                      className="text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              {/* Gmail Compose Bottom Action Toolbar */}
              <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={sendingCompose}
                    className="px-5 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {sendingCompose ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>Send</span>
                  </button>

                  <label
                    className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer inline-flex items-center gap-1"
                    title="Attach photo"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    {uploading && <span className="text-[10px]">...</span>}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={handleAttachUpload}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={async () => {
                      const res = await stageToMediator({
                        source_module: "marketing",
                        title: subject.trim() || "Email Draft",
                        payload_type: attachUrl ? "image" : "text",
                        message_text: body.trim(),
                        file_url: attachUrl || null,
                        recipient_email: toEmail.trim() || null,
                      });
                      if (res.success) {
                        setComposeOpen(false);
                        setBanner("Saved draft to Mediator queue!");
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[11px] font-medium cursor-pointer"
                  >
                    Stage to Mediator
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setToEmail("");
                    setCcEmail("");
                    setBccEmail("");
                    setSubject("");
                    setBody("");
                    setAttachUrl("");
                    setComposeOpen(false);
                  }}
                  title="Discard draft"
                  aria-label="Discard draft"
                  className="p-1.5 rounded-[2px] text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </form>
          ) : (
          <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 min-h-[460px] flex flex-col justify-between gap-4">
            {!connected ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-2">
                <Mail className="w-8 h-8 text-[#6B5B7B]/60" />
                <p className="text-sm font-medium text-[var(--text-main)]">
                  Connect Gmail to get started
                </p>
                <p className="text-xs text-[var(--text-muted)] max-w-sm">
                  Once connected, you&apos;ll see your emails on the right half and can read, reply, compose, or dispatch Mediator PDFs directly from here.
                </p>
              </div>
            ) : loadingDetail ? (
              <div className="flex-1 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading email...</span>
              </div>
            ) : !detail ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-2">
                <Inbox className="w-8 h-8 text-[#6B5B7B]/60" />
                <p className="text-sm font-medium text-[var(--text-main)]">
                  Select an email from the list on the right
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Or click <strong>Send / Compose Mail</strong> above to write a new message.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
                    <div className="space-y-1 min-w-0">
                      <h2 className="text-base font-semibold text-[var(--text-main)]">
                        {detail.subject}
                      </h2>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        <strong>From:</strong> {detail.from}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        <strong>To:</strong> {detail.to} • {detail.date}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await stageToMediator({
                          source_module: "marketing",
                          title: `Email: ${detail.subject}`,
                          payload_type: "text",
                          message_text: detail.bodyText.slice(0, 1500),
                          recipient_email: detail.from,
                        });
                        if (res.success) setBanner("Staged email content to Mediator!");
                      }}
                      className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[11px] font-medium shrink-0 cursor-pointer"
                    >
                      Stage to Mediator
                    </button>
                  </div>

                  <div className="text-xs text-[var(--text-main)] whitespace-pre-wrap leading-relaxed max-h-[260px] overflow-y-auto pr-1">
                    {detail.bodyText}
                  </div>
                </div>

                {/* Inline Reply Box */}
                <form
                  onSubmit={handleSendReply}
                  className="pt-3 border-t border-[var(--border-subtle)] space-y-2"
                >
                  <textarea
                    rows={3}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a quick reply..."
                    className="w-full px-3 py-2 text-xs border border-[var(--border-subtle)] bg-[var(--bg-page)] rounded-[2px] outline-none focus:border-[#6B5B7B]"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={sendingReply || !replyText.trim()}
                      className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {sendingReply ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Reply className="w-3.5 h-3.5" />
                      )}
                      <span>Send Reply</span>
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
          )}
        </div>

        {/* RIGHT HALF: Mail List */}
        <div className="lg:col-span-6 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] overflow-hidden flex flex-col h-[600px]">
          <div className="p-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && connected) void loadMessages(folder, searchQ);
                }}
                placeholder={`Search ${folder.toLowerCase()}...`}
                className="w-full bg-transparent text-xs outline-none text-[var(--text-main)]"
              />
            </div>
            <button
              type="button"
              disabled={!connected || loadingList}
              onClick={() =>
                void loadMessages(folder, searchQ, connectedEmail, {
                  forceRefresh: true,
                })
              }
              className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] cursor-pointer disabled:opacity-50"
              title="Refresh mail"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? "animate-spin" : ""}`} />
            </button>

            {/* Folder / Mail Type Dropdown */}
            <div className="relative" ref={folderMenuRef}>
              <button
                type="button"
                disabled={!connected}
                onClick={() => setFolderMenuOpen((v) => !v)}
                className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-xs font-medium text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <span>{GMAIL_FOLDERS.find((f) => f.id === folder)?.label || "Inbox"}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              </button>
              {folderMenuOpen && (
                <div className="absolute right-0 mt-1 w-36 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 shadow-lg z-30">
                  {GMAIL_FOLDERS.map((f) => {
                    const active = folder === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setFolder(f.id);
                          setFolderMenuOpen(false);
                          void loadMessages(f.id, searchQ);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-[2px] text-left text-xs flex items-center justify-between cursor-pointer ${
                          active
                            ? "bg-[#6B5B7B]/15 text-[#6B5B7B] font-semibold"
                            : "text-[var(--text-main)] hover:bg-[#6B5B7B]/10"
                        }`}
                      >
                        <span>{f.label}</span>
                        {active && <Check className="w-3 h-3 text-[#6B5B7B]" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]">
            {!connected ? (
              <div className="h-full flex items-center justify-center p-6 text-xs text-[var(--text-muted)] text-center">
                Your {folder.toLowerCase()} emails will appear here once Gmail is connected.
              </div>
            ) : loadingList && messages.length === 0 ? (
              <div className="h-full flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading mail...</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex items-center justify-center p-6 text-xs text-[var(--text-muted)]">
                No emails found in {folder}.
              </div>
            ) : (
              messages.map((m) => {
                const active = selectedId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => void handleSelectMessage(m)}
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer space-y-1 ${
                      active
                        ? "bg-[#F4F0F7] dark:bg-[#2C2535] border-l-2 border-l-[#6B5B7B]"
                        : "hover:bg-[var(--bg-page)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs truncate ${
                          m.unread
                            ? "font-bold text-[var(--text-main)]"
                            : "font-medium text-[var(--text-main)]"
                        }`}
                      >
                        {folder === "SENT" ? `To: ${m.to}` : m.from}
                      </span>
                      <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">
                        {m.date ? m.date.slice(0, 16) : ""}
                      </span>
                    </div>
                    <div
                      className={`text-xs truncate ${
                        m.unread
                          ? "font-semibold text-[#6B5B7B] dark:text-[#F2C14E]"
                          : "text-[var(--text-main)]"
                      }`}
                    >
                      {m.subject}
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] line-clamp-1">
                      {m.snippet}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
