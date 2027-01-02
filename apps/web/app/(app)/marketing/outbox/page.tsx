"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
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
  OutboxPayloadType,
  OutboxSourceModule,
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

export default function MarketingOutboxPage() {
  const [items, setItems] = useState<ShareOutboxItem[]>([]);
  const [logs, setLogs] = useState<ShareOutboxLog[]>([]);
  const [waInstances, setWaInstances] = useState<WhatsAppInstanceLite[]>([]);
  const [gmailAccounts, setGmailAccounts] = useState<Array<{ id: string; email: string }>>([]);
  const [gmailAccount, setGmailAccount] = useState<string>("");
  const [loading, setLoading] = useState(true);

  // Stage form
  const [title, setTitle] = useState("");
  const [sourceModule, setSourceModule] = useState<OutboxSourceModule>("marketing");
  const [payloadType, setPayloadType] = useState<OutboxPayloadType>("text");
  const [messageText, setMessageText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [uploading, setUploading] = useState(false);
  const [staging, setStaging] = useState(false);

  // Per-item send controls
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [channel, setChannel] = useState<OutboxChannel>("whatsapp");
  const [instanceId, setInstanceId] = useState("");
  const [sendPhone, setSendPhone] = useState("");
  const [sendEmail, setSendEmail] = useState("");
  const [sendMsg, setSendMsg] = useState("");
  const [sending, setSending] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [outRes, waRes, gmRes] = await Promise.all([
        fetch("/api/outbox", { cache: "no-store" }),
        fetch("/api/whatsapp/instances", { cache: "no-store" }),
        fetch("/api/gmail/status", { cache: "no-store" }),
      ]);
      if (outRes.ok) {
        const d = (await outRes.json()) as {
          items?: ShareOutboxItem[];
          logs?: ShareOutboxLog[];
        };
        setItems(d.items ?? []);
        setLogs(d.logs ?? []);
      }
      if (waRes.ok) {
        const w = (await waRes.json()) as { instances?: WhatsAppInstanceLite[] };
        const connected = (w.instances ?? []).filter((i) => i.uiStatus === "connected");
        setWaInstances(connected);
        if (connected[0]) {
          setInstanceId((prev) => prev || connected[0].id);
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
        if (accs[0]) {
          setGmailAccount((prev) => prev || accs[0].email);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadAll(), 0);
    const onUpdated = () => void loadAll();
    window.addEventListener("gluuu:outbox-updated", onUpdated);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("gluuu:outbox-updated", onUpdated);
    };
  }, [loadAll]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/store/upload", { method: "POST", body: fd });
      const d = (await res.json()) as { url?: string };
      if (d.url) {
        setFileUrl(d.url);
        setPayloadType(file.type.includes("pdf") ? "pdf" : "image");
        if (!title.trim()) setTitle(file.name);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || staging) return;
    setStaging(true);
    setBanner(null);
    try {
      const res = await stageToMediator({
        source_module: sourceModule,
        title: title.trim(),
        payload_type: payloadType,
        message_text: messageText.trim(),
        link_url: linkUrl.trim() || null,
        file_url: fileUrl.trim() || null,
        recipient_name: recipientName.trim() || null,
        recipient_phone: recipientPhone.trim() || null,
        recipient_email: recipientEmail.trim() || null,
      });
      if (res.success) {
        setTitle("");
        setMessageText("");
        setLinkUrl("");
        setFileUrl("");
        setRecipientName("");
        setRecipientPhone("");
        setRecipientEmail("");
        setBanner("Staged to Mediator queue.");
      } else {
        setBanner(res.error || "Could not stage item.");
      }
    } finally {
      setStaging(false);
    }
  };

  const handleSelectSend = (item: ShareOutboxItem) => {
    if (selectedId === item.id) {
      setSelectedId(null);
      return;
    }
    setSelectedId(item.id);
    setSendPhone(item.recipient_phone || "");
    setSendEmail(item.recipient_email || "");
    setSendMsg(item.message_text || [item.title, item.link_url].filter(Boolean).join("\n"));
    setBanner(null);
  };

  const handleSend = async (item: ShareOutboxItem) => {
    setSending(true);
    setBanner(null);
    try {
      if (channel === "copy_link") {
        await navigator.clipboard.writeText(
          [sendMsg, item.link_url, item.file_url].filter(Boolean).join("\n")
        );
      }
      const inst = waInstances.find((w) => w.id === instanceId);
      const res = await fetch(`/api/outbox/${item.id}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          instanceId: channel === "whatsapp" ? instanceId : undefined,
          instanceName: inst?.name || inst?.phone || undefined,
          gmailAccount: channel === "gmail" ? gmailAccount || undefined : undefined,
          recipientPhone: sendPhone.trim() || undefined,
          recipientEmail: sendEmail.trim() || undefined,
          messageText: sendMsg,
        }),
      });
      const d = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !d.success) {
        setBanner(d.error || "Send failed");
      } else {
        setBanner("Dispatched & recorded in Send Log!");
        setSelectedId(null);
      }
      notifyOutboxUpdated();
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/outbox/${id}`, { method: "DELETE" });
    notifyOutboxUpdated();
  };

  const renderIcon = (t: OutboxPayloadType) => {
    if (t === "pdf") return <FileText className="w-4 h-4 text-[#6B5B7B]" />;
    if (t === "image") return <ImageIcon className="w-4 h-4 text-[#6B5B7B]" />;
    if (t === "link") return <Link2 className="w-4 h-4 text-[#6B5B7B]" />;
    return <MessageSquare className="w-4 h-4 text-[#6B5B7B]" />;
  };

  return (
    <div className="w-full p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center">
            <Send className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-main)]">
              Send Mediator &amp; Outbox Log
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Stage PDFs, photos, links, or messages from Accounting, Store, HR, or Marketing and dispatch via WhatsApp or Gmail.
            </p>
          </div>
        </div>
        <Link
          href="/whatsapp"
          className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1.5"
        >
          <MessageSquare className="w-3.5 h-3.5 text-[#6B5B7B]" />
          <span>
            {waInstances.length > 0
              ? `${waInstances.length} WhatsApp Connected`
              : "Connect WhatsApp"}
          </span>
        </Link>
      </div>

      {/* Channel Connection Status */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                waInstances.length > 0 ? "bg-emerald-500" : "bg-[#DFAC37]"
              }`}
            />
            <div className="min-w-0">
              <div className="font-semibold text-[var(--text-main)]">WhatsApp</div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">
                {waInstances.length > 0
                  ? `Connected: ${waInstances.map((w) => w.name || w.phone || w.id).join(", ")}`
                  : "Not connected — scan QR to enable direct send"}
              </div>
            </div>
          </div>
          {waInstances.length === 0 && (
            <Link
              href="/whatsapp"
              className="px-2.5 py-1 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-[11px] font-semibold shrink-0"
            >
              Connect
            </Link>
          )}
        </div>

        <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                gmailAccounts.length > 0 ? "bg-emerald-500" : "bg-[#DFAC37]"
              }`}
            />
            <div className="min-w-0">
              <div className="font-semibold text-[var(--text-main)]">Gmail</div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">
                {gmailAccounts.length > 0
                  ? `Connected: ${gmailAccounts.map((g) => g.email).join(", ")}`
                  : "Not connected — link your Google account"}
              </div>
            </div>
          </div>
          {gmailAccounts.length === 0 && (
            <Link
              href="/marketing/gmail"
              className="px-2.5 py-1 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-[11px] font-semibold shrink-0"
            >
              Connect
            </Link>
          )}
        </div>

        <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] px-4 py-3 flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
          <div>
            <div className="font-semibold text-[var(--text-main)]">Direct Link / Copy</div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Ready — copy text/links for any app &amp; log send
            </div>
          </div>
        </div>
      </div>

      {banner && (
        <div className="px-3.5 py-2 rounded-[2px] border border-[#F2C14E] bg-[#FEF9EC] dark:bg-[#2C2535] text-xs text-[var(--text-main)]">
          {banner}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Stage Form */}
        <form
          onSubmit={handleStage}
          className="lg:col-span-4 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] p-4 space-y-3 text-xs"
        >
          <div className="flex items-center gap-1.5 font-semibold text-sm text-[var(--text-main)]">
            <Plus className="w-4 h-4 text-[#6B5B7B]" />
            <span>Stage Item to Mediator</span>
          </div>

          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (e.g. Invoice #INV-042, Payslip, Offer)"
            className="w-full px-3 py-2 border border-[var(--border-subtle)] bg-[var(--bg-page)] rounded-[2px] outline-none focus:border-[#6B5B7B]"
          />

          <div className="grid grid-cols-2 gap-2">
            <select
              value={sourceModule}
              onChange={(e) => setSourceModule(e.target.value as OutboxSourceModule)}
              className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--bg-page)] rounded-[2px]"
            >
              <option value="marketing">Marketing</option>
              <option value="accounting">Accounting</option>
              <option value="store">Store</option>
              <option value="hr">HR</option>
              <option value="custom">Custom</option>
            </select>
            <select
              value={payloadType}
              onChange={(e) => setPayloadType(e.target.value as OutboxPayloadType)}
              className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--bg-page)] rounded-[2px]"
            >
              <option value="text">Text Message</option>
              <option value="link">Web Link</option>
              <option value="image">Photo / Image</option>
              <option value="pdf">PDF Document</option>
            </select>
          </div>

          <textarea
            rows={3}
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder="Message body..."
            className="w-full px-3 py-2 border border-[var(--border-subtle)] bg-[var(--bg-page)] rounded-[2px] outline-none focus:border-[#6B5B7B]"
          />

          <input
            type="text"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="Optional link URL"
            className="w-full px-3 py-2 border border-[var(--border-subtle)] bg-[var(--bg-page)] rounded-[2px] outline-none focus:border-[#6B5B7B]"
          />

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={fileUrl}
              onChange={(e) => setFileUrl(e.target.value)}
              placeholder="Attachment URL or upload →"
              className="flex-1 min-w-0 px-3 py-2 border border-[var(--border-subtle)] bg-[var(--bg-page)] rounded-[2px] outline-none focus:border-[#6B5B7B]"
            />
            <label className="px-3 py-2 border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[#6B5B7B] rounded-[2px] cursor-pointer inline-flex items-center gap-1">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? "..." : "Upload"}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleFileUpload}
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="Recipient name"
              className="px-3 py-2 border border-[var(--border-subtle)] bg-[var(--bg-page)] rounded-[2px]"
            />
            <input
              type="text"
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              placeholder="WhatsApp phone"
              className="px-3 py-2 border border-[var(--border-subtle)] bg-[var(--bg-page)] rounded-[2px]"
            />
          </div>

          <input
            type="email"
            value={recipientEmail}
            onChange={(e) => setRecipientEmail(e.target.value)}
            placeholder="Recipient email (optional)"
            className="w-full px-3 py-2 border border-[var(--border-subtle)] bg-[var(--bg-page)] rounded-[2px]"
          />

          <button
            type="submit"
            disabled={staging}
            className="w-full py-2.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-semibold cursor-pointer disabled:opacity-50"
          >
            {staging ? "Staging..." : "Add to Mediator Queue"}
          </button>
        </form>

        {/* Queue + Log Columns */}
        <div className="lg:col-span-8 space-y-6">
          {/* Staged Queue */}
          <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--text-main)]">
              Staged Queue ({items.length})
            </h2>
            {loading && items.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">Loading...</p>
            ) : items.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                No items queued. Stage a PDF, photo, link, or message on the left.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {items.map((item) => {
                  const active = selectedId === item.id;
                  return (
                    <div key={item.id} className="py-3 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="mt-0.5">{renderIcon(item.payload_type)}</div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-[var(--text-main)]">
                                {item.title}
                              </span>
                              <span className="text-[10px] uppercase px-1.5 py-0.5 rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B] font-medium">
                                {item.source_module}
                              </span>
                              <span className="text-[10px] uppercase px-1.5 py-0.5 rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                                {item.status}
                              </span>
                            </div>
                            {item.message_text && (
                              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                                {item.message_text}
                              </p>
                            )}
                            {item.file_url && (
                              <p className="text-[11px] font-mono text-[#6B5B7B] mt-0.5 truncate max-w-md">
                                Attachment: {item.file_url}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSelectSend(item)}
                            className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold cursor-pointer"
                          >
                            {active ? "Close" : item.status === "sent" ? "Resend" : "Choose Channel"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(item.id)}
                            className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {active && (
                        <div className="p-3 rounded-[2px] border border-[#6B5B7B]/40 bg-[var(--bg-page)] space-y-2.5 text-xs">
                          <div className="flex flex-wrap gap-2">
                            {(
                              [
                                { id: "whatsapp", label: "WhatsApp", icon: MessageSquare },
                                { id: "gmail", label: "Gmail", icon: Mail },
                                { id: "copy_link", label: "Copy Text / Link", icon: Copy },
                              ] as const
                            ).map((ch) => {
                              const Icon = ch.icon;
                              return (
                                <button
                                  key={ch.id}
                                  type="button"
                                  onClick={() => setChannel(ch.id)}
                                  className={`px-3 py-1.5 rounded-[2px] border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                                    channel === ch.id
                                      ? "border-[#6B5B7B] bg-[#6B5B7B] text-white"
                                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]"
                                  }`}
                                >
                                  <Icon className="w-3.5 h-3.5" />
                                  <span>{ch.label}</span>
                                </button>
                              );
                            })}
                          </div>

                          {channel === "whatsapp" && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <select
                                value={instanceId}
                                onChange={(e) => setInstanceId(e.target.value)}
                                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px]"
                              >
                                {waInstances.length === 0 ? (
                                  <option value="">No connected WhatsApp — link in /whatsapp</option>
                                ) : (
                                  waInstances.map((w) => (
                                    <option key={w.id} value={w.id}>
                                      {w.name || w.phone || w.id}
                                    </option>
                                  ))
                                )}
                              </select>
                              <input
                                type="text"
                                value={sendPhone}
                                onChange={(e) => setSendPhone(e.target.value)}
                                placeholder="Recipient WhatsApp phone"
                                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px]"
                              />
                            </div>
                          )}

                          {channel === "gmail" && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <select
                                value={gmailAccount}
                                onChange={(e) => setGmailAccount(e.target.value)}
                                className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px]"
                              >
                                {gmailAccounts.length === 0 ? (
                                  <option value="">No connected Gmail — link in /marketing/gmail</option>
                                ) : (
                                  gmailAccounts.map((g) => (
                                    <option key={g.id} value={g.email}>
                                      From: {g.email}
                                    </option>
                                  ))
                                )}
                              </select>
                              <input
                                type="email"
                                value={sendEmail}
                                onChange={(e) => setSendEmail(e.target.value)}
                                placeholder="Recipient email"
                                className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px]"
                              />
                            </div>
                          )}

                          <textarea
                            rows={2}
                            value={sendMsg}
                            onChange={(e) => setSendMsg(e.target.value)}
                            className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px]"
                          />

                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => void handleSend(item)}
                            className="px-4 py-2 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {sending ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5" />
                            )}
                            <span>Dispatch &amp; Log</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Dispatch Audit Log */}
          <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#6B5B7B]" />
              <h2 className="text-sm font-semibold text-[var(--text-main)]">
                Dispatch Audit Log ({logs.length})
              </h2>
            </div>

            {logs.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                No dispatches recorded yet. Every WhatsApp, Gmail, or Copy share is logged here.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[var(--border-subtle)] text-[11px] uppercase text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2 pr-3">What</th>
                      <th className="py-2 pr-3">From</th>
                      <th className="py-2 pr-3">Channel</th>
                      <th className="py-2 pr-3">To</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {logs.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2.5 pr-3 font-medium text-[var(--text-main)]">
                          {l.item_title}
                        </td>
                        <td className="py-2.5 pr-3 uppercase text-[10px] text-[var(--text-muted)]">
                          {l.source_module}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="px-1.5 py-0.5 rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B] text-[10px] uppercase font-medium">
                            {l.channel}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--text-muted)]">
                          {l.recipient_label || "—"}
                        </td>
                        <td className="py-2.5 pr-3">
                          {l.status === "sent" ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Sent
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-rose-500">
                              <XCircle className="w-3.5 h-3.5" />
                              Failed
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 text-right font-mono text-[11px] text-[var(--text-muted)]">
                          {new Date(l.sent_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
