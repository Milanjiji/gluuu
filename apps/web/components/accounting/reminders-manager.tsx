"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  History,
  Loader2,
  MessageSquare,
  Search,
  Send,
  X,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { MAX_MESSAGE_LENGTH, BATCH_MAX_ITEMS } from "@/lib/accounting/reminders-config";

interface WhatsAppAccount {
  id: string;
  name: string;
  status: string;
  phone: string | null;
}

interface StatusResponse {
  timezone: string;
  today: string;
  sentToday: number;
  failedToday: number;
  dailyCap: number;
  remainingToday: number;
  quietHoursActive: boolean;
  quietStart: string;
  quietEnd: string;
  nowTime: string;
  accounts: WhatsAppAccount[];
  hasConnectedAccount: boolean;
  defaultAccountId: string | null;
}

interface QueueRow {
  contactId: string;
  contactName: string;
  phone: string | null;
  maskedPhone: string | null;
  hasValidPhone: boolean;
  phoneError: string | null;
  invoiceCount: number;
  totalDuePaise: number;
  totalDue: string;
  unusedCreditPaise: number;
  unusedCredit: string;
  advancePaise: number;
  advance: string;
  hasCreditOrAdvanceNote: boolean;
  oldestDays: number;
  lastReminderAt: string | null;
  lastReminderStatus: string | null;
  inCooldown: boolean;
  cooldownEndsOn: string | null;
  invoiceIds: string[];
  suggestedMessage: string;
}

interface PreviewInvoice {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  duePaise: number;
  amountDue: string;
  daysOverdue: number;
}

interface PreviewData {
  contactId: string;
  contactName: string;
  asOf: string;
  messageText: string;
  invoices: PreviewInvoice[];
  invoiceIds: string[];
  totalDuePaise: number;
  totalDue: string;
  oldestDays: number;
  phoneOk: boolean;
  phoneError: string | null;
  maskedPhone: string | null;
  phone: string | null;
  waMeLink: string | null;
  inCooldown: boolean;
  cooldownEndsOn: string | null;
  quietHoursActive: boolean;
  quietStart: string;
  quietEnd: string;
  sentToday: number;
  dailyCap: number;
  hasConnectedAccount: boolean;
}

interface HistoryRow {
  id: string;
  contactId: string;
  contactName: string;
  channel: string;
  status: string;
  messageText: string;
  amountDuePaise: number;
  amountDue: string;
  asOfDate: string;
  invoiceIds: string[];
  toNumber: string;
  maskedToNumber: string;
  error: string | null;
  createdAt: string;
  createdAtLocal: string;
}

interface BatchResultItem {
  contactId: string;
  status: "sent" | "skipped" | "failed";
  reason?: string;
  error?: string;
  newMessageText?: string;
}

