"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ClipboardPaste,
  Copy,
  FileText,
  History,
  Image as ImageIcon,
  Link2,
  Loader2,
  Mail,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import type {
  OutboxChannel,
  ShareOutboxItem,
  ShareOutboxLog,
} from "@/lib/outbox/outbox";
import { notifyOutboxUpdated, stageToMediator } from "@/lib/outbox/client";

interface WhatsAppInstanceLite {
  id: string;
  name?: string;
  phone?: string | null;
  uiStatus?: string;
}

const SOURCE_BADGE: Record<string, string> = {
  accounting: "bg-[#6B5B7B]/15 text-[#6B5B7B]",
  store: "bg-[#F2C14E]/25 text-[#28282E] dark:text-[#F2C14E]",
  marketing: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  hr: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  custom: "bg-[var(--bg-elevated)] text-[var(--text-muted)]",
};

export function MediatorHeaderDropdown({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"queue" | "logs">("queue");
  const [items, setItems] = useState<ShareOutboxItem[]>([]);
  const [logs, setLogs] = useState<ShareOutboxLog[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [waInstances, setWaInstances] = useState<WhatsAppInstanceLite[]>([]);
  const [gmailAccounts, setGmailAccounts] = useState<Array<{ id: string; email: string }>>([]);
  const [gmailEmail, setGmailEmail] = useState<string>("");
  const [loading, setLoading] = useState(false);

  // Active item send drawer state
  const [activeId, setActiveId] = useState<string | null>(null);
  const [channel, setChannel] = useState<OutboxChannel>("whatsapp");
  const [instanceId, setInstanceId] = useState<string>("");
  const [phoneInput, setPhoneInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [msgInput, setMsgInput] = useState("");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Quick stage form
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newMessage, setNewMessage] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newFileUrl, setNewFileUrl] = useState("");
  const [newType, setNewType] = useState<"text" | "pdf" | "image">("text");
  const [uploadingFile, setUploadingFile] = useState(false);

  const ref = useRef<HTMLDivElement | null>(null);
  const lastCapturedRef = useRef<string>("");

  const captureClipboardText = useCallback(
    async (raw: string, source: "marketing" | "custom" = "custom") => {
      const text = raw.trim();
      if (text.length < 2 || text === lastCapturedRef.current) return;
      lastCapturedRef.current = text;
      const isUrl = /^https?:\/\/\S+$/i.test(text);
      await stageToMediator({
        source_module: source,
        title: isUrl ? "Copied Link" : text.slice(0, 60) + (text.length > 60 ? "…" : ""),
        payload_type: isUrl ? "link" : "text",
        message_text: isUrl ? "" : text,
        link_url: isUrl ? text : null,
      });
    },
    []
  );

  const loadOutbox = useCallback(async () => {
    if (!signedIn) {
      setItems([]);
      setLogs([]);
      setPendingCount(0);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/outbox", { cache: "no-store" });
      if (res.ok) {
        const d = (await res.json()) as {
          items?: ShareOutboxItem[];
          logs?: ShareOutboxLog[];
          pendingCount?: number;
        };
        setItems(d.items ?? []);
        setLogs(d.logs ?? []);
        setPendingCount(d.pendingCount ?? 0);
      }
    } catch {} finally {
      setLoading(false);
    }
  }, [signedIn]);

  const loadWaInstances = useCallback(async () => {
    if (!signedIn) return;
    try {
      const [waRes, gmRes] = await Promise.all([
        fetch("/api/whatsapp/instances", { cache: "no-store" }),
        fetch("/api/gmail/status", { cache: "no-store" }),
      ]);
      if (waRes.ok) {
        const d = (await waRes.json()) as { instances?: WhatsAppInstanceLite[] };
        const list = (d.instances ?? []).filter((i) => i.uiStatus === "connected");
        setWaInstances(list);
        if (list[0] && !instanceId) {
          setInstanceId(list[0].id);
        }
      }
      if (gmRes.ok) {
        const g = (await gmRes.json()) as {
          connected?: boolean;
          email?: string | null;
          accounts?: Array<{ id: string; email: string }>;
        };
        const accs = g.accounts ?? (g.email ? [{ id: "default", email: g.email }] : []);
        setGmailAccounts(accs);
        if (accs[0] && !gmailEmail) {
          setGmailEmail(accs[0].email);
        }
      }
    } catch {}
  }, [signedIn, instanceId, gmailEmail]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadOutbox(), 0);
    const onUpdated = () => void loadOutbox();
    window.addEventListener("gluuu:outbox-updated", onUpdated);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("gluuu:outbox-updated", onUpdated);
    };
  }, [loadOutbox]);

  // Auto-capture system Copy / Cut inside Gluuu into the Mediator queue
  useEffect(() => {
    if (!signedIn) return;
    const handleCopyOrCut = () => {
      let selected = "";
      const activeEl = document.activeElement;
      if (
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement
      ) {
        if (activeEl.type === "password") return;
        const start = activeEl.selectionStart ?? 0;
        const end = activeEl.selectionEnd ?? 0;
        if (end > start) {
          selected = activeEl.value.slice(start, end);
        }
      } else {
        selected = window.getSelection()?.toString() || "";
      }
      if (selected.trim().length >= 2) {
        void captureClipboardText(selected);
      }
    };
    document.addEventListener("copy", handleCopyOrCut);
    document.addEventListener("cut", handleCopyOrCut);
    return () => {
      document.removeEventListener("copy", handleCopyOrCut);
      document.removeEventListener("cut", handleCopyOrCut);
    };
  }, [signedIn, captureClipboardText]);

  useEffect(() => {
    if (!open) return;
    const onClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onClickOutside);
    return () => window.removeEventListener("mousedown", onClickOutside);
  }, [open]);

  if (!signedIn) return null;

  const openItemForSend = (item: ShareOutboxItem) => {
    if (activeId === item.id) {
      setActiveId(null);
      return;
    }
    setActiveId(item.id);
    setPhoneInput(item.recipient_phone || "");
    setEmailInput(item.recipient_email || "");
    setMsgInput(
      item.message_text || [item.title, item.link_url].filter(Boolean).join("\n")
    );
    setFeedback(null);
    void loadWaInstances();
  };

  const handleDispatch = async (item: ShareOutboxItem) => {
    setSending(true);
    setFeedback(null);
    try {
      if (channel === "copy_link") {
        const text = [msgInput, item.link_url, item.file_url]
          .filter(Boolean)
          .join("\n");
        await navigator.clipboard.writeText(text);
      }

      const inst = waInstances.find((w) => w.id === instanceId);
      const res = await fetch(`/api/outbox/${item.id}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          instanceId: channel === "whatsapp" ? instanceId : undefined,
          instanceName: inst?.name || inst?.phone || undefined,
          gmailAccount: channel === "gmail" ? gmailEmail || undefined : undefined,
          recipientPhone: phoneInput.trim() || undefined,
          recipientEmail: emailInput.trim() || undefined,
          messageText: msgInput,
        }),
      });
      const d = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !d.success) {
        setFeedback(d.error || "Send failed");
      } else {
        setFeedback(
          channel === "whatsapp"
            ? "Sent via WhatsApp & logged!"
            : channel === "gmail"
              ? "Sent via Gmail & logged!"
              : "Copied & logged!"
        );
        setActiveId(null);
      }
      await loadOutbox();
    } finally {
      setSending(false);
    }
  };

  const handleDeleteItem = async (id: string) => {
    await fetch(`/api/outbox/${id}`, { method: "DELETE" });
    if (activeId === id) setActiveId(null);
    notifyOutboxUpdated();
  };

  const handleQuickFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingFile(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/store/upload", { method: "POST", body: fd });
      const d = (await res.json()) as { url?: string };
      if (d.url) {
        setNewFileUrl(d.url);
        setNewType(file.type.includes("pdf") ? "pdf" : "image");
        if (!newTitle.trim()) setNewTitle(file.name);
      }
    } finally {
      setUploadingFile(false);
    }
  };

  const handleQuickStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const res = await stageToMediator({
      source_module: "custom",
      title: newTitle.trim(),
      payload_type: newType,
      message_text: newMessage.trim(),
      file_url: newFileUrl || null,
      recipient_phone: newPhone.trim() || null,
    });
    if (res.success) {
      setNewTitle("");
      setNewMessage("");
      setNewPhone("");
      setNewFileUrl("");
      setNewType("text");
      setShowAdd(false);
    }
  };

  const renderTypeIcon = (t: string) => {
    if (t === "pdf") return <FileText className="w-3.5 h-3.5 text-[#6B5B7B]" />;
    if (t === "image") return <ImageIcon className="w-3.5 h-3.5 text-[#6B5B7B]" />;
    if (t === "link") return <Link2 className="w-3.5 h-3.5 text-[#6B5B7B]" />;
    return <MessageSquare className="w-3.5 h-3.5 text-[#6B5B7B]" />;
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) {
            void loadOutbox();
            void loadWaInstances();
          }
        }}
        className="relative p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
        title="Send Mediator & Dispatch Log"
        aria-expanded={open}
      >
        <Send className="w-4 h-4" />
        {pendingCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-[10px] font-bold flex items-center justify-center">
            {pendingCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[370px] sm:w-[420px] rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl z-50 overflow-hidden">
          {/* Header + Tabs */}
          <div className="px-3 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setTab("queue")}
                className={`px-2.5 py-1 rounded-[2px] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  tab === "queue"
                    ? "bg-[#6B5B7B] text-white"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                }`}
              >
                <Send className="w-3 h-3" />
                <span>Queue ({items.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setTab("logs")}
                className={`px-2.5 py-1 rounded-[2px] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  tab === "logs"
                    ? "bg-[#6B5B7B] text-white"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                }`}
              >
                <History className="w-3 h-3" />
                <span>Send Log ({logs.length})</span>
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const clip = await navigator.clipboard.readText();
                    if (clip.trim()) {
                      lastCapturedRef.current = "";
                      await captureClipboardText(clip);
                      setFeedback("Pasted from clipboard into Queue!");
                    } else {
                      setFeedback("Clipboard is empty.");
                    }
                  } catch {
                    setFeedback("Allow clipboard permission or use Stage.");
                  }
                }}
                className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                title="Paste from OS clipboard into Mediator"
              >
                <ClipboardPaste className="w-3 h-3" />
                <span>Paste</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("queue");
                  setShowAdd((v) => !v);
                }}
                className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Stage</span>
              </button>
            </div>
          </div>

          {/* Connected Channels Status Strip */}
          <div className="px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-page)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    waInstances.length > 0 ? "bg-emerald-500" : "bg-[#DFAC37]"
                  }`}
                />
                <span className="font-medium text-[var(--text-main)]">WhatsApp:</span>
                {waInstances.length > 0 ? (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {waInstances[0]?.name || waInstances[0]?.phone || "Connected"}
                    {waInstances.length > 1 ? ` +${waInstances.length - 1}` : ""}
                  </span>
                ) : (
                  <Link
                    href="/whatsapp"
                    onClick={() => setOpen(false)}
                    className="text-[#6B5B7B] underline font-medium"
                  >
                    Not connected (Connect)
                  </Link>
                )}
              </span>

              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    gmailAccounts.length > 0 ? "bg-emerald-500" : "bg-[#DFAC37]"
                  }`}
                />
                <span className="font-medium text-[var(--text-main)]">Gmail:</span>
                {gmailAccounts.length > 0 ? (
                  <span className="text-emerald-600 dark:text-emerald-400 truncate max-w-[140px]">
                    {gmailAccounts[0]?.email}
                    {gmailAccounts.length > 1 ? ` +${gmailAccounts.length - 1}` : ""}
                  </span>
                ) : (
                  <Link
                    href="/marketing/gmail"
                    onClick={() => setOpen(false)}
                    className="text-[#6B5B7B] underline font-medium"
                  >
                    Not connected
                  </Link>
                )}
              </span>
            </div>
          </div>

          {feedback && (
            <div className="px-3 py-1.5 text-[11px] bg-[#FEF9EC] dark:bg-[#2C2535] border-b border-[#F2C14E]/50 text-[var(--text-main)]">
              {feedback}
            </div>
          )}

          {/* Quick Stage Form */}
          {showAdd && tab === "queue" && (
            <form
              onSubmit={handleQuickStage}
              className="p-3 border-b border-[var(--border-subtle)] bg-[var(--bg-page)] space-y-2 text-xs"
            >
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Title (e.g. Festive Offer, Invoice #42)"
                className="w-full px-2.5 py-1.5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] outline-none focus:border-[#6B5B7B]"
              />
              <textarea
                rows={2}
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Message text..."
                className="w-full px-2.5 py-1.5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] outline-none focus:border-[#6B5B7B]"
              />
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="Phone (optional)"
                  className="flex-1 px-2.5 py-1.5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] outline-none focus:border-[#6B5B7B]"
                />
                <label className="px-2.5 py-1.5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] rounded-[2px] cursor-pointer inline-flex items-center gap-1 text-[11px]">
                  <Upload className="w-3 h-3" />
                  <span>{uploadingFile ? "..." : newFileUrl ? "Attached" : "Photo"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handleQuickFileUpload}
                  />
                </label>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-semibold cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          {/* Body */}
          <div className="max-h-96 overflow-y-auto divide-y divide-[var(--border-subtle)]">
            {loading && items.length === 0 && logs.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                Loading mediator...
              </div>
            ) : tab === "queue" ? (
              items.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--text-muted)] space-y-1">
                  <p>Nothing staged yet.</p>
                  <p className="text-[11px]">
                    Click <strong>Stage</strong> above or send PDFs/links from any section.
                  </p>
                </div>
              ) : (
                items.map((item) => {
                  const isExpanded = activeId === item.id;
                  return (
                    <div key={item.id} className="p-3 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {renderTypeIcon(item.payload_type)}
                            <span className="text-xs font-semibold text-[var(--text-main)] truncate">
                              {item.title}
                            </span>
                            <span
                              className={`text-[10px] uppercase px-1.5 py-0.5 rounded-[2px] font-medium ${
                                SOURCE_BADGE[item.source_module] || SOURCE_BADGE.custom
                              }`}
                            >
                              {item.source_module}
                            </span>
                            {item.status === "sent" && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-[2px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-medium">
                                Sent
                              </span>
                            )}
                          </div>
                          {item.message_text && (
                            <p className="text-[11px] text-[var(--text-muted)] line-clamp-1">
                              {item.message_text}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openItemForSend(item)}
                            className="px-2.5 py-1 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-[11px] font-semibold cursor-pointer"
                          >
                            {isExpanded ? "Close" : "Send"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteItem(item.id)}
                            className="p-1 rounded-[2px] text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/40 bg-[var(--bg-page)] space-y-2 text-xs">
                          <div className="flex items-center gap-1">
                            {(
                              [
                                { id: "whatsapp", label: "WhatsApp", icon: MessageSquare },
                                { id: "gmail", label: "Gmail", icon: Mail },
                                { id: "copy_link", label: "Copy", icon: Copy },
                              ] as const
                            ).map((ch) => {
                              const Icon = ch.icon;
                              return (
                                <button
                                  key={ch.id}
                                  type="button"
                                  onClick={() => setChannel(ch.id)}
                                  className={`flex-1 py-1 px-2 rounded-[2px] border text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer ${
                                    channel === ch.id
                                      ? "border-[#6B5B7B] bg-[#6B5B7B] text-white"
                                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]"
                                  }`}
                                >
                                  <Icon className="w-3 h-3" />
                                  <span>{ch.label}</span>
                                </button>
                              );
                            })}
                          </div>

                          {channel === "whatsapp" && (
                            <div className="space-y-1.5">
                              {waInstances.length === 0 ? (
                                <div className="text-[11px] text-[#DFAC37] flex items-center justify-between">
                                  <span>No connected WhatsApp account.</span>
                                  <Link
                                    href="/whatsapp"
                                    onClick={() => setOpen(false)}
                                    className="underline font-medium text-[#6B5B7B]"
                                  >
                                    Connect QR →
                                  </Link>
                                </div>
                              ) : (
                                <select
                                  value={instanceId}
                                  onChange={(e) => setInstanceId(e.target.value)}
                                  className="w-full px-2 py-1 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] text-[11px]"
                                >
                                  {waInstances.map((w) => (
                                    <option key={w.id} value={w.id}>
                                      {w.name || w.phone || w.id}
                                    </option>
                                  ))}
                                </select>
                              )}
                              <input
                                type="text"
                                value={phoneInput}
                                onChange={(e) => setPhoneInput(e.target.value)}
                                placeholder="Recipient WhatsApp number (e.g. 9876543210)"
                                className="w-full px-2 py-1.5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] text-[11px]"
                              />
                            </div>
                          )}

                          {channel === "gmail" && (
                            <div className="space-y-1.5">
                              {gmailAccounts.length === 0 ? (
                                <div className="text-[11px] text-[#DFAC37] flex items-center justify-between">
                                  <span>No Gmail account connected.</span>
                                  <Link
                                    href="/marketing/gmail"
                                    onClick={() => setOpen(false)}
                                    className="underline font-medium text-[#6B5B7B]"
                                  >
                                    Connect Gmail →
                                  </Link>
                                </div>
                              ) : (
                                <select
                                  value={gmailEmail}
                                  onChange={(e) => setGmailEmail(e.target.value)}
                                  className="w-full px-2 py-1 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] text-[11px]"
                                >
                                  {gmailAccounts.map((g) => (
                                    <option key={g.id} value={g.email}>
                                      From: {g.email}
                                    </option>
                                  ))}
                                </select>
                              )}
                              <input
                                type="email"
                                value={emailInput}
                                onChange={(e) => setEmailInput(e.target.value)}
                                placeholder="Recipient email (e.g. buyer@example.com)"
                                className="w-full px-2 py-1.5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] text-[11px]"
                              />
                            </div>
                          )}

                          <textarea
                            rows={2}
                            value={msgInput}
                            onChange={(e) => setMsgInput(e.target.value)}
                            className="w-full px-2 py-1.5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] text-[11px]"
                          />

                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => void handleDispatch(item)}
                            className="w-full py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-semibold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {sending ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {channel === "whatsapp"
                                ? "Send on WhatsApp"
                                : channel === "gmail"
                                  ? "Send via Gmail"
                                  : "Copy & Log"}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )
            ) : logs.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                No dispatches logged yet.
              </div>
            ) : (
              logs.map((l) => (
                <div key={l.id} className="p-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {l.status === "sent" ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      )}
                      <span className="font-semibold text-[var(--text-main)] truncate">
                        {l.item_title}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B] shrink-0">
                      {l.channel === "copy_link" ? "copy" : l.channel}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] flex items-center justify-between gap-2">
                    <span className="truncate">
                      {l.source_module} → {l.recipient_label || "—"}
                    </span>
                    <span className="font-mono text-[10px] shrink-0">
                      {new Date(l.sent_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  {l.error_message && (
                    <p className="text-[10px] text-rose-500">{l.error_message}</p>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="px-3 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/40">
            <Link
              href="/marketing/outbox"
              onClick={() => setOpen(false)}
              className="block text-center text-[11px] font-medium text-[#6B5B7B] hover:underline"
            >
              Open Full Outbox &amp; Send Logs →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