export function RemindersManager() {
  const searchParams = useSearchParams();
  const initialContactId = searchParams.get("contactId") || "";
  const initialInvoiceId = searchParams.get("invoiceId") || "";
  const initialTab =
    searchParams.get("tab") === "history" || initialInvoiceId ? "history" : "queue";

  const toast = useToast();

  const [role, setRole] = useState<"owner" | "accountant" | "staff">("staff");
  const canSend = role === "owner" || role === "accountant";

  const [tab, setTab] = useState<"queue" | "history">(initialTab);
  const [statusData, setStatusData] = useState<StatusResponse | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");

  // Queue state
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [asOf, setAsOf] = useState<string>("");
  const [searchQ, setSearchQ] = useState<string>("");
  const [page, setPage] = useState(1);
  const [totalQueue, setTotalQueue] = useState(0);
  const [grandTotalDue, setGrandTotalDue] = useState("0.00");
  const [rows, setRows] = useState<QueueRow[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Preview modal state
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<PreviewData | null>(null);
  const [previewText, setPreviewText] = useState("");
  const [forceCooldown, setForceCooldown] = useState(false);
  const [confirmQuiet, setConfirmQuiet] = useState(false);
  const [sendingOne, setSendingOne] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Batch modal state
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchItems, setBatchItems] = useState<
    Array<{
      contactId: string;
      contactName: string;
      phone: string | null;
      totalDue: string;
      totalDuePaise: number;
      messageText: string;
      expanded: boolean;
    }>
  >([]);
  const [batchReviewed, setBatchReviewed] = useState(false);
  const [batchConfirmQuiet, setBatchConfirmQuiet] = useState(false);
  const [batchForceCooldown, setBatchForceCooldown] = useState(false);
  const [batchSending, setBatchSending] = useState(false);
  const [batchResults, setBatchResults] = useState<{
    stopped: boolean;
    stoppedReason: string | null;
    results: BatchResultItem[];
  } | null>(null);

  // History state
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyRows, setHistoryRows] = useState<HistoryRow[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyFrom, setHistoryFrom] = useState("");
  const [historyTo, setHistoryTo] = useState("");
  const [filterContactId, setFilterContactId] = useState(initialContactId);
  const [filterInvoiceId, setFilterInvoiceId] = useState(initialInvoiceId);

  const loadStatus = useCallback(async () => {
    try {
      const [meRes, stRes] = await Promise.all([
        fetch("/api/me"),
        fetch("/api/accounting/reminders/status"),
      ]);
      if (meRes.ok) {
        const me = await meRes.json();
        if (me.role === "owner" || me.role === "accountant" || me.role === "staff") {
          setRole(me.role);
        }
      }
      if (stRes.ok) {
        const st = (await stRes.json()) as StatusResponse & { success: boolean };
        setStatusData(st);
        setAsOf((prev) => prev || st.today);
        setSelectedAccountId((prev) => prev || st.defaultAccountId || "");
      }
    } catch {
      // handled gracefully
    }
  }, []);

  const loadQueue = useCallback(async () => {
    setLoadingQueue(true);
    setQueueError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "25",
      });
      if (asOf) params.set("asOf", asOf);
      if (searchQ.trim()) params.set("q", searchQ.trim());

      const res = await fetch(`/api/accounting/reminders/queue?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setQueueError(data.error || "Failed to load reminder queue");
        return;
      }
      setRows(data.rows || []);
      setTotalQueue(data.total || 0);
      setGrandTotalDue(data.grandTotalDue || "0.00");
      if (!asOf && data.asOf) setAsOf(data.asOf);
    } catch {
      setQueueError("Network error while loading reminder queue");
    } finally {
      setLoadingQueue(false);
    }
  }, [asOf, page, searchQ]);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const params = new URLSearchParams({
        page: String(historyPage),
        limit: "25",
      });
      if (filterContactId) params.set("contactId", filterContactId);
      if (filterInvoiceId) params.set("invoiceId", filterInvoiceId);
      if (historyFrom) params.set("from", historyFrom);
      if (historyTo) params.set("to", historyTo);

      const res = await fetch(`/api/accounting/reminders/history?${params.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setHistoryRows(data.rows || []);
        setHistoryTotal(data.total || 0);
      }
    } catch {
      toast.show({ title: "Failed to load reminder history", variant: "error" });
    } finally {
      setLoadingHistory(false);
    }
  }, [filterContactId, filterInvoiceId, historyFrom, historyPage, historyTo, toast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadStatus();
    }, 0);
    return () => clearTimeout(t);
  }, [loadStatus]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (tab === "queue") {
        void loadQueue();
      } else {
        void loadHistory();
      }
    }, 0);
    return () => clearTimeout(t);
  }, [tab, loadQueue, loadHistory]);

  const openPreviewModal = useCallback(
    async (contactId: string) => {
      setPreviewOpen(true);
      setPreviewLoading(true);
      setPreviewError(null);
      setForceCooldown(false);
      setConfirmQuiet(false);
      try {
        const params = new URLSearchParams({ contactId });
        if (asOf) params.set("asOf", asOf);
        const res = await fetch(`/api/accounting/reminders/preview?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          setPreviewError(data.error || "Failed to load preview");
          setPreviewData(null);
          return;
        }
        setPreviewData(data.preview);
        setPreviewText(data.preview.messageText || "");
      } catch {
        setPreviewError("Network error loading preview");
      } finally {
        setPreviewLoading(false);
      }
    },
    [asOf]
  );

  // If navigated with ?contactId=<id> on queue tab, auto-open preview if canSend
  useEffect(() => {
    if (!initialContactId || initialTab !== "queue" || !canSend) return;
    const t = setTimeout(() => {
      void openPreviewModal(initialContactId);
    }, 0);
    return () => clearTimeout(t);
  }, [initialContactId, initialTab, canSend, openPreviewModal]);

  const handleSendSingle = async () => {
    if (!previewData) return;
    setSendingOne(true);
    setPreviewError(null);
    try {
      const res = await fetch("/api/accounting/reminders/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: previewData.contactId,
          messageText: previewText,
          asOf: previewData.asOf,
          whatsappAccountId: selectedAccountId || undefined,
          force: forceCooldown,
          confirmQuietHours: confirmQuiet,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPreviewError(data.error || "Failed to send reminder");
        toast.show({ title: data.error || "Failed to send reminder", variant: "error" });
        await Promise.all([loadStatus(), loadQueue()]);
        return;
      }
      toast.show({ title: `Reminder sent to ${previewData.contactName}`, variant: "success" });
      setPreviewOpen(false);
      await Promise.all([loadStatus(), loadQueue()]);
    } catch {
      toast.show({ title: "Network error sending reminder", variant: "error" });
    } finally {
      setSendingOne(false);
    }
  };

  const handleOpenWhatsAppLink = async () => {
    if (!previewData) return;
    try {
      const res = await fetch("/api/accounting/reminders/log-opened", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: previewData.contactId,
          messageText: previewText,
          asOf: previewData.asOf,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.show({ title: data.error || "Could not open WhatsApp link", variant: "error" });
        return;
      }
      if (data.result?.waMeLink) {
        window.open(data.result.waMeLink, "_blank", "noopener,noreferrer");
      }
      toast.show({ title: "Opened in WhatsApp and logged", variant: "success" });
      setPreviewOpen(false);
      await Promise.all([loadStatus(), loadQueue()]);
    } catch {
      toast.show({ title: "Network error opening WhatsApp link", variant: "error" });
    }
  };

  const toggleSelect = (contactId: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(contactId)) {
        return prev.filter((id) => id !== contactId);
      }
      if (prev.length >= BATCH_MAX_ITEMS) {
        toast.show({ title: `You can select at most ${BATCH_MAX_ITEMS} customers per batch`, variant: "error" });
        return prev;
      }
      return [...prev, contactId];
    });
  };

  const openBatchModal = () => {
    const selectedRows = rows.filter((r) => selectedIds.includes(r.contactId));
    if (selectedRows.length === 0) return;
    setBatchItems(
      selectedRows.map((r, idx) => ({
        contactId: r.contactId,
        contactName: r.contactName,
        phone: r.maskedPhone,
        totalDue: r.totalDue,
        totalDuePaise: r.totalDuePaise,
        messageText: r.suggestedMessage,
        expanded: idx === 0,
      }))
    );
    setBatchReviewed(false);
    setBatchConfirmQuiet(false);
    setBatchForceCooldown(false);
    setBatchResults(null);
    setBatchOpen(true);
  };

  const handleSendBatch = async () => {
    setBatchSending(true);
    try {
      const res = await fetch("/api/accounting/reminders/send-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: batchItems.map((b) => ({
            contactId: b.contactId,
            messageText: b.messageText,
            expectedAmountDuePaise: b.totalDuePaise,
          })),
          asOf: asOf || undefined,
          whatsappAccountId: selectedAccountId || undefined,
          force: batchForceCooldown,
          confirmQuietHours: batchConfirmQuiet,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.show({ title: data.error || "Batch send failed", variant: "error" });
        return;
      }
      setBatchResults({
        stopped: Boolean(data.stopped),
        stoppedReason: data.stoppedReason || null,
        results: data.results || [],
      });
      setSelectedIds([]);
      await Promise.all([loadStatus(), loadQueue()]);
    } catch {
      toast.show({ title: "Network error during batch send", variant: "error" });
    } finally {
      setBatchSending(false);
    }
  };

  const selectedAccount = useMemo(
    () => statusData?.accounts.find((a) => a.id === selectedAccountId) || null,
    [statusData, selectedAccountId]
  );

  const estimatedBatchSeconds =
    batchItems.length <= 1 ? 2 : (batchItems.length - 1) * 5;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <Bell className="w-4 h-4 text-[var(--accent-primary)]" />
            Payment Reminders
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Review overdue invoices and manually send WhatsApp reminders.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("queue")}
            className={`px-3 py-1.5 text-xs font-medium rounded-[2px] border transition-colors ${
              tab === "queue"
                ? "bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]"
                : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            Overdue queue
          </button>
          <button
            type="button"
            onClick={() => setTab("history")}
            className={`px-3 py-1.5 text-xs font-medium rounded-[2px] border inline-flex items-center gap-1.5 transition-colors ${
              tab === "history"
                ? "bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]"
                : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Reminder history
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-3">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Customers overdue
          </div>
          <div className="text-xl font-semibold text-[var(--text-primary)] mt-1 tabular-nums">
            {totalQueue}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-3">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Total overdue
          </div>
          <div className="text-xl font-semibold text-[var(--text-primary)] mt-1 tabular-nums">
            {grandTotalDue}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-3">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Sent today / Cap
          </div>
          <div className="text-xl font-semibold text-[var(--text-primary)] mt-1 tabular-nums">
            {statusData ? `${statusData.sentToday} / ${statusData.dailyCap}` : "—"}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-3">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Failures today
          </div>
          <div
            className={`text-xl font-semibold mt-1 tabular-nums ${
              (statusData?.failedToday || 0) > 0
                ? "text-red-600 dark:text-red-400"
                : "text-[var(--text-primary)]"
            }`}
          >
            {statusData ? statusData.failedToday : "—"}
          </div>
        </div>
      </div>

      {/* Account Selector & Banners */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            WhatsApp account:
          </span>
          {statusData && statusData.accounts.length > 0 ? (
            <>
              <div className="w-56">
                <AccountingSelect
                  value={selectedAccountId}
                  onChange={setSelectedAccountId}
                  options={statusData.accounts.map((a) => ({
                    value: a.id,
                    label: `${a.name}${a.phone ? ` (${a.phone})` : ""}`,
                  }))}
                />
              </div>
              <span
                className={`px-2 py-0.5 text-[11px] font-medium rounded-[2px] ${
                  selectedAccount?.status === "open"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                    : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                }`}
              >
                {selectedAccount?.status === "open" ? "Connected" : selectedAccount?.status || "Disconnected"}
              </span>
            </>
          ) : (
            <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>
                No WhatsApp account linked. You can still use{" "}
                <strong>Open in WhatsApp</strong> from the preview modal, or{" "}
                <Link href="/whatsapp" className="underline font-medium">
                  link WhatsApp
                </Link>
                .
              </span>
            </div>
          )}
        </div>

        {statusData?.quietHoursActive && (
          <div className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-[2px] bg-[#FEF9EC] dark:bg-[#F2C14E]/15 border border-[#F2C14E]/40 text-[#28282E] dark:text-[#F2C14E]">
            <Clock className="w-3.5 h-3.5" />
            <span>
              Quiet hours active ({statusData.quietStart}–{statusData.quietEnd}{" "}
              {statusData.timezone})
            </span>
          </div>
        )}
      </div>

      {tab === "queue" ? (
        <div className="space-y-3">
          {/* Filters & Batch action */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-faint)]" />
                <input
                  type="text"
                  value={searchQ}
                  onChange={(e) => {
                    setSearchQ(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search customer..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] text-[var(--text-primary)] focus:outline-none focus:border-[#6B5B7B]"
                />
              </div>
              <input
                type="date"
                value={asOf}
                onChange={(e) => {
                  setAsOf(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] text-[var(--text-primary)] focus:outline-none focus:border-[#6B5B7B]"
              />
            </div>

            {canSend && selectedIds.length > 0 && (
              <button
                type="button"
                onClick={openBatchModal}
                className="px-3 py-1.5 text-xs font-medium rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                Review and send selected ({selectedIds.length})
              </button>
            )}
          </div>

          {/* Queue Table */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] overflow-x-auto">
            {loadingQueue ? (
              <div className="p-8 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading overdue queue...
              </div>
            ) : queueError ? (
              <div className="p-6 text-xs text-red-600 dark:text-red-400">
                {queueError}
              </div>
            ) : rows.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--text-muted)]">
                No customers with overdue invoices match your filters.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                    {canSend && <th className="p-2.5 w-8"></th>}
                    <th className="p-2.5 font-medium">Customer</th>
                    <th className="p-2.5 font-medium">Phone</th>
                    <th className="p-2.5 font-medium text-right">Invoices</th>
                    <th className="p-2.5 font-medium text-right">Overdue amount</th>
                    <th className="p-2.5 font-medium text-right">Oldest</th>
                    <th className="p-2.5 font-medium">Last reminder</th>
                    <th className="p-2.5 font-medium">Status</th>
                    {canSend && <th className="p-2.5 font-medium text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {rows.map((r) => (
                    <tr key={r.contactId} className="hover:bg-[var(--bg-hover)]">
                      {canSend && (
                        <td className="p-2.5">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(r.contactId)}
                            onChange={() => toggleSelect(r.contactId)}
                            disabled={!r.hasValidPhone}
                            aria-label={`Select ${r.contactName}`}
                            className="rounded-[2px]"
                          />
                        </td>
                      )}
                      <td className="p-2.5 font-medium text-[var(--text-primary)]">
                        <Link
                          href={`/accounting/statements/receivable/${r.contactId}`}
                          className="hover:underline"
                        >
                          {r.contactName}
                        </Link>
                      </td>
                      <td className="p-2.5 text-[var(--text-secondary)]">
                        {r.hasValidPhone ? (
                          <span>{canSend ? r.phone : r.maskedPhone}</span>
                        ) : (
                          <Link
                            href="/accounting/customers"
                            className="text-[#6B5B7B] dark:text-[#b4a0c8] underline"
                          >
                            Add phone
                          </Link>
                        )}
                      </td>
                      <td className="p-2.5 text-right tabular-nums">{r.invoiceCount}</td>
                      <td className="p-2.5 text-right tabular-nums">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {r.totalDue}
                        </div>
                        {r.hasCreditOrAdvanceNote && (
                          <div className="text-[10px] text-amber-700 dark:text-amber-300">
                            {r.unusedCreditPaise > 0 && `Unused credit: ${r.unusedCredit} `}
                            {r.advancePaise > 0 && `Advance: ${r.advance}`}
                          </div>
                        )}
                      </td>
                      <td className="p-2.5 text-right tabular-nums">
                        {r.oldestDays}d
                      </td>
                      <td className="p-2.5 text-[var(--text-secondary)]">
                        {r.lastReminderAt ? (
                          <span>
                            {r.lastReminderAt.slice(0, 10)} ({r.lastReminderStatus})
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="p-2.5">
                        <div className="flex flex-wrap gap-1">
                          {!r.hasValidPhone && (
                            <span className="px-2 py-0.5 text-[10px] font-medium rounded-[2px] bg-red-500/15 text-red-700 dark:text-red-300">
                              No phone
                            </span>
                          )}
                          {r.inCooldown && (
                            <span className="px-2 py-0.5 text-[10px] font-medium rounded-[2px] bg-amber-500/15 text-amber-700 dark:text-amber-300">
                              In cooldown until {r.cooldownEndsOn}
                            </span>
                          )}
                          {r.hasValidPhone && !r.inCooldown && (
                            <span className="px-2 py-0.5 text-[10px] font-medium rounded-[2px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              Ready
                            </span>
                          )}
                        </div>
                      </td>
                      {canSend && (
                        <td className="p-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => openPreviewModal(r.contactId)}
                            className="px-2.5 py-1 text-xs font-medium rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white inline-flex items-center gap-1"
                          >
                            <MessageSquare className="w-3 h-3" />
                            Preview and send
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {totalQueue > 25 && (
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                Page {page} of {Math.ceil(totalQueue / 25)} ({totalQueue} customers)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 border border-[var(--border-subtle)] rounded-[2px] disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page * 25 >= totalQueue}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-2.5 py-1 border border-[var(--border-subtle)] rounded-[2px] disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {/* History Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={historyFrom}
              onChange={(e) => {
                setHistoryFrom(e.target.value);
                setHistoryPage(1);
              }}
              className="px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px]"
            />
            <span className="text-xs text-[var(--text-muted)]">to</span>
            <input
              type="date"
              value={historyTo}
              onChange={(e) => {
                setHistoryTo(e.target.value);
                setHistoryPage(1);
              }}
              className="px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px]"
            />
            {(filterContactId || filterInvoiceId) && (
              <button
                type="button"
                onClick={() => {
                  setFilterContactId("");
                  setFilterInvoiceId("");
                }}
                className="px-2.5 py-1.5 text-xs border border-[var(--border-subtle)] rounded-[2px] hover:bg-[var(--bg-hover)]"
              >
                Clear contact/invoice filter
              </button>
            )}
          </div>

          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] overflow-x-auto">
            {loadingHistory ? (
              <div className="p-8 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading history...
              </div>
            ) : historyRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--text-muted)]">
                No reminders logged yet.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                    <th className="p-2.5 font-medium">When</th>
                    <th className="p-2.5 font-medium">Customer</th>
                    <th className="p-2.5 font-medium">Phone</th>
                    <th className="p-2.5 font-medium">Channel</th>
                    <th className="p-2.5 font-medium">Status</th>
                    <th className="p-2.5 font-medium text-right">Amount due</th>
                    <th className="p-2.5 font-medium">Message / Error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {historyRows.map((h) => (
                    <tr key={h.id}>
                      <td className="p-2.5 whitespace-nowrap text-[var(--text-secondary)]">
                        {h.createdAtLocal}
                      </td>
                      <td className="p-2.5 font-medium">{h.contactName}</td>
                      <td className="p-2.5 text-[var(--text-secondary)]">{h.toNumber}</td>
                      <td className="p-2.5">{h.channel}</td>
                      <td className="p-2.5">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-medium rounded-[2px] ${
                            h.status === "sent"
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : h.status === "opened"
                              ? "bg-[#6B5B7B]/15 text-[#6B5B7B] dark:text-[#c7b8d6]"
                              : "bg-red-500/15 text-red-700 dark:text-red-300"
                          }`}
                        >
                          {h.status}
                        </span>
                      </td>
                      <td className="p-2.5 text-right tabular-nums">
                        {h.amountDue}
                      </td>
                      <td className="p-2.5 max-w-md">
                        <div className="whitespace-pre-wrap text-[var(--text-secondary)] line-clamp-3">
                          {h.messageText}
                        </div>
                        {h.error && (
                          <div className="text-red-600 dark:text-red-400 mt-1">
                            Error: {h.error}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {historyTotal > 25 && (
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                Page {historyPage} of {Math.ceil(historyTotal / 25)} ({historyTotal} logs)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={historyPage <= 1}
                  onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 border border-[var(--border-subtle)] rounded-[2px] disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={historyPage * 25 >= historyTotal}
                  onClick={() => setHistoryPage((p) => p + 1)}
                  className="px-2.5 py-1 border border-[var(--border-subtle)] rounded-[2px] disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Single Preview & Send Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Preview &amp; Send Reminder
                {previewData ? ` — ${previewData.contactName}` : ""}
              </h2>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {previewLoading ? (
              <div className="p-8 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin" />
                Preparing reminder preview...
              </div>
            ) : previewData ? (
              <div className="space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-elevated)] p-2.5 rounded-[2px] border border-[var(--border-subtle)]">
                  <div>
                    <span className="text-[var(--text-muted)]">To: </span>
                    <span className="font-medium">
                      {previewData.phone || previewData.phoneError || "No phone"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)]">Total Overdue: </span>
                    <span className="font-semibold">{previewData.totalDue}</span>
                  </div>
                </div>

                {previewData.inCooldown && (
                  <label className="flex items-center gap-2 p-2.5 rounded-[2px] bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300">
                    <input
                      type="checkbox"
                      checked={forceCooldown}
                      onChange={(e) => setForceCooldown(e.target.checked)}
                    />
                    <span>
                      Customer is in cooldown until {previewData.cooldownEndsOn}. Send anyway
                      (override cooldown).
                    </span>
                  </label>
                )}

                {previewData.quietHoursActive && (
                  <label className="flex items-center gap-2 p-2.5 rounded-[2px] bg-[#FEF9EC] dark:bg-[#F2C14E]/15 border border-[#F2C14E]/40 text-[#28282E] dark:text-[#F2C14E]">
                    <input
                      type="checkbox"
                      checked={confirmQuiet}
                      onChange={(e) => setConfirmQuiet(e.target.checked)}
                    />
                    <span>
                      Quiet hours are active ({previewData.quietStart}–{previewData.quietEnd}).
                      Confirm sending during quiet hours.
                    </span>
                  </label>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-medium text-[var(--text-secondary)]">
                      Message text
                    </label>
                    <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      {previewText.length} / {MAX_MESSAGE_LENGTH}
                    </span>
                  </div>
                  <textarea
                    rows={8}
                    maxLength={MAX_MESSAGE_LENGTH}
                    value={previewText}
                    onChange={(e) => setPreviewText(e.target.value)}
                    className="w-full p-2.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] focus:outline-none focus:border-[#6B5B7B]"
                  />
                </div>

                <div>
                  <div className="font-medium text-[var(--text-secondary)] mb-1">
                    Included overdue invoices ({previewData.invoices.length})
                  </div>
                  <div className="max-h-36 overflow-y-auto border border-[var(--border-subtle)] rounded-[2px] divide-y divide-[var(--border-subtle)]">
                    {previewData.invoices.map((inv) => (
                      <div
                        key={inv.id}
                        className="px-2.5 py-1.5 flex items-center justify-between"
                      >
                        <span>
                          {inv.invoiceNumber} (due {inv.dueDate}, {inv.daysOverdue}d overdue)
                        </span>
                        <span className="font-medium tabular-nums">
                          {inv.amountDue}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {previewError && (
                  <div className="p-2.5 rounded-[2px] bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400">
                    {previewError}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(false)}
                    className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
                  >
                    Cancel
                  </button>
                  {previewData.phoneOk && (
                    <button
                      type="button"
                      onClick={handleOpenWhatsAppLink}
                      className="px-3 py-1.5 rounded-[2px] border border-[#6B5B7B] text-[#6B5B7B] dark:text-[#c7b8d6] hover:bg-[#6B5B7B]/10 inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open in WhatsApp
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={
                      sendingOne ||
                      !previewData.phoneOk ||
                      !previewText.trim() ||
                      !previewData.hasConnectedAccount ||
                      (previewData.inCooldown && !forceCooldown) ||
                      (previewData.quietHoursActive && !confirmQuiet)
                    }
                    onClick={handleSendSingle}
                    className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    {sendingOne ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    Send on WhatsApp
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-xs text-red-600 dark:text-red-400">
                {previewError || "Could not load preview."}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Batch Review & Send Modal */}
      {batchOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] w-full max-w-3xl max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Batch Reminder Review ({batchItems.length} customers)
              </h2>
              <button
                type="button"
                onClick={() => setBatchOpen(false)}
                disabled={batchSending}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!batchResults ? (
              <div className="space-y-3 text-xs">
                <div className="p-2.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  Messages will be sent one-by-one with a 3–8 second pause between customers
                  (estimated time: about {estimatedBatchSeconds} seconds, messages are spaced out).
                </div>

                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {batchItems.map((item, idx) => (
                    <div
                      key={item.contactId}
                      className="border border-[var(--border-subtle)] rounded-[2px]"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setBatchItems((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, expanded: !x.expanded } : x
                            )
                          )
                        }
                        className="w-full p-2.5 flex items-center justify-between bg-[var(--bg-elevated)] text-left"
                      >
                        <span className="font-medium inline-flex items-center gap-1.5">
                          {item.expanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                          {item.contactName} ({item.phone || "No phone"})
                        </span>
                        <span className="font-semibold tabular-nums">
                          {item.totalDue}
                        </span>
                      </button>
                      {item.expanded && (
                        <div className="p-2.5">
                          <textarea
                            rows={5}
                            maxLength={MAX_MESSAGE_LENGTH}
                            value={item.messageText}
                            onChange={(e) =>
                              setBatchItems((prev) =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, messageText: e.target.value } : x
                                )
                              )
                            }
                            className="w-full p-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] focus:outline-none focus:border-[#6B5B7B]"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {statusData?.quietHoursActive && (
                  <label className="flex items-center gap-2 p-2 rounded-[2px] bg-[#FEF9EC] dark:bg-[#F2C14E]/15 border border-[#F2C14E]/40">
                    <input
                      type="checkbox"
                      checked={batchConfirmQuiet}
                      onChange={(e) => setBatchConfirmQuiet(e.target.checked)}
                    />
                    <span>Confirm sending during quiet hours</span>
                  </label>
                )}

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={batchForceCooldown}
                    onChange={(e) => setBatchForceCooldown(e.target.checked)}
                  />
                  <span>Override cooldown if any selected customer is in cooldown</span>
                </label>

                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={batchReviewed}
                    onChange={(e) => setBatchReviewed(e.target.checked)}
                  />
                  <span>I have reviewed these messages</span>
                </label>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    disabled={batchSending}
                    onClick={() => setBatchOpen(false)}
                    className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={
                      batchSending ||
                      !batchReviewed ||
                      !statusData?.hasConnectedAccount ||
                      (Boolean(statusData?.quietHoursActive) && !batchConfirmQuiet)
                    }
                    onClick={handleSendBatch}
                    className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    {batchSending ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Sending sequentially...
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        Send batch ({batchItems.length})
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                {batchResults.stopped && (
                  <div className="p-2.5 rounded-[2px] bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300">
                    {batchResults.stoppedReason || "Batch stopped early."}
                  </div>
                )}
                <div className="border border-[var(--border-subtle)] rounded-[2px] overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                        <th className="p-2">Customer</th>
                        <th className="p-2">Result</th>
                        <th className="p-2">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {batchResults.results.map((res) => {
                        const name =
                          batchItems.find((b) => b.contactId === res.contactId)?.contactName ||
                          res.contactId;
                        return (
                          <tr key={res.contactId}>
                            <td className="p-2 font-medium">{name}</td>
                            <td className="p-2">
                              <span
                                className={`px-2 py-0.5 text-[10px] rounded-[2px] font-medium inline-flex items-center gap-1 ${
                                  res.status === "sent"
                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : res.status === "skipped"
                                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                    : "bg-red-500/15 text-red-700 dark:text-red-300"
                                }`}
                              >
                                {res.status === "sent" && <CheckCircle2 className="w-3 h-3" />}
                                {res.status}
                              </span>
                            </td>
                            <td className="p-2 text-[var(--text-secondary)]">
                              {res.reason || res.error || "Sent successfully"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setBatchOpen(false)}
                    className="px-3 py-1.5 rounded-[2px] bg-[#28282E] text-white"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
