"use client";

import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from "react";
import {
  ArrowLeft,
  Search,
  MoreVertical,
  Phone,
  Video,
  Send,
  Plus,
  Smile,
  Mic,
  Check,
  CheckCheck,
  Clock,
  QrCode,
  RefreshCw,
  Trash2,
  MessageSquare,
  X,
  Users,
  Paperclip,
  FileText,
  Download,
  Volume2,
  AlertCircle,
  Loader2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Forward,
  Pin,
} from "lucide-react";
import { getCachedMediaBlob, saveMediaToCache } from "@/lib/whatsapp/media-cache";
import WhatsAppAvatar from "@/components/whatsapp/avatar";
import { useWhatsAppContext } from "@/components/whatsapp/whatsapp-provider";

export interface WhatsAppMessage {
  id: string;
  sender: string;
  senderName?: string;
  text: string;
  timestamp: number;
  fromMe: boolean;
  status?: "pending" | "sent" | "delivered" | "read" | "error" | "deleted";
  type?: "text" | "image" | "video" | "audio" | "document" | "sticker" | "system" | "unsupported";
  mediaMime?: string | null;
  fileSize?: number | null;
  duration?: number | null;
  fileName?: string | null;
  thumbnail?: string | null;
  mediaStatus?: "ready" | "unavailable" | null;
  reactions?: Array<{ text: string; sender?: string }>;
  isForwarded?: boolean;
}

function getDownloadFilename(msg: WhatsAppMessage): string {
  if (msg.fileName && msg.fileName.trim()) {
    return msg.fileName.trim();
  }
  const mime = (msg.mediaMime || "").toLowerCase();
  let ext = "";
  if (mime.includes("jpeg") || mime.includes("jpg")) ext = ".jpg";
  else if (mime.includes("png")) ext = ".png";
  else if (mime.includes("webp")) ext = ".webp";
  else if (mime.includes("gif")) ext = ".gif";
  else if (mime.includes("mp4")) ext = ".mp4";
  else if (mime.includes("webm")) ext = ".webm";
  else if (mime.includes("ogg") || mime.includes("opus")) ext = ".ogg";
  else if (mime.includes("mpeg") || mime.includes("mp3")) ext = ".mp3";
  else if (mime.includes("pdf")) ext = ".pdf";
  else if (msg.type === "image") ext = ".jpg";
  else if (msg.type === "video") ext = ".mp4";
  else if (msg.type === "audio") ext = ".ogg";
  else if (msg.type === "sticker") ext = ".webp";
  else ext = ".bin";

  const shortId = (msg.id || "file").replace(/[^a-zA-Z0-9_-]/g, "").slice(-8) || "file";
  return `${msg.type || "media"}_${shortId}${ext}`;
}

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return "";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

export interface WhatsAppContact {
  jid: string;
  name: string;
  phoneNumber: string;
  isGroup?: boolean;
  hasChat?: boolean;
  lastMessage?: string;
  timestamp?: number;
  unreadCount?: number;
}

export interface WhatsAppChat {
  jid: string;
  name: string;
  phoneNumber?: string;
  avatar?: string;
  lastMessage: string;
  timestamp: number | null;
  pinned?: number;
  unreadCount: number;
  historyComplete?: boolean;
}

function sortChats(list: WhatsAppChat[]): WhatsAppChat[] {
  return [...list].sort((a, b) => {
    // 1. Pinned chats first (newest pin time first)
    const pinA = a.pinned || 0;
    const pinB = b.pinned || 0;
    if (pinA > 0 || pinB > 0) {
      if (pinA > 0 && pinB > 0) return pinB - pinA;
      return pinA > 0 ? -1 : 1;
    }
    // 2. Then other chats by newest last message timestamp first
    const tsA = a.timestamp;
    const tsB = b.timestamp;
    if (tsA !== null && tsA !== undefined && tsB !== null && tsB !== undefined) {
      return tsB - tsA;
    }
    // Chats with no known timestamp go to the bottom (never the top)
    if (tsA !== null && tsA !== undefined && (tsB === null || tsB === undefined)) return -1;
    if ((tsA === null || tsA === undefined) && tsB !== null && tsB !== undefined) return 1;
    return 0;
  });
}

export interface ActiveWhatsAppChat extends WhatsAppChat {
  messages: WhatsAppMessage[];
}

export type UIStatus = "disconnected" | "connecting" | "scan_qr" | "connected";

export interface WhatsAppInstance {
  id: string;
  name: string;
  uiStatus: UIStatus;
  qr: string | null;
  phoneNumber?: string;
  profileName?: string;
  createdAt: number | string;
  lastActive?: string;
  showOnline?: boolean;
  messagesCount: number;
  chatsCount?: number;
}

interface PhoneWindowProps {
  instance: WhatsAppInstance;
  onConnect: (id: string) => void;
  onDisconnect: (id: string) => void;
  onDelete: (id: string, name: string) => void;
  onTriggerToast: (msg: string) => void;
  onCloseSplit?: () => void;
}

function formatDisplayName(name?: string, jid?: string, phone?: string): string {
  // 1. Clean real name (not a JID, not raw phone digits, not LID)
  if (name && !name.includes("@lid") && !name.includes("@s.whatsapp.net") && !name.match(/^\+?\d{7,}$/)) {
    return name;
  }

  // 2. Phone number (clean, not a LID)
  if (phone && !phone.includes("@lid")) {
    const cleanPhone = phone.replace("@s.whatsapp.net", "").split(":")[0];
    if (cleanPhone && !cleanPhone.includes("@") && cleanPhone.match(/\d{7,}/)) {
      return cleanPhone.startsWith("+") ? cleanPhone : `+${cleanPhone}`;
    }
  }

  // 3. Group
  if (jid && jid.endsWith("@g.us")) {
    return name || "Group Chat";
  }

  // 4. Standard JID → phone
  if (jid && jid.endsWith("@s.whatsapp.net")) {
    const num = jid.replace("@s.whatsapp.net", "").split(":")[0];
    if (num && num.length >= 7 && num !== "0") {
      return `+${num}`;
    }
  }

  // 5. Never display digits of a @lid as a phone number
  if ((jid && jid.endsWith("@lid")) || (name && name.includes("@lid"))) {
    return "Unknown contact";
  }

  // 6. name is a numeric phone with @s.whatsapp.net
  if (name && name.includes("@s.whatsapp.net")) {
    const num = name.replace("@s.whatsapp.net", "").split(":")[0];
    if (num && num.length >= 7 && num !== "0") {
      return `+${num}`;
    }
  }

  return "Unknown contact";
}

function getInitials(name: string): string {
  if (!name) return "WA";
  const clean = name.replace(/^\+/, "").trim();
  const words = clean.split(/\s+/);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return clean.substring(0, 2).toUpperCase();
}

const STATUS_RANK: Record<string, number> = {
  pending: 1,
  sent: 2,
  delivered: 3,
  read: 4,
  deleted: 5,
};

function getStatusRank(status?: string): number {
  if (!status) return 0;
  return STATUS_RANK[status] || 0;
}

export function mergeMessages(
  existing: WhatsAppMessage[],
  incoming: WhatsAppMessage | WhatsAppMessage[]
): WhatsAppMessage[] {
  const incomingList = Array.isArray(incoming) ? incoming : [incoming];
  if (incomingList.length === 0) return existing;

  const map = new Map<string, WhatsAppMessage>();

  // 1. Seed existing messages
  for (const msg of existing) {
    if (!msg || !msg.id) continue;
    map.set(msg.id, msg);
  }

  // 2. Merge incoming messages (incoming wins, keep more advanced status & real text)
  for (const inc of incomingList) {
    if (!inc || !inc.id) continue;
    const prev = map.get(inc.id);
    if (!prev) {
      map.set(inc.id, inc);
    } else {
      const prevRank = getStatusRank(prev.status);
      const incRank = getStatusRank(inc.status);
      const bestStatus = incRank >= prevRank ? (inc.status || prev.status) : prev.status;
      const bestText = inc.text && inc.text.trim() ? inc.text : prev.text;
      const bestReactions = inc.reactions !== undefined ? inc.reactions : prev.reactions;

      map.set(inc.id, {
        ...prev,
        ...inc,
        status: bestStatus,
        text: bestText,
        reactions: bestReactions,
      });
    }
  }

  // 3. Sort ascending by numeric timestamp, then seq (never fall back to id)
  return Array.from(map.values()).sort((a, b) => {
    const tsA = a.timestamp != null ? Number(a.timestamp) : null;
    const tsB = b.timestamp != null ? Number(b.timestamp) : null;
    if (tsA === null && tsB !== null) return -1;
    if (tsA !== null && tsB === null) return 1;
    if (tsA !== null && tsB !== null && tsA !== tsB) {
      return tsA - tsB;
    }
    const seqA = (a as unknown as { seq?: number }).seq ?? 0;
    const seqB = (b as unknown as { seq?: number }).seq ?? 0;
    return seqA - seqB;
  });
}

interface SavedScrollState {
  atBottom: boolean;
  anchorMessageId: string | null;
  anchorOffset: number;
  updatedAt: number;
}

function getScrollStorageKey(accountId: string, chatJid: string): string {
  return `gluuu_wa_scroll:${accountId}:${chatJid}`;
}

function loadScrollState(accountId: string, chatJid: string): SavedScrollState | null {
  try {
    const raw = localStorage.getItem(getScrollStorageKey(accountId, chatJid));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveScrollState(
  accountId: string,
  chatJid: string,
  state: { atBottom: boolean; anchorMessageId: string | null; anchorOffset: number }
) {
  try {
    const data: SavedScrollState = {
      ...state,
      updatedAt: Date.now(),
    };
    localStorage.setItem(getScrollStorageKey(accountId, chatJid), JSON.stringify(data));
  } catch {}
}

function clearScrollState(accountId: string, chatJid?: string) {
  try {
    if (chatJid) {
      localStorage.removeItem(getScrollStorageKey(accountId, chatJid));
    } else {
      const prefix = `gluuu_wa_scroll:${accountId}:`;
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(prefix)) {
          toRemove.push(key);
        }
      }
      for (const k of toRemove) localStorage.removeItem(k);
    }
  } catch {}
}

function pruneOldScrollStates() {
  try {
    const prefix = "gluuu_wa_scroll:";
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(prefix)) {
        try {
          const val = JSON.parse(localStorage.getItem(key) || "{}");
          if (val.updatedAt && val.updatedAt < thirtyDaysAgo) {
            toRemove.push(key);
          }
        } catch {
          toRemove.push(key);
        }
      }
    }
    for (const k of toRemove) localStorage.removeItem(k);
  } catch {}
}

function computeCurrentScrollState(container: HTMLDivElement): {
  atBottom: boolean;
  anchorMessageId: string | null;
  anchorOffset: number;
} {
  const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
  const atBottom = distanceFromBottom <= 150;

  if (atBottom) {
    return { atBottom: true, anchorMessageId: null, anchorOffset: 0 };
  }

  const cRect = container.getBoundingClientRect();
  const messageNodes = container.querySelectorAll<HTMLElement>("[data-msg-id]");

  let anchorMessageId: string | null = null;
  let anchorOffset = 0;

  for (let i = 0; i < messageNodes.length; i++) {
    const node = messageNodes[i];
    const nRect = node.getBoundingClientRect();
    if (nRect.bottom > cRect.top) {
      anchorMessageId = node.getAttribute("data-msg-id");
      anchorOffset = cRect.top - nRect.top;
      break;
    }
  }

  return { atBottom, anchorMessageId, anchorOffset };
}

function restoreScrollPosition(
  container: HTMLDivElement,
  saved: SavedScrollState | null
): boolean {
  if (!saved || saved.atBottom) {
    container.scrollTop = container.scrollHeight;
    return true;
  }

  if (saved.anchorMessageId) {
    const target = container.querySelector<HTMLElement>(`[data-msg-id="${saved.anchorMessageId}"]`);
    if (target) {
      const cRect = container.getBoundingClientRect();
      const tRect = target.getBoundingClientRect();
      const currentOffset = cRect.top - tRect.top;
      container.scrollTop += (saved.anchorOffset - currentOffset);
      return true;
    }
  }

  return false;
}

export default function PhoneWindow({
  instance,
  onConnect,
  onDisconnect,
  onDelete,
  onTriggerToast,
  onCloseSplit,
}: PhoneWindowProps) {
  const [activeChatJid, setActiveChatJid] = useState<string | null>(null);
  const [chats, setChats] = useState<WhatsAppChat[]>([]);
  const [contacts, setContacts] = useState<WhatsAppContact[]>([]);
  const [activeTab, setActiveTab] = useState<"chats" | "contacts">("chats");
  const [syncingContactJid, setSyncingContactJid] = useState<string | null>(null);
  const [activeChat, setActiveChat] = useState<ActiveWhatsAppChat | null>(null);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [chatSearch, setChatSearch] = useState("");
  const [messageInput, setMessageInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [newChatModalOpen, setNewChatModalOpen] = useState(false);
  const [newChatNumber, setNewChatNumber] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [isPositionRestored, setIsPositionRestored] = useState<boolean>(true);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState<boolean>(false);
  const [unseenCount, setUnseenCount] = useState<number>(0);

  // History sync & Setup states
  const [setupStartedAt, setSetupStartedAt] = useState<number | null>(null);
  const [setupElapsedSec, setSetupElapsedSec] = useState<number>(0);
  const [isRetryingSetup, setIsRetryingSetup] = useState<boolean>(false);
  const [isSyncingChats, setIsSyncingChats] = useState<boolean>(false);
  const [visibleChatCount, setVisibleChatCount] = useState<number>(50);

  const syncSilenceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastChatFetchTimeRef = useRef<number>(0);
  const chatBatchTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastContactsFetchTimeRef = useRef<number>(0);
  const contactsBatchTimerRef = useRef<NodeJS.Timeout | null>(null);
  const prevChatsCountRef = useRef<number | undefined>(instance.chatsCount);
  const hasSeenChatsRef = useRef<boolean>(Boolean(chats.length > 0 || (instance.chatsCount ?? 0) > 0));

  useEffect(() => {
    if (chats.length > 0) {
      hasSeenChatsRef.current = true;
      setSetupStartedAt(null);
      setSetupElapsedSec(0);
    }
  }, [chats.length]);

  useEffect(() => {
    if (instance.uiStatus !== "connected") {
      if ((instance.chatsCount ?? 0) > 0) {
        hasSeenChatsRef.current = true;
      }
      setSetupStartedAt(null);
      setSetupElapsedSec(0);
      return;
    }

    if (chats.length === 0 && (instance.chatsCount ?? 0) === 0 && !hasSeenChatsRef.current) {
      setSetupStartedAt((prev) => prev ?? Date.now());
    }
  }, [instance.uiStatus, instance.chatsCount, chats.length]);

  useEffect(() => {
    if (!setupStartedAt) return;
    const updateElapsed = () => {
      setSetupElapsedSec(Math.max(0, Math.floor((Date.now() - setupStartedAt) / 1000)));
    };
    updateElapsed();
    const interval = setInterval(updateElapsed, 1000);
    return () => clearInterval(interval);
  }, [setupStartedAt]);

  useEffect(() => {
    if (instance.chatsCount !== prevChatsCountRef.current) {
      prevChatsCountRef.current = instance.chatsCount;
      if (instance.uiStatus === "connected") {
        void fetchChatsRef.current(true);
      }
    }
  }, [instance.chatsCount, instance.uiStatus]);

  const handleRetrySetupConnect = useCallback(async () => {
    if (isRetryingSetup) return;
    setIsRetryingSetup(true);
    try {
      await fetch(`/api/whatsapp/instances/${instance.id}/connect`, {
        method: "POST",
      });
      setSetupStartedAt(Date.now());
      setSetupElapsedSec(0);
    } catch {
      // Ignore; user can retry again
    } finally {
      setIsRetryingSetup(false);
    }
  }, [instance.id, isRetryingSetup]);

  const setupTimedOut = setupStartedAt !== null && setupElapsedSec >= 600;
  const isSettingUp =
    instance.uiStatus === "connected" &&
    chats.length === 0 &&
    setupStartedAt !== null;

  const formatSetupElapsed = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const isLinkedAccount = Boolean(
    instance.phoneNumber ||
    chats.length > 0 ||
    (instance.chatsCount && instance.chatsCount > 0)
  );

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const activeChatJidRef = useRef<string | null>(null);
  const isAtBottomRef = useRef<boolean>(true);
  const scrollDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const prependingRef = useRef<{ prevScrollHeight: number; prevScrollTop: number } | null>(null);
  const pendingRestoreRef = useRef<{ chatJid: string; savedState: SavedScrollState } | null>(null);

  const waCtx = useWhatsAppContext();
  const isTypingRef = useRef<boolean>(false);
  const markedOpenKeyRef = useRef<string | null>(null);
  const autoSyncSafetyTimerRef = useRef<NodeJS.Timeout | null>(null);

  const canMarkAsReadNow = useCallback(() => {
    if (typeof document === "undefined") return false;
    return document.visibilityState === "visible" && document.hasFocus();
  }, []);

  const markChatReadIfEligible = useCallback(
    (chatJid: string, forceUnread = false) => {
      if (!canMarkAsReadNow()) return;
      if (activeChatJidRef.current !== chatJid || !isAtBottomRef.current) return;
      const openKey = `${instance.id}:${chatJid}`;
      if (!forceUnread && markedOpenKeyRef.current === openKey) return;
      markedOpenKeyRef.current = openKey;
      fetch(`/api/whatsapp/instances/${instance.id}/chats/${encodeURIComponent(chatJid)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: waCtx?.clientId }),
      }).catch(() => {});
    },
    [canMarkAsReadNow, instance.id, waCtx?.clientId]
  );

  const sendPausedPresence = useCallback(
    (chatJid?: string | null) => {
      const target = chatJid || activeChatJidRef.current;
      if (!target || !isTypingRef.current) return;
      isTypingRef.current = false;
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
      if (instance.uiStatus === "connected") {
        fetch(`/api/whatsapp/instances/${instance.id}/presence`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chatJid: target, presence: "paused" }),
        }).catch(() => {});
      }
    },
    [instance.id, instance.uiStatus]
  );

  // Sync unread count to root WhatsAppProvider for document.title
  useEffect(() => {
    if (!waCtx) return;
    const total = chats.reduce((acc, c) => acc + (c.unreadCount || 0), 0);
    waCtx.syncUnreadCounts(instance.id, total);
  }, [chats, instance.id, waCtx]);

  // Clear activeChatJid on tab hidden, window blur, and page unload; mark read when refocused at bottom
  useEffect(() => {
    const clearServerActiveChat = (useBeacon = false) => {
      const openJid = activeChatJidRef.current;
      if (!openJid) return;
      const url = `/api/whatsapp/instances/${instance.id}/chats/close`;
      const body = JSON.stringify({ jid: openJid, clientId: waCtx?.clientId });
      if (useBeacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
        navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
      } else {
        fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
        }).catch(() => {});
      }
    };

    const onVisibilityOrBlur = () => {
      if (document.visibilityState !== "visible" || !document.hasFocus()) {
        sendPausedPresence();
        clearServerActiveChat(false);
      } else if (activeChatJidRef.current && isAtBottomRef.current) {
        markChatReadIfEligible(activeChatJidRef.current);
      }
    };

    const onPageHide = () => {
      sendPausedPresence();
      clearServerActiveChat(true);
    };

    document.addEventListener("visibilitychange", onVisibilityOrBlur);
    window.addEventListener("blur", onVisibilityOrBlur);
    window.addEventListener("focus", onVisibilityOrBlur);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onPageHide);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityOrBlur);
      window.removeEventListener("blur", onVisibilityOrBlur);
      window.removeEventListener("focus", onVisibilityOrBlur);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onPageHide);
    };
  }, [instance.id, waCtx?.clientId, markChatReadIfEligible, sendPausedPresence]);

  const instanceStatusRef = useRef({ uiStatus: instance.uiStatus, phoneNumber: instance.phoneNumber });
  instanceStatusRef.current = { uiStatus: instance.uiStatus, phoneNumber: instance.phoneNumber };

  const chatsInFlightRef = useRef(false);
  const contactsInFlightRef = useRef(false);
  const lastChatsFullFetchRef = useRef(0);
  const lastContactsFullFetchRef = useRef(0);

  // Fetch chats whenever instance is connected or already linked (with in-flight + 5s gap guard)
  const fetchChats = useCallback(async (force = false) => {
    const { uiStatus, phoneNumber } = instanceStatusRef.current;
    if (uiStatus === "disconnected" && !phoneNumber) return;
    if (chatsInFlightRef.current) return;
    const now = Date.now();
    if (!force && now - lastChatsFullFetchRef.current < 5000) return;

    chatsInFlightRef.current = true;
    lastChatsFullFetchRef.current = now;
    try {
      const res = await fetch(`/api/whatsapp/instances/${instance.id}/chats`);
      const data = await res.json();
      if (data.success && Array.isArray(data.chats)) {
        const sorted = sortChats(data.chats);
        setChats(sorted);

        // Update active chat only if still open
        const currentOpen = activeChatJidRef.current;
        if (currentOpen) {
          const current = sorted.find((c: WhatsAppChat) => c.jid === currentOpen);
          if (current && activeChatJidRef.current === currentOpen) {
            setActiveChat((prev) => {
              if (!prev || prev.jid !== currentOpen) return null;
              return {
                ...current,
                messages: prev.messages ?? [],
              };
            });
          }
        }
      }
    } catch (e) {
      console.error("Failed to load chats:", e);
    } finally {
      chatsInFlightRef.current = false;
    }
  }, [instance.id]);

  // Fetch contacts whenever instance is connected or already linked (with in-flight + 5s gap guard)
  const fetchContacts = useCallback(async (force = false) => {
    const { uiStatus, phoneNumber } = instanceStatusRef.current;
    if (uiStatus === "disconnected" && !phoneNumber) return;
    if (contactsInFlightRef.current) return;
    const now = Date.now();
    if (!force && now - lastContactsFullFetchRef.current < 5000) return;

    contactsInFlightRef.current = true;
    lastContactsFullFetchRef.current = now;
    try {
      const res = await fetch(`/api/whatsapp/instances/${instance.id}/contacts`);
      const data = await res.json();
      if (data.success && Array.isArray(data.contacts)) {
        setContacts(data.contacts);
      }
    } catch (e) {
      console.error("Failed to load contacts:", e);
    } finally {
      contactsInFlightRef.current = false;
    }
  }, [instance.id]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([fetchChats(true), fetchContacts(true)]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "timeout">("idle");
  const [isContactTyping, setIsContactTyping] = useState(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(true);
  const typingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync state tracking
  const syncTriggerRef = useRef<"auto_open" | "user" | null>(null);
  const [sessionCompleteJids, setSessionCompleteJids] = useState<Set<string>>(() => new Set());
  const zeroNewMessagesRef = useRef<Set<string>>(new Set());

  // Media caching and downloading states (Requirements 3, 5 & 6)
  const [cachedMediaUrls, setCachedMediaUrls] = useState<Record<string, string>>({});
  const [downloadingMediaIds, setDownloadingMediaIds] = useState<Set<string>>(new Set());
  const [downloadProgress, setDownloadProgress] = useState<Record<string, number>>({});
  const [unavailableMediaIds, setUnavailableMediaIds] = useState<Set<string>>(new Set());

  // Lightbox popup state (Part A)
  const [lightboxMsgId, setLightboxMsgId] = useState<string | null>(null);
  const lightboxRestoreFocusRef = useRef<HTMLElement | null>(null);

  // Forward chat picker state (Part C)
  const [forwardTargetMsg, setForwardTargetMsg] = useState<WhatsAppMessage | null>(null);
  const [forwardSearch, setForwardSearch] = useState("");
  const [forwardSelectedJids, setForwardSelectedJids] = useState<string[]>([]);
  const [forwardStatus, setForwardStatus] = useState<"idle" | "sending" | "done">("idle");
  const [forwardResults, setForwardResults] = useState<
    Record<string, { status: "pending" | "sending" | "sent" | "failed"; error?: string }>
  >({});

  // Upload feedback state (Part D)
  const [uploadProgressMap, setUploadProgressMap] = useState<Record<string, number>>({});
  const [failedUploadIds, setFailedUploadIds] = useState<Set<string>>(new Set());
  const [uploadingFileSignatures, setUploadingFileSignatures] = useState<Set<string>>(new Set());
  const uploadXhrMapRef = useRef<Map<string, XMLHttpRequest>>(new Map());
  const uploadFileMapRef = useRef<
    Map<string, { file: File; recipient: string; mediaType: WhatsAppMessage["type"]; caption: string; signature: string }>
  >(new Map());

  const handleDownloadMedia = useCallback(
    async (msg: WhatsAppMessage, isRetry = false): Promise<string | null> => {
      setDownloadingMediaIds((prev) => new Set(prev).add(msg.id));
      setDownloadProgress((prev) => ({ ...prev, [msg.id]: 0 }));
      setUnavailableMediaIds((prev) => {
        const next = new Set(prev);
        next.delete(msg.id);
        return next;
      });

      try {
        const res = await fetch(
          `/api/whatsapp/instances/${instance.id}/media/${encodeURIComponent(msg.id)}/download${
            isRetry ? "?retry=true" : ""
          }`,
          {
            method: isRetry ? "POST" : "GET",
          }
        );

        if (res.status === 410 || res.status === 404) {
          setUnavailableMediaIds((prev) => new Set(prev).add(msg.id));
          return null;
        }

        if (!res.ok) {
          if (res.status === 429) {
            onTriggerToast("Download limit reached. Try again shortly.");
          } else {
            onTriggerToast("Failed to download media");
          }
          return null;
        }

        const contentLengthHeader = res.headers.get("Content-Length");
        const totalBytes = contentLengthHeader ? parseInt(contentLengthHeader, 10) : (msg.fileSize || 0);
        let blob: Blob;

        if (res.body && typeof res.body.getReader === "function") {
          const reader = res.body.getReader();
          const chunks: Uint8Array[] = [];
          let received = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              received += value.length;
              if (totalBytes > 0) {
                const pct = Math.min(99, Math.round((received / totalBytes) * 100));
                setDownloadProgress((prev) => ({ ...prev, [msg.id]: pct }));
              }
            }
          }
          const mimeType = res.headers.get("Content-Type") || msg.mediaMime || "application/octet-stream";
          blob = new Blob(chunks as BlobPart[], { type: mimeType });
        } else {
          blob = await res.blob();
        }

        const mime = blob.type || msg.mediaMime || "application/octet-stream";
        await saveMediaToCache(instance.id, msg.id, blob, mime);

        const url = URL.createObjectURL(blob);
        setCachedMediaUrls((prev) => ({ ...prev, [msg.id]: url }));
        setDownloadProgress((prev) => ({ ...prev, [msg.id]: 100 }));
        return url;
      } catch (err) {
        console.error("Error downloading media:", err);
        onTriggerToast("Network error while downloading media");
        return null;
      } finally {
        setDownloadingMediaIds((prev) => {
          const next = new Set(prev);
          next.delete(msg.id);
          return next;
        });
      }
    },
    [instance.id, onTriggerToast]
  );

  const handleSaveMediaToComputer = useCallback(
    async (msg: WhatsAppMessage) => {
      try {
        let blob = await getCachedMediaBlob(instance.id, msg.id);
        if (!blob) {
          const url = await handleDownloadMedia(msg);
          if (!url) return;
          blob = await getCachedMediaBlob(instance.id, msg.id);
          if (!blob) {
            const resp = await fetch(url);
            blob = await resp.blob();
          }
        }
        const downloadUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = downloadUrl;
        a.download = getDownloadFilename(msg);
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      } catch (err) {
        console.error("Error saving media to computer:", err);
        onTriggerToast("Failed to save file");
      }
    },
    [instance.id, handleDownloadMedia, onTriggerToast]
  );

  // Check IndexedDB cache for messages in the active chat (Requirements 3 & 6)
  useEffect(() => {
    if (!activeChat || !activeChat.messages) return;

    let isMounted = true;
    for (const msg of activeChat.messages) {
      const isMedia =
        msg.type === "image" ||
        msg.type === "video" ||
        msg.type === "audio" ||
        msg.type === "document" ||
        msg.type === "sticker";

      if (!isMedia) continue;

      if (!cachedMediaUrls[msg.id]) {
        getCachedMediaBlob(instance.id, msg.id).then((blob) => {
          if (!isMounted) return;
          if (blob) {
            const url = URL.createObjectURL(blob);
            setCachedMediaUrls((prev) => ({ ...prev, [msg.id]: url }));
          } else if (
            msg.type === "sticker" &&
            msg.fileSize &&
            msg.fileSize < 100 * 1024 &&
            msg.mediaStatus !== "unavailable"
          ) {
            // Requirement 3: Stickers download automatically only if smaller than 100 KB
            void handleDownloadMedia(msg);
          }
        });
      }
    }

    return () => {
      isMounted = false;
    };
  }, [activeChat, activeChat?.messages, instance.id, cachedMediaUrls, handleDownloadMedia]);

  // Listen for media cache clear action from settings (Requirement 6)
  useEffect(() => {
    const onCacheCleared = () => {
      Object.values(cachedMediaUrls).forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      });
      setCachedMediaUrls({});
    };

    window.addEventListener("wa:media-cache-cleared", onCacheCleared);
    return () => window.removeEventListener("wa:media-cache-cleared", onCacheCleared);
  }, [cachedMediaUrls]);

  // Stable references for fetch functions to avoid re-running SSE subscriptions
  const fetchChatsRef = useRef(fetchChats);
  const fetchContactsRef = useRef(fetchContacts);
  useEffect(() => {
    fetchChatsRef.current = fetchChats;
    fetchContactsRef.current = fetchContacts;
  });

  // Open chat requested by system/in-site notification click
  useEffect(() => {
    const onOpenChatEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ accountId?: string; chatJid?: string }>).detail;
      if (detail?.accountId !== instance.id || !detail?.chatJid) return;
      const targetJid = detail.chatJid;
      const found = chats.find((c) => c.jid === targetJid);
      if (found) {
        handleOpenChat(found);
      } else {
        handleOpenChat({
          jid: targetJid,
          name: targetJid,
          lastMessage: "",
          timestamp: Date.now(),
          unreadCount: 0,
        });
      }
    };

    window.addEventListener("wa:open-chat", onOpenChatEvent);
    return () => window.removeEventListener("wa:open-chat", onOpenChatEvent);
  });

  const markChatReadRef = useRef(markChatReadIfEligible);
  const canMarkAsReadRef = useRef(canMarkAsReadNow);
  useEffect(() => {
    markChatReadRef.current = markChatReadIfEligible;
    canMarkAsReadRef.current = canMarkAsReadNow;
  });

  // Fetch once on mount for this accountId, once on SSE open/reconnect, and batch SSE updates
  useEffect(() => {
    const initialTimer = setTimeout(() => {
      void fetchChatsRef.current(true);
      void fetchContactsRef.current(true);
    }, 0);

    if (!waCtx) {
      return () => clearTimeout(initialTimer);
    }

    const triggerThrottledChatsUpdate = (isHistorySync = false) => {
      if (isHistorySync) {
        setIsSyncingChats(true);
        if (syncSilenceTimerRef.current) {
          clearTimeout(syncSilenceTimerRef.current);
        }
        syncSilenceTimerRef.current = setTimeout(() => {
          setIsSyncingChats(false);
        }, 2500);
      }

      if (chatBatchTimerRef.current) return;
      chatBatchTimerRef.current = setTimeout(() => {
        chatBatchTimerRef.current = null;
        void fetchChatsRef.current(false);
      }, 2000);
    };

    const triggerThrottledContactsUpdate = () => {
      if (contactsBatchTimerRef.current) return;
      contactsBatchTimerRef.current = setTimeout(() => {
        contactsBatchTimerRef.current = null;
        void fetchContactsRef.current(false);
      }, 2000);
    };

    const unsubs: Array<() => void> = [];
    const es = {
      addEventListener: (eventType: string, cb: (e: { data: string }) => void) => {
        unsubs.push(
          waCtx.subscribeSSE(eventType, (payload) => {
            cb({ data: JSON.stringify(payload) });
          })
        );
      },
    };

    const connectSSE = () => {
      es.addEventListener("sse:open", () => {
        void fetchChatsRef.current(true);
        void fetchContactsRef.current(true);
      });

      es.addEventListener("chats:update", (e) => {
        try {
          const payload = JSON.parse(e.data);
          if (payload.accountId === instance.id) {
            triggerThrottledChatsUpdate(Boolean(payload.data?.isHistorySync));
          }
        } catch {}
      });

      es.addEventListener("chats:upsert", (e) => {
        try {
          const payload = JSON.parse(e.data);
          if (payload.accountId === instance.id) {
            triggerThrottledChatsUpdate();
          }
        } catch {}
      });

      es.addEventListener("forward:progress", (e) => {
        try {
          const payload = JSON.parse(e.data);
          if (payload.accountId === instance.id && payload.data?.chatJid) {
            const targetJid = payload.data.chatJid as string;
            const ok = Boolean(payload.data.success);
            const errText = payload.data.error as string | undefined;
            setForwardResults((prev) => {
              if (!prev[targetJid]) return prev;
              return {
                ...prev,
                [targetJid]: ok ? { status: "sent" } : { status: "failed", error: errText || "Failed" },
              };
            });
          }
        } catch {}
      });

      es.addEventListener("message:new", (e) => {
        try {
          const payload = JSON.parse(e.data);
          if (payload.accountId === instance.id && payload.data?.message) {
            const newMsg: WhatsAppMessage = payload.data.message;
            const chatJid: string = payload.data.chatJid;
            const tempId = payload.data.tempId as string | undefined;

            if (tempId) {
              setCachedMediaUrls((prev) => {
                if (prev[tempId] && !prev[newMsg.id]) {
                  return { ...prev, [newMsg.id]: prev[tempId] };
                }
                return prev;
              });
            }

            // If the chat is open, merge message
            if (activeChatJidRef.current === chatJid) {
              setActiveChat((prev) => {
                if (!prev || prev.jid !== chatJid) return prev;
                let current = prev.messages ?? [];
                // If this is an echoed message sent by me, remove matching optimistic temp entry
                if (newMsg.fromMe) {
                  const matchingTemp = tempId
                    ? current.find((m) => m.id === tempId)
                    : current.find(
                        (m) => m.id.startsWith("temp_") && m.text === newMsg.text && (m.type || "text") === (newMsg.type || "text")
                      );
                  if (matchingTemp) {
                    current = current.filter((m) => m.id !== matchingTemp.id);
                  }
                }
                return {
                  ...prev,
                  lastMessage: newMsg.text || `[${newMsg.type || "media"}]`,
                  timestamp: newMsg.timestamp,
                  messages: mergeMessages(current, newMsg),
                };
              });

              if (newMsg.fromMe) {
                // Sent by me: scroll to bottom immediately and reset unseen count
                setUnseenCount(0);
                setShowScrollBottomBtn(false);
                isAtBottomRef.current = true;
                saveScrollState(instance.id, chatJid, {
                  atBottom: true,
                  anchorMessageId: null,
                  anchorOffset: 0,
                });
                requestAnimationFrame(() => {
                  if (messagesContainerRef.current) {
                    messagesContainerRef.current.scrollTo({
                      top: messagesContainerRef.current.scrollHeight,
                      behavior: "smooth",
                    });
                  }
                });
              } else {
                // Incoming message from other contact
                if (isAtBottomRef.current) {
                  // User is at bottom: stay pinned to bottom and mark read ONLY if tab visible & focused
                  requestAnimationFrame(() => {
                    if (messagesContainerRef.current) {
                      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
                    }
                  });
                  markChatReadRef.current(chatJid, true);
                } else {
                  // User is scrolled up (> 150px): count badge increment and do not mark read
                  setUnseenCount((prev) => prev + 1);
                  setShowScrollBottomBtn(true);
                }
              }
            }

            const shouldResetUnread =
              activeChatJidRef.current === chatJid &&
              isAtBottomRef.current &&
              canMarkAsReadRef.current();

            // Update chat list, newest first
            setChats((prev) => {
              const updated = prev.map((c) =>
                c.jid === chatJid
                  ? {
                      ...c,
                      lastMessage: newMsg.text || `[${newMsg.type || "media"}]`,
                      timestamp: newMsg.timestamp,
                      unreadCount: shouldResetUnread
                        ? 0
                        : newMsg.fromMe
                        ? c.unreadCount
                        : c.unreadCount + 1,
                    }
                  : c
              );
              return sortChats(updated);
            });
          }
        } catch {}
      });

      es.addEventListener("contacts:update", (e) => {
        try {
          const payload = JSON.parse(e.data);
          if (payload.accountId === instance.id) {
            triggerThrottledContactsUpdate();
          }
        } catch {}
      });

      es.addEventListener("contacts:upsert", (e) => {
        try {
          const payload = JSON.parse(e.data);
          if (payload.accountId === instance.id) {
            triggerThrottledContactsUpdate();
          }
        } catch {}
      });

      es.addEventListener("message:update", (e) => {
        try {
          const payload = JSON.parse(e.data);
          if (payload.accountId === instance.id && payload.data?.messageId) {
            const { chatJid, messageId, status, text, reactions } = payload.data;
            if (activeChatJidRef.current === chatJid) {
              setActiveChat((prev) => {
                if (!prev || prev.jid !== chatJid) return prev;
                const prevMsgs = prev.messages ?? [];
                const target = prevMsgs.find((m) => m.id === messageId);
                if (!target) return prev;
                const updated: WhatsAppMessage = {
                  ...target,
                  ...(status ? { status } : {}),
                  ...(text ? { text } : {}),
                  ...(reactions !== undefined ? { reactions } : {}),
                };
                return {
                  ...prev,
                  messages: mergeMessages(prevMsgs, updated),
                };
              });
            }
          }
        } catch {}
      });

      es.addEventListener("sync:start", (e) => {
        try {
          const payload = JSON.parse(e.data);
          if (payload.accountId === instance.id && payload.data?.chatJid === activeChatJidRef.current) {
            setSyncStatus("syncing");
          }
        } catch {}
      });

      es.addEventListener("sync:done", (e) => {
        try {
          const payload = JSON.parse(e.data);
          if (payload.accountId === instance.id && payload.data?.chatJid === activeChatJidRef.current) {
            if (autoSyncSafetyTimerRef.current) {
              clearTimeout(autoSyncSafetyTimerRef.current);
              autoSyncSafetyTimerRef.current = null;
            }
            const newMessages = typeof payload.data?.newMessages === "number" ? payload.data.newMessages : 0;
            const isComplete = Boolean(payload.data?.historyComplete);

            if (newMessages === 0) {
              zeroNewMessagesRef.current.add(payload.data.chatJid);
            }

            if (isComplete) {
              setHasMoreOlder(false);
              setSessionCompleteJids((prev) => new Set(prev).add(payload.data.chatJid));
              setActiveChat((prev) => (prev ? { ...prev, historyComplete: true } : null));
              setChats((prev) =>
                prev.map((c) => (c.jid === payload.data.chatJid ? { ...c, historyComplete: true } : c))
              );
            }

            if (newMessages > 0) {
              setSyncStatus("idle");
              // Reload latest messages for active chat
              const openJid = activeChatJidRef.current;
              if (openJid) {
                fetch(`/api/whatsapp/instances/${instance.id}/messages?chat=${encodeURIComponent(openJid)}&limit=50`)
                  .then((r) => r.json())
                  .then((d) => {
                    if (d.success && Array.isArray(d.messages) && activeChatJidRef.current === openJid) {
                      setActiveChat((prev) => {
                        if (!prev || prev.jid !== openJid) return prev;
                        return {
                          ...prev,
                          messages: mergeMessages(prev.messages ?? [], d.messages),
                        };
                      });
                    }
                  })
                  .catch(() => {});
              }
            } else {
              setHasMoreOlder(false);
              setSyncStatus("idle");
            }
          }
        } catch {}
      });

      es.addEventListener("sync:timeout", (e) => {
        try {
          const payload = JSON.parse(e.data);
          if (payload.accountId === instance.id && payload.data?.chatJid === activeChatJidRef.current) {
            if (autoSyncSafetyTimerRef.current) {
              clearTimeout(autoSyncSafetyTimerRef.current);
              autoSyncSafetyTimerRef.current = null;
            }
            const trigger = payload.data?.trigger || syncTriggerRef.current;
            if (trigger === "auto_open" || trigger === "closed") {
              // Soft timeout for auto-open: do not show yellow warning and persist complete state in UI
              setSyncStatus("idle");
              setHasMoreOlder(false);
              setSessionCompleteJids((prev) => new Set(prev).add(payload.data.chatJid));
              setActiveChat((prev) => (prev ? { ...prev, historyComplete: true } : null));
              setChats((prev) =>
                prev.map((c) => (c.jid === payload.data.chatJid ? { ...c, historyComplete: true } : c))
              );
            } else {
              // User-initiated sync (scrolled up or clicked Retry): show yellow warning
              setSyncStatus("timeout");
            }
          }
        } catch {}
      });

      es.addEventListener("presence:update", (e) => {
        try {
          const payload = JSON.parse(e.data);
          if (payload.accountId === instance.id && payload.data?.chatJid === activeChatJidRef.current) {
            setIsContactTyping(Boolean(payload.data.isTyping));
          }
        } catch {}
      });
    };

    connectSSE();

    return () => {
      clearTimeout(initialTimer);
      if (syncSilenceTimerRef.current) clearTimeout(syncSilenceTimerRef.current);
      if (chatBatchTimerRef.current) clearTimeout(chatBatchTimerRef.current);
      if (contactsBatchTimerRef.current) clearTimeout(contactsBatchTimerRef.current);
      for (const unsub of unsubs) unsub();
    };
  }, [instance.id, waCtx]);

  // Memoized deduplicated messages for the active conversation (render safety net)
  const renderedMessages = useMemo(() => {
    if (!activeChat || !activeChat.messages) return [];
    const seen = new Set<string>();
    const deduped: WhatsAppMessage[] = [];
    for (const m of activeChat.messages) {
      if (!m || !m.id || seen.has(m.id)) continue;
      seen.add(m.id);
      deduped.push(m);
    }
    return deduped;
  }, [activeChat]);

  // Layout effect to restore scroll position or adjust scroll during pagination
  useLayoutEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;

    // Case 1: Prepending older messages (pagination)
    if (prependingRef.current) {
      const heightDelta = container.scrollHeight - prependingRef.current.prevScrollHeight;
      container.scrollTop = prependingRef.current.prevScrollTop + heightDelta;
      prependingRef.current = null;
      return;
    }

    // Case 2: Opening / restoring a chat
    if (pendingRestoreRef.current && pendingRestoreRef.current.chatJid === activeChatJidRef.current) {
      const { chatJid, savedState } = pendingRestoreRef.current;
      const restored = restoreScrollPosition(container, savedState);
      if (!restored) {
        container.scrollTop = container.scrollHeight;
      }

      pendingRestoreRef.current = null;
      setIsPositionRestored(true);

      const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
      const isAtBottom = distanceFromBottom <= 150;
      isAtBottomRef.current = isAtBottom;
      setShowScrollBottomBtn(!isAtBottom);
      waCtx?.setActiveChatView(instance.id, chatJid, isAtBottom);

      if (isAtBottom) {
        // Mark as read only once per open when user is at the bottom AND tab is visible + focused
        markChatReadRef.current(chatJid);
      }
    }
  }, [renderedMessages, instance.id, waCtx]);

  // Lifecycle: prune scroll state older than 30 days and save on unmount
  useEffect(() => {
    pruneOldScrollStates();
    const container = messagesContainerRef.current;
    return () => {
      if (activeChatJidRef.current && container) {
        const state = computeCurrentScrollState(container);
        saveScrollState(instance.id, activeChatJidRef.current, state);
      }
      if (scrollDebounceRef.current) {
        clearTimeout(scrollDebounceRef.current);
      }
    };
  }, [instance.id]);

  const handleOpenChat = useCallback(
    (chat: WhatsAppChat | (WhatsAppChat & { messages?: WhatsAppMessage[] })) => {
      // Send paused presence for previous chat if typing
      if (activeChatJidRef.current && activeChatJidRef.current !== chat.jid) {
        sendPausedPresence(activeChatJidRef.current);
      }
      // Save scroll position of currently open chat before switching
      if (activeChatJidRef.current && messagesContainerRef.current) {
        const state = computeCurrentScrollState(messagesContainerRef.current);
        saveScrollState(instance.id, activeChatJidRef.current, state);
      }
      if (scrollDebounceRef.current) {
        clearTimeout(scrollDebounceRef.current);
      }

      activeChatJidRef.current = chat.jid;
      setActiveChatJid(chat.jid);
      waCtx?.setActiveChatView(instance.id, chat.jid, true);
      setIsPositionRestored(false);
      setShowScrollBottomBtn(false);
      setUnseenCount(0);
      setIsLoadingMessages(true);
      setActiveChat({
        ...chat,
        messages: "messages" in chat && Array.isArray(chat.messages) ? mergeMessages([], chat.messages) : [],
      });
      setSyncStatus("idle");
      setHasMoreOlder(true);
      setIsContactTyping(false);

      const savedState = loadScrollState(instance.id, chat.jid);

      // Fetch latest 50 messages from DB
      (async () => {
        try {
          const res = await fetch(`/api/whatsapp/instances/${instance.id}/messages?chat=${encodeURIComponent(chat.jid)}&limit=50`);
          const data = await res.json();
          if (activeChatJidRef.current !== chat.jid) return;

          let fetchedMessages: WhatsAppMessage[] =
            data.success && Array.isArray(data.messages) ? data.messages : [];

          // If not at bottom and anchor message is saved, search up to 10 older pages if anchor not in first 50
          if (savedState && !savedState.atBottom && savedState.anchorMessageId) {
            let pageCount = 0;
            while (
              pageCount < 10 &&
              fetchedMessages.length > 0 &&
              !fetchedMessages.some((m) => m.id === savedState.anchorMessageId)
            ) {
              pageCount++;
              const oldestMsg = fetchedMessages[0];
              const oldestTs = oldestMsg.timestamp;
              const oldestSeq = (oldestMsg as unknown as { seq?: number }).seq ?? 0;
              if (oldestTs == null) break;
              try {
                const pRes = await fetch(
                  `/api/whatsapp/instances/${instance.id}/messages?chat=${encodeURIComponent(chat.jid)}&before=${oldestTs}&beforeSeq=${oldestSeq}&limit=50`
                );
                const pData = await pRes.json();
                if (pData.success && Array.isArray(pData.messages) && pData.messages.length > 0) {
                  fetchedMessages = mergeMessages(pData.messages, fetchedMessages);
                  if (fetchedMessages.some((m) => m.id === savedState.anchorMessageId)) {
                    break;
                  }
                } else {
                  break;
                }
              } catch {
                break;
              }
            }
          }

          if (activeChatJidRef.current !== chat.jid) return;

          pendingRestoreRef.current = {
            chatJid: chat.jid,
            savedState: savedState || { atBottom: true, anchorMessageId: null, anchorOffset: 0, updatedAt: Date.now() },
          };

          const serverComplete = Boolean(data.historyComplete);
          if (serverComplete) {
            setSessionCompleteJids((prev) => new Set(prev).add(chat.jid));
            setChats((prev) => prev.map((c) => (c.jid === chat.jid ? { ...c, historyComplete: true } : c)));
          }

          setActiveChat((prev) => {
            if (!prev || prev.jid !== chat.jid) return prev;
            return {
              ...prev,
              historyComplete: serverComplete || prev.historyComplete,
              messages: mergeMessages([], fetchedMessages),
            };
          });
          setIsLoadingMessages(false);

          // Trigger sync once when chat is opened if !historyComplete and local messages < 50
          const isComplete = Boolean(serverComplete || chat.historyComplete || sessionCompleteJids.has(chat.jid));
          if (!isComplete && fetchedMessages.length < 50) {
            syncTriggerRef.current = "auto_open";
            setSyncStatus("syncing");
            if (autoSyncSafetyTimerRef.current) clearTimeout(autoSyncSafetyTimerRef.current);
            autoSyncSafetyTimerRef.current = setTimeout(() => {
              autoSyncSafetyTimerRef.current = null;
              if (activeChatJidRef.current === chat.jid && syncTriggerRef.current === "auto_open") {
                setSyncStatus("idle");
                setHasMoreOlder(false);
                setSessionCompleteJids((prev) => new Set(prev).add(chat.jid));
                setActiveChat((prev) => (prev ? { ...prev, historyComplete: true } : null));
              }
            }, 10_000);
            fetch(`/api/whatsapp/instances/${instance.id}/chats/${encodeURIComponent(chat.jid)}/sync`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ trigger: "auto_open" }),
            }).catch(() => {});
          } else {
            setSyncStatus("idle");
            if (isComplete || fetchedMessages.length >= 50) setHasMoreOlder(false);
          }
        } catch (err) {
          console.error("Failed to fetch messages for chat:", err);
          if (activeChatJidRef.current === chat.jid) {
            setIsLoadingMessages(false);
            setIsPositionRestored(true);
          }
        }
      })();
    },
    [instance.id, sessionCompleteJids, sendPausedPresence, waCtx]
  );

  const handleBackToChats = () => {
    sendPausedPresence();
    if (activeChatJidRef.current && messagesContainerRef.current) {
      const state = computeCurrentScrollState(messagesContainerRef.current);
      saveScrollState(instance.id, activeChatJidRef.current, state);
    }
    if (scrollDebounceRef.current) {
      clearTimeout(scrollDebounceRef.current);
    }
    const closedJid = activeChatJidRef.current;
    markedOpenKeyRef.current = null;
    if (autoSyncSafetyTimerRef.current) {
      clearTimeout(autoSyncSafetyTimerRef.current);
      autoSyncSafetyTimerRef.current = null;
    }
    activeChatJidRef.current = null;
    setActiveChatJid(null);
    waCtx?.setActiveChatView(instance.id, null, false);
    setActiveChat(null);
    setIsLoadingMessages(false);
    setSyncStatus("idle");
    syncTriggerRef.current = null;
    setIsContactTyping(false);
    setShowScrollBottomBtn(false);
    setUnseenCount(0);
    if (closedJid) {
      fetch(`/api/whatsapp/instances/${instance.id}/chats/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jid: closedJid, clientId: waCtx?.clientId }),
      }).catch(() => {});
    }
  };

  const handleScrollToBottom = () => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTo({
        top: messagesContainerRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
    setUnseenCount(0);
    setShowScrollBottomBtn(false);
    isAtBottomRef.current = true;
    if (activeChatJidRef.current) {
      waCtx?.setActiveChatView(instance.id, activeChatJidRef.current, true);
      saveScrollState(instance.id, activeChatJidRef.current, {
        atBottom: true,
        anchorMessageId: null,
        anchorOffset: 0,
      });
      markChatReadIfEligible(activeChatJidRef.current);
    }
  };

  const handleRetrySync = () => {
    if (!activeChat) return;
    syncTriggerRef.current = "user";
    setSyncStatus("syncing");
    fetch(`/api/whatsapp/instances/${instance.id}/chats/${encodeURIComponent(activeChat.jid)}/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trigger: "user" }),
    }).catch(() => {});
  };

  const handleMessagesScroll = async (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const msgs = activeChat?.messages ?? [];
    const isScrollable = el.scrollHeight > el.clientHeight + 10;
    const isComplete = Boolean(
      activeChat?.historyComplete || (activeChat && sessionCompleteJids.has(activeChat.jid))
    );
    const returnedZero = Boolean(activeChat && zeroNewMessagesRef.current.has(activeChat.jid));

    // Calculate distance from bottom
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isAtBottom = distanceFromBottom <= 150;
    isAtBottomRef.current = isAtBottom;
    if (activeChatJidRef.current) {
      waCtx?.setActiveChatView(instance.id, activeChatJidRef.current, isAtBottom);
    }

    if (isAtBottom) {
      setShowScrollBottomBtn(false);
      setUnseenCount(0);
      if (activeChatJidRef.current) {
        markChatReadIfEligible(activeChatJidRef.current);
      }
    } else {
      setShowScrollBottomBtn(true);
    }

    // Debounced scroll persistence (~200ms)
    if (scrollDebounceRef.current) clearTimeout(scrollDebounceRef.current);
    scrollDebounceRef.current = setTimeout(() => {
      if (activeChatJidRef.current && messagesContainerRef.current) {
        const state = computeCurrentScrollState(messagesContainerRef.current);
        saveScrollState(instance.id, activeChatJidRef.current, state);
      }
    }, 200);

    // Infinite scroll up / pagination
    if (
      el.scrollTop === 0 &&
      isScrollable &&
      !isLoadingOlder &&
      syncStatus !== "syncing" &&
      hasMoreOlder &&
      !isComplete &&
      !returnedZero &&
      activeChat &&
      msgs.length > 0
    ) {
      const oldest = msgs[0];
      if (!oldest) return;
      setIsLoadingOlder(true);
      prependingRef.current = {
        prevScrollHeight: el.scrollHeight,
        prevScrollTop: el.scrollTop,
      };

      try {
        const oldestSeq = (oldest as unknown as { seq?: number }).seq ?? 0;
        const res = await fetch(
          `/api/whatsapp/instances/${instance.id}/messages?chat=${encodeURIComponent(activeChat.jid)}&before=${oldest.timestamp}&beforeSeq=${oldestSeq}&limit=50`
        );
        const data = await res.json();
        if (data.success && Array.isArray(data.messages)) {
          if (data.messages.length === 0) {
            prependingRef.current = null;
            // Local messages exhausted. Trigger phone fetch if history is not complete.
            if (!isComplete && !returnedZero) {
              syncTriggerRef.current = "user";
              setSyncStatus("syncing");
              fetch(`/api/whatsapp/instances/${instance.id}/chats/${encodeURIComponent(activeChat.jid)}/sync`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ trigger: "user" }),
              }).catch(() => {});
            } else {
              setHasMoreOlder(false);
            }
          } else {
            setActiveChat((prev) => {
              if (!prev || prev.jid !== activeChat.jid) return prev;
              return {
                ...prev,
                messages: mergeMessages(data.messages, prev.messages ?? []),
              };
            });
          }
        } else {
          prependingRef.current = null;
        }
      } catch (err) {
        prependingRef.current = null;
        console.error("Failed to load older messages:", err);
      } finally {
        setIsLoadingOlder(false);
      }
    }
  };

  const handleSelectContact = useCallback(
    async (contact: WhatsAppContact) => {
      setSyncingContactJid(contact.jid);
      try {
        const res = await fetch(`/api/whatsapp/instances/${instance.id}/chats`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jid: contact.jid }),
        });
        const data = await res.json();
        if (data.success && data.chat) {
          const normalizedChat: WhatsAppChat = {
            jid: data.chat.jid,
            name: data.chat.name,
            phoneNumber: data.chat.phoneNumber,
            avatar: data.chat.avatar,
            lastMessage: data.chat.lastMessage || "Conversation started",
            timestamp: data.chat.timestamp || Date.now(),
            unreadCount: data.chat.unreadCount || 0,
            historyComplete: data.chat.historyComplete,
          };
          setChats((prev) => {
            const exists = prev.findIndex((c) => c.jid === normalizedChat.jid);
            if (exists >= 0) {
              const next = [...prev];
              next[exists] = normalizedChat;
              return next;
            }
            return [normalizedChat, ...prev];
          });
          setContacts((prev) =>
            prev.map((c) => (c.jid === contact.jid ? { ...c, hasChat: true } : c))
          );
          handleOpenChat(normalizedChat);
          onTriggerToast(`Synced chat with ${contact.name}`);
        } else {
          const fallbackNow = Date.now();
          const placeholderChat: WhatsAppChat = {
            jid: contact.jid,
            name: contact.name,
            phoneNumber: contact.phoneNumber,
            lastMessage: contact.lastMessage || "Conversation started",
            timestamp: contact.timestamp || fallbackNow,
            unreadCount: 0,
          };
          handleOpenChat(placeholderChat);
        }
      } catch (e) {
        console.error("Failed to sync contact:", e);
      } finally {
        setSyncingContactJid(null);
      }
    },
    [instance.id, handleOpenChat, onTriggerToast]
  );

  const handleRemoveChatFromActive = async (e: React.MouseEvent, jid: string) => {
    e.stopPropagation();
    try {
      await fetch(`/api/whatsapp/instances/${instance.id}/chats/${encodeURIComponent(jid)}`, {
        method: "DELETE",
      });
      clearScrollState(instance.id, jid);
      setChats((prev) => prev.filter((c) => c.jid !== jid));
      setContacts((prev) =>
        prev.map((c) => (c.jid === jid ? { ...c, hasChat: false } : c))
      );
      if (activeChatJid === jid) {
        setActiveChat(null);
        setActiveChatJid(null);
      }
      onTriggerToast("Removed from active view");
    } catch (e) {
      console.error("Failed to remove chat:", e);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageInput.trim() || !activeChat) return;

    const textToSend = messageInput.trim();
    const chatJid = activeChat.jid;
    setMessageInput("");
    setIsSending(true);

    const tempId = `temp_${Date.now()}`;
    const optimisticMsg: WhatsAppMessage = {
      id: tempId,
      sender: "me",
      text: textToSend,
      timestamp: Date.now(),
      fromMe: true,
      status: "pending",
    };

    // Optimistically update conversation view
    sendPausedPresence(chatJid);
    setActiveChat((prev) => {
      if (!prev || prev.jid !== chatJid) return prev;
      return {
        ...prev,
        lastMessage: textToSend,
        timestamp: Date.now(),
        messages: mergeMessages(prev.messages ?? [], optimisticMsg),
      };
    });

    // Requirement 16: Sent messages always scroll to bottom immediately and reset count
    setUnseenCount(0);
    setShowScrollBottomBtn(false);
    isAtBottomRef.current = true;
    saveScrollState(instance.id, chatJid, {
      atBottom: true,
      anchorMessageId: null,
      anchorOffset: 0,
    });
    requestAnimationFrame(() => {
      if (messagesContainerRef.current) {
        messagesContainerRef.current.scrollTo({
          top: messagesContainerRef.current.scrollHeight,
          behavior: "smooth",
        });
      }
    });

    try {
      const res = await fetch(`/api/whatsapp/instances/${instance.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: chatJid, text: textToSend }),
      });
      const data = await res.json();
      if (data.success && data.message) {
        const realMsg: WhatsAppMessage = data.message;
        setActiveChat((prev) => {
          if (!prev || prev.jid !== chatJid) return prev;
          const remaining = (prev.messages ?? []).filter((m) => m.id !== tempId);
          return {
            ...prev,
            lastMessage: realMsg.text,
            timestamp: realMsg.timestamp,
            messages: mergeMessages(remaining, realMsg),
          };
        });
        setChats((prev) =>
          prev.map((c) =>
            c.jid === chatJid
              ? {
                  ...c,
                  lastMessage: realMsg.text,
                  timestamp: realMsg.timestamp,
                }
              : c
          )
        );
        setTimeout(() => {
          fetchChats();
        }, 1500);
      } else {
        // Rollback optimistic message if failed
        setActiveChat((prev) => {
          if (!prev || prev.jid !== chatJid) return prev;
          return {
            ...prev,
            messages: (prev.messages ?? []).filter((m) => m.id !== tempId),
          };
        });
        onTriggerToast(data.error || "Failed to send message");
      }
    } catch (err: unknown) {
      setActiveChat((prev) => {
        if (!prev || prev.jid !== chatJid) return prev;
        return {
          ...prev,
          messages: (prev.messages ?? []).filter((m) => m.id !== tempId),
        };
      });
      const errMsg = err instanceof Error ? err.message : "Network error sending message";
      onTriggerToast(errMsg);
    } finally {
      setIsSending(false);
    }
  };

  const handleMessageInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setMessageInput(val);
    if (!activeChat || instance.uiStatus !== "connected") return;

    if (!val.trim()) {
      sendPausedPresence(activeChat.jid);
      return;
    }

    isTypingRef.current = true;
    fetch(`/api/whatsapp/instances/${instance.id}/presence`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chatJid: activeChat.jid, presence: "composing" }),
    }).catch(() => {});

    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      sendPausedPresence(activeChatJidRef.current);
    }, 2000);
  };

  const startUploadWithXhr = useCallback(
    (
      tempId: string,
      file: File,
      recipient: string,
      mediaType: WhatsAppMessage["type"],
      caption: string,
      signature: string,
      localUrl: string
    ) => {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("recipient", recipient);
      formData.append("mediaType", mediaType || "document");
      formData.append("tempId", tempId);
      if (caption) formData.append("caption", caption);
      if (file.name) formData.append("fileName", file.name);

      setUploadProgressMap((prev) => ({ ...prev, [tempId]: 0 }));
      setFailedUploadIds((prev) => {
        const next = new Set(prev);
        next.delete(tempId);
        return next;
      });
      setUploadingFileSignatures((prev) => new Set(prev).add(signature));
      uploadFileMapRef.current.set(tempId, { file, recipient, mediaType, caption, signature });

      const xhr = new XMLHttpRequest();
      uploadXhrMapRef.current.set(tempId, xhr);

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
          setUploadProgressMap((prev) => ({ ...prev, [tempId]: pct }));
        }
      };

      const markFailed = (errMsg: string) => {
        uploadXhrMapRef.current.delete(tempId);
        setUploadingFileSignatures((prev) => {
          const next = new Set(prev);
          next.delete(signature);
          return next;
        });
        setFailedUploadIds((prev) => new Set(prev).add(tempId));
        setActiveChat((prev) => {
          if (!prev || prev.jid !== recipient) return prev;
          return {
            ...prev,
            messages: (prev.messages ?? []).map((m) =>
              m.id === tempId ? { ...m, status: "error" } : m
            ),
          };
        });
        onTriggerToast(errMsg);
      };

      xhr.onload = async () => {
        uploadXhrMapRef.current.delete(tempId);
        setUploadingFileSignatures((prev) => {
          const next = new Set(prev);
          next.delete(signature);
          return next;
        });

        try {
          const data = JSON.parse(xhr.responseText || "{}");
          if (xhr.status >= 200 && xhr.status < 300 && data.success && data.message) {
            const realMsg: WhatsAppMessage = data.message;
            uploadFileMapRef.current.delete(tempId);
            setUploadProgressMap((prev) => {
              const next = { ...prev };
              delete next[tempId];
              return next;
            });

            // Keep sent file's blob in browser cache under real message ID
            setCachedMediaUrls((prev) => ({ ...prev, [realMsg.id]: localUrl }));
            await saveMediaToCache(instance.id, realMsg.id, file, file.type || "application/octet-stream");

            setActiveChat((prev) => {
              if (!prev || prev.jid !== recipient) return prev;
              const withoutTemp = (prev.messages ?? []).filter((m) => m.id !== tempId);
              return {
                ...prev,
                lastMessage: realMsg.text || `[${realMsg.type || "media"}]`,
                timestamp: realMsg.timestamp,
                messages: mergeMessages(withoutTemp, realMsg),
              };
            });
            setTimeout(() => {
              fetchChats();
            }, 800);
          } else {
            markFailed(data.error || "Failed to send file");
          }
        } catch {
          markFailed("Failed to send file");
        }
      };

      xhr.onerror = () => {
        markFailed("Network error sending file");
      };

      xhr.ontimeout = () => {
        markFailed("Upload timed out");
      };

      xhr.onabort = () => {
        uploadXhrMapRef.current.delete(tempId);
        uploadFileMapRef.current.delete(tempId);
        setUploadingFileSignatures((prev) => {
          const next = new Set(prev);
          next.delete(signature);
          return next;
        });
        setUploadProgressMap((prev) => {
          const next = { ...prev };
          delete next[tempId];
          return next;
        });
        setFailedUploadIds((prev) => {
          const next = new Set(prev);
          next.delete(tempId);
          return next;
        });
        setActiveChat((prev) => {
          if (!prev || prev.jid !== recipient) return prev;
          return {
            ...prev,
            messages: (prev.messages ?? []).filter((m) => m.id !== tempId),
          };
        });
      };

      xhr.open("POST", `/api/whatsapp/instances/${instance.id}/messages`);
      xhr.send(formData);
    },
    [instance.id, onTriggerToast, fetchChats]
  );

  const handleCancelUpload = useCallback((tempId: string) => {
    const xhr = uploadXhrMapRef.current.get(tempId);
    if (xhr) {
      xhr.abort();
    }
  }, []);

  const handleDeleteFailedUpload = useCallback((tempId: string) => {
    uploadFileMapRef.current.delete(tempId);
    setFailedUploadIds((prev) => {
      const next = new Set(prev);
      next.delete(tempId);
      return next;
    });
    setUploadProgressMap((prev) => {
      const next = { ...prev };
      delete next[tempId];
      return next;
    });
    setActiveChat((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        messages: (prev.messages ?? []).filter((m) => m.id !== tempId),
      };
    });
  }, []);

  const handleRetryUpload = useCallback(
    (tempId: string) => {
      const info = uploadFileMapRef.current.get(tempId);
      if (!info) return;
      const localUrl = cachedMediaUrls[tempId] || URL.createObjectURL(info.file);
      setActiveChat((prev) => {
        if (!prev || prev.jid !== info.recipient) return prev;
        return {
          ...prev,
          messages: (prev.messages ?? []).map((m) =>
            m.id === tempId ? { ...m, status: "pending" } : m
          ),
        };
      });
      startUploadWithXhr(tempId, info.file, info.recipient, info.mediaType, info.caption, info.signature, localUrl);
    },
    [cachedMediaUrls, startUploadWithXhr]
  );

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeChat) return;
    e.target.value = "";

    const isDoc =
      !file.type.startsWith("image/") &&
      !file.type.startsWith("video/") &&
      !file.type.startsWith("audio/");
    const maxBytes = isDoc ? 100 * 1024 * 1024 : 16 * 1024 * 1024;
    if (file.size > maxBytes) {
      onTriggerToast(`File too large. Max allowed is ${isDoc ? "100MB" : "16MB"}`);
      return;
    }

    const signature = `${file.name}:${file.size}:${file.lastModified}`;
    if (uploadingFileSignatures.has(signature)) {
      onTriggerToast("This file is already uploading");
      return;
    }

    let mediaType: WhatsAppMessage["type"] = "document";
    if (file.type.startsWith("image/")) mediaType = "image";
    else if (file.type.startsWith("video/")) mediaType = "video";
    else if (file.type.startsWith("audio/")) mediaType = "audio";

    // 1. Immediately create local Blob URL and optimistic bubble without waiting for server
    const localUrl = URL.createObjectURL(file);
    const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const caption = messageInput.trim();
    setMessageInput("");

    setCachedMediaUrls((prev) => ({ ...prev, [tempId]: localUrl }));
    await saveMediaToCache(instance.id, tempId, file, file.type || "application/octet-stream");

    const optimisticMsg: WhatsAppMessage = {
      id: tempId,
      sender: "me",
      text: caption,
      timestamp: Date.now(),
      fromMe: true,
      status: "pending",
      type: mediaType,
      mediaMime: file.type || "application/octet-stream",
      fileSize: file.size,
      fileName: file.name,
      mediaStatus: "ready",
    };

    const recipientJid = activeChat.jid;
    setActiveChat((prev) => {
      if (!prev || prev.jid !== recipientJid) return prev;
      return {
        ...prev,
        messages: mergeMessages(prev.messages ?? [], optimisticMsg),
      };
    });

    requestAnimationFrame(() => {
      if (messagesContainerRef.current) {
        messagesContainerRef.current.scrollTo({
          top: messagesContainerRef.current.scrollHeight,
          behavior: "smooth",
        });
      }
    });

    // 2. Upload via XHR with real progress
    startUploadWithXhr(tempId, file, recipientJid, mediaType, caption, signature, localUrl);
  };

  // Part A: Lightbox helpers
  const lightboxMediaList = useMemo(() => {
    if (!activeChat?.messages) return [];
    return activeChat.messages.filter((m) => m.type === "image" || m.type === "video");
  }, [activeChat]);

  const lightboxIndex = lightboxMsgId ? lightboxMediaList.findIndex((m) => m.id === lightboxMsgId) : -1;
  const lightboxMsg = lightboxIndex >= 0 ? lightboxMediaList[lightboxIndex] : null;

  const openLightbox = useCallback(
    (msg: WhatsAppMessage) => {
      lightboxRestoreFocusRef.current = document.activeElement as HTMLElement | null;
      setLightboxMsgId(msg.id);
      if (
        !cachedMediaUrls[msg.id] &&
        msg.mediaStatus !== "unavailable" &&
        !unavailableMediaIds.has(msg.id) &&
        !downloadingMediaIds.has(msg.id)
      ) {
        void handleDownloadMedia(msg);
      }
    },
    [cachedMediaUrls, unavailableMediaIds, downloadingMediaIds, handleDownloadMedia]
  );

  const closeLightbox = useCallback(() => {
    setLightboxMsgId(null);
    requestAnimationFrame(() => {
      lightboxRestoreFocusRef.current?.focus();
    });
  }, []);

  const navigateLightbox = useCallback(
    (dir: -1 | 1) => {
      if (lightboxIndex < 0) return;
      const nextIdx = lightboxIndex + dir;
      if (nextIdx < 0 || nextIdx >= lightboxMediaList.length) return;
      const nextMsg = lightboxMediaList[nextIdx];
      setLightboxMsgId(nextMsg.id);
      if (
        !cachedMediaUrls[nextMsg.id] &&
        nextMsg.mediaStatus !== "unavailable" &&
        !unavailableMediaIds.has(nextMsg.id) &&
        !downloadingMediaIds.has(nextMsg.id)
      ) {
        void handleDownloadMedia(nextMsg);
      }
    },
    [lightboxIndex, lightboxMediaList, cachedMediaUrls, unavailableMediaIds, downloadingMediaIds, handleDownloadMedia]
  );

  useEffect(() => {
    if (!lightboxMsgId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeLightbox();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        navigateLightbox(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        navigateLightbox(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxMsgId, closeLightbox, navigateLightbox]);

  // Part C: Forward Picker helpers
  const openForwardPicker = useCallback((msg: WhatsAppMessage) => {
    setForwardTargetMsg(msg);
    setForwardSearch("");
    setForwardSelectedJids([]);
    setForwardStatus("idle");
    setForwardResults({});
  }, []);

  const closeForwardPicker = useCallback(() => {
    setForwardTargetMsg(null);
    setForwardSearch("");
    setForwardSelectedJids([]);
    setForwardStatus("idle");
    setForwardResults({});
  }, []);

  const toggleForwardTarget = useCallback(
    (jid: string) => {
      if (forwardStatus !== "idle") return;
      setForwardSelectedJids((prev) => {
        if (prev.includes(jid)) {
          return prev.filter((item) => item !== jid);
        }
        if (prev.length >= 5) {
          onTriggerToast("You can forward to at most 5 chats at a time");
          return prev;
        }
        return [...prev, jid];
      });
    },
    [forwardStatus, onTriggerToast]
  );

  const handleStartForward = useCallback(async () => {
    if (!forwardTargetMsg || forwardSelectedJids.length === 0) return;
    setForwardStatus("sending");
    const initialResults: Record<string, { status: "pending" | "sending" | "sent" | "failed"; error?: string }> = {};
    for (const jid of forwardSelectedJids) {
      initialResults[jid] = { status: "sending" };
    }
    setForwardResults(initialResults);

    try {
      const resp = await fetch(`/api/whatsapp/instances/${instance.id}/messages/forward`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageId: forwardTargetMsg.id,
          chatJids: forwardSelectedJids,
        }),
      });
      const data = await resp.json();
      if (data.success && Array.isArray(data.results)) {
        const nextResults: Record<string, { status: "pending" | "sending" | "sent" | "failed"; error?: string }> = {};
        for (const r of data.results as Array<{ chatJid: string; success: boolean; error?: string }>) {
          nextResults[r.chatJid] = r.success
            ? { status: "sent" }
            : { status: "failed", error: r.error || "Failed to forward" };
        }
        setForwardResults((prev) => ({ ...prev, ...nextResults }));
        setForwardStatus("done");
        setTimeout(() => {
          fetchChats();
        }, 500);
      } else {
        const errText = data.error || "Failed to forward message";
        const failedAll: Record<string, { status: "pending" | "sending" | "sent" | "failed"; error?: string }> = {};
        for (const jid of forwardSelectedJids) {
          failedAll[jid] = { status: "failed", error: errText };
        }
        setForwardResults(failedAll);
        setForwardStatus("done");
      }
    } catch (err: unknown) {
      const errText = err instanceof Error ? err.message : "Network error";
      const failedAll: Record<string, { status: "pending" | "sending" | "sent" | "failed"; error?: string }> = {};
      for (const jid of forwardSelectedJids) {
        failedAll[jid] = { status: "failed", error: errText };
      }
      setForwardResults(failedAll);
      setForwardStatus("done");
    }
  }, [forwardTargetMsg, forwardSelectedJids, instance.id, fetchChats]);

  const handleRetryForwardTarget = useCallback(
    async (chatJid: string) => {
      if (!forwardTargetMsg) return;
      setForwardResults((prev) => ({ ...prev, [chatJid]: { status: "sending" } }));
      try {
        const resp = await fetch(`/api/whatsapp/instances/${instance.id}/messages/forward`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messageId: forwardTargetMsg.id,
            chatJids: [chatJid],
          }),
        });
        const data = await resp.json();
        const r = Array.isArray(data.results) ? data.results[0] : null;
        if (data.success && r?.success) {
          setForwardResults((prev) => ({ ...prev, [chatJid]: { status: "sent" } }));
          fetchChats();
        } else {
          setForwardResults((prev) => ({
            ...prev,
            [chatJid]: { status: "failed", error: r?.error || data.error || "Failed" },
          }));
        }
      } catch (err: unknown) {
        setForwardResults((prev) => ({
          ...prev,
          [chatJid]: { status: "failed", error: err instanceof Error ? err.message : "Network error" },
        }));
      }
    },
    [forwardTargetMsg, instance.id, fetchChats]
  );

  const handleStartNewChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChatNumber.trim()) return;

    let clean = newChatNumber.replace(/\D/g, "");
    if (!clean.endsWith("@s.whatsapp.net")) {
      clean = `${clean}@s.whatsapp.net`;
    }

    const placeholderChat: WhatsAppChat = {
      jid: clean,
      name: `+${clean.replace("@s.whatsapp.net", "")}`,
      phoneNumber: `+${clean.replace("@s.whatsapp.net", "")}`,
      lastMessage: "Conversation initialized",
      timestamp: Date.now(),
      unreadCount: 0,
    };

    handleOpenChat(placeholderChat);
    setNewChatModalOpen(false);
    setNewChatNumber("");
  };

  const searchLower = chatSearch.toLowerCase();

  const isSystemJid = (jid: string) => {
    if (!jid) return true;
    if (jid === "0@s.whatsapp.net" || jid === "status@broadcast" || jid.endsWith("@broadcast") || jid.endsWith("@newsletter")) return true;
    if (!jid.endsWith("@g.us")) {
      const num = jid.split("@")[0].split(":")[0];
      if (num === "0" || (num.length < 7 && !jid.endsWith("@lid"))) return true;
    }
    return false;
  };

  const filteredChats = chats.filter((c) => {
    if (isSystemJid(c.jid)) return false;
    const nameMatch = c.name?.toLowerCase().includes(searchLower) ?? false;
    const phoneMatch = c.phoneNumber ? c.phoneNumber.includes(chatSearch) : false;
    const msgMatch = c.lastMessage?.toLowerCase().includes(searchLower) ?? false;
    return nameMatch || phoneMatch || msgMatch;
  });

  const filteredContacts = contacts.filter((c) => {
    if (isSystemJid(c.jid)) return false;
    const nameMatch = c.name?.toLowerCase().includes(searchLower) ?? false;
    const phoneMatch = c.phoneNumber ? c.phoneNumber.includes(chatSearch) : false;
    const msgMatch = c.lastMessage ? c.lastMessage.toLowerCase().includes(searchLower) : false;
    return nameMatch || phoneMatch || msgMatch;
  });

  const matchingUnopenedContacts = contacts.filter((c) => {
    if (isSystemJid(c.jid)) return false;
    if (!chatSearch.trim()) return false;
    const matches =
      (c.name?.toLowerCase().includes(searchLower) ?? false) ||
      (c.phoneNumber ? c.phoneNumber.includes(chatSearch) : false);
    const inChats = filteredChats.some(
      (fc) => fc.jid === c.jid || (c.phoneNumber && fc.phoneNumber === c.phoneNumber)
    );
    return matches && !inChats;
  });

  return (
    <div className="w-full h-full flex flex-col bg-[var(--bg-surface)] overflow-hidden rounded-[2px] relative select-none">
      {/* =========================================================
          DEVICE WINDOW TITLEBAR (Compact status & account bar)
         ========================================================= */}
      <div className="h-[46px] bg-[#28282E] text-white px-3.5 flex items-center justify-between shrink-0 shadow-xs border-b border-black/20 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
            {(instance.profileName || instance.name || "WA").substring(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex items-center gap-1.5">
            <span className="font-semibold text-xs text-white truncate">
              {instance.profileName || instance.name || "WhatsApp User"}
            </span>
            <span className="text-[10px] font-mono text-white/50 truncate hidden sm:inline">
              ({instance.name})
            </span>
            {instance.uiStatus === "connected" ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400 pl-1.5 border-l border-white/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>{instance.phoneNumber || "Active"}</span>
              </span>
            ) : instance.uiStatus === "connecting" ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[#F2C14E] pl-1.5 border-l border-white/20">
                <RefreshCw className="w-2.5 h-2.5 animate-spin text-[#F2C14E]" />
                <span>Connecting</span>
              </span>
            ) : instance.uiStatus === "scan_qr" ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[#F2C14E] pl-1.5 border-l border-white/20">
                <span className="w-1.5 h-1.5 rounded-full bg-[#F2C14E] animate-ping" />
                <span>Scan QR</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-neutral-400 pl-1.5 border-l border-white/20">
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-400" />
                <span>Offline</span>
              </span>
            )}
          </div>
        </div>

        {/* Header Actions */}
        <div className="flex items-center gap-1.5 text-white/80">
          {instance.uiStatus === "connected" && (
            <button
              onClick={() => {
                clearScrollState(instance.id);
                onDisconnect(instance.id);
              }}
              className="px-2 py-1 text-[11px] font-medium rounded-[2px] hover:bg-white/10 hover:text-rose-400 text-white/80 transition-colors cursor-pointer"
              title="Unlink Phone"
            >
              Unlink
            </button>
          )}
          <button
            onClick={() => {
              clearScrollState(instance.id);
              onDelete(instance.id, instance.name);
            }}
            className="p-1.5 hover:text-rose-400 hover:bg-white/10 rounded-[2px] text-white/70 transition-colors cursor-pointer"
            title="Delete this WhatsApp window"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          {onCloseSplit && (
            <button
              onClick={onCloseSplit}
              className="p-1.5 hover:text-white hover:bg-white/15 rounded-[2px] text-white/80 transition-colors ml-1 border-l border-white/20 pl-2 cursor-pointer"
              title="Close split pane (expand left window)"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* =========================================================
          STATE A: DISCONNECTED / QR PAIRING SCREEN (Unlinked or scan_qr)
         ========================================================= */}
      {(!isLinkedAccount || instance.uiStatus === "scan_qr") && (
        <div className="flex-1 bg-[var(--bg-surface)] flex flex-col justify-between p-6 text-center animate-pop-in overflow-y-auto">
          <div className="space-y-1 pt-4">
            <div className="w-10 h-10 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center mx-auto shadow-sm">
              <MessageSquare className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-[var(--text-main)] pt-2">Link WhatsApp Account</h3>
            <p className="text-xs text-[var(--text-muted)] max-w-xs mx-auto">
              Open WhatsApp on your phone &gt; Settings &gt; Linked Devices &gt; Link a Device.
            </p>
          </div>

          <div className="py-4 flex flex-col items-center justify-center">
            {instance.uiStatus === "scan_qr" && instance.qr ? (
              <div className="space-y-3">
                <div className="p-2 bg-white rounded-[2px] border-2 border-[#F2C14E] shadow-sm inline-block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={instance.qr}
                    alt="WhatsApp Pairing QR"
                    className="w-48 h-48 object-contain rounded-[2px]"
                  />
                </div>
                <div className="space-y-0.5">
                  <span className="text-[11px] font-semibold text-[var(--text-main)] block">
                    Point your camera at this code
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)] font-mono block">
                    Code refreshes automatically
                  </span>
                </div>
                <button
                  onClick={() => onConnect(instance.id)}
                  className="px-3 py-1 text-[11px] font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] inline-flex items-center gap-1.5 text-[var(--text-muted)]"
                >
                  <RefreshCw className="w-3 h-3" /> Refresh QR
                </button>
              </div>
            ) : instance.uiStatus === "connecting" ? (
              <div className="space-y-3">
                <div className="w-10 h-10 border-2 border-[#6B5B7B] border-t-transparent rounded-[2px] animate-spin mx-auto" />
                <p className="text-xs font-medium text-[var(--text-main)]">Connecting to WhatsApp...</p>
              </div>
            ) : (
              <div className="space-y-4 max-w-xs mx-auto">
                <div className="w-14 h-14 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center mx-auto text-[#6B5B7B]">
                  <QrCode className="w-7 h-7" />
                </div>
                <button
                  onClick={() => onConnect(instance.id)}
                  className="w-full max-w-[260px] px-6 py-2.5 text-xs font-bold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs cursor-pointer inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] mx-auto text-center"
                >
                  <QrCode className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">Connect &amp; Generate QR Code</span>
                </button>
              </div>
            )}
          </div>

          <div className="text-[10px] text-[var(--text-muted)] font-mono border-t border-[var(--border-subtle)] pt-3">
            Multi-Device Protocol • End-to-End Encrypted
          </div>
        </div>
      )}

      {/* =========================================================
          STATE B: LINKED CHATS & MESSAGES INTERFACE
         ========================================================= */}
      {isLinkedAccount && instance.uiStatus !== "scan_qr" && (
        <div className="flex-1 flex flex-col bg-[var(--bg-surface)] overflow-hidden">
          {/* SCREEN 1: CHATS LIST */}
          {!activeChat ? (
            <div className="flex-1 flex flex-col h-full animate-pop-in relative">
              {/* Connecting Status Banner */}
              {instance.uiStatus === "connecting" && (
                <div className="py-1 px-3 text-center text-[10px] text-[#6B5B7B] bg-[#6B5B7B]/10 border-b border-[#6B5B7B]/20 flex items-center justify-center gap-1.5 shrink-0">
                  <RefreshCw className="w-2.5 h-2.5 animate-spin text-[#6B5B7B]" />
                  <span>Connecting to WhatsApp...</span>
                </div>
              )}

              {/* Search Bar */}
              <div className="p-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-2" />
                  <input
                    type="text"
                    placeholder={
                      activeTab === "contacts"
                        ? "Search phone contacts by name or number..."
                        : "Search chats & phone contacts..."
                    }
                    value={chatSearch}
                    onChange={(e) => {
                      setChatSearch(e.target.value);
                      setVisibleChatCount(50);
                    }}
                    className="w-full pl-8 pr-7 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B]"
                  />
                  {chatSearch && (
                    <button
                      onClick={() => {
                        setChatSearch("");
                        setVisibleChatCount(50);
                      }}
                      className="absolute right-2 top-2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Filter Tabs */}
              <div className="px-2 py-1.5 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0 text-[10px]">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setActiveTab("chats")}
                    className={`px-2 py-0.5 rounded-[2px] font-semibold transition-colors cursor-pointer ${
                      activeTab === "chats"
                        ? "bg-[#6B5B7B] text-white"
                        : "bg-[var(--bg-elevated)] hover:bg-[var(--border-subtle)] text-[var(--text-muted)]"
                    }`}
                  >
                    Chats ({chats.length})
                  </button>
                  <button
                    onClick={() => setActiveTab("contacts")}
                    className={`px-2 py-0.5 rounded-[2px] font-semibold transition-colors cursor-pointer flex items-center gap-1 ${
                      activeTab === "contacts"
                        ? "bg-[#6B5B7B] text-white"
                        : "bg-[var(--bg-elevated)] hover:bg-[var(--border-subtle)] text-[var(--text-muted)]"
                    }`}
                  >
                    <span>Contacts</span>
                    {contacts.length > 0 && (
                      <span
                        className={`px-1 py-0 text-[9px] rounded-[2px] font-mono ${
                          activeTab === "contacts"
                            ? "bg-white/20 text-white"
                            : "bg-black/10 text-[var(--text-muted)]"
                        }`}
                      >
                        {contacts.length}
                      </span>
                    )}
                  </button>
                  {chats.reduce((acc, c) => acc + c.unreadCount, 0) > 0 && (
                    <span className="px-1.5 py-0.5 bg-[#F2C14E] text-[#28282E] rounded-[2px] font-bold font-mono">
                      {chats.reduce((acc, c) => acc + c.unreadCount, 0)} unread
                    </span>
                  )}
                </div>
                <button
                  onClick={handleManualRefresh}
                  className="p-1 hover:bg-[var(--bg-elevated)] rounded-[2px] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer"
                  title="Refresh chats and contacts"
                >
                  <RefreshCw className={`w-3 h-3 ${isRefreshing ? "animate-spin text-[#6B5B7B]" : ""}`} />
                </button>
              </div>

              {/* Syncing indicator while later chunks arrive */}
              {isSyncingChats && (
                <div className="py-1 px-3 text-center text-[10px] text-[#6B5B7B] bg-[#6B5B7B]/10 border-b border-[#6B5B7B]/20 flex items-center justify-center gap-1.5 shrink-0">
                  <RefreshCw className="w-2.5 h-2.5 animate-spin text-[#6B5B7B]" />
                  <span>Syncing chats...</span>
                </div>
              )}

              {/* Main Feed: either SETUP SCREEN, CONTACTS list or CHATS list */}
              {isSettingUp ? (
                <div className="flex-1 flex items-center justify-center p-8 text-center bg-[var(--bg-surface)]">
                  {setupTimedOut ? (
                    <div className="space-y-3">
                      <p className="text-xs font-semibold text-[var(--text-main)]">Still waiting for WhatsApp</p>
                      <p className="text-[11px] text-[var(--text-muted)] max-w-xs mx-auto leading-relaxed">
                        WhatsApp has not sent your chat list yet ({formatSetupElapsed(setupElapsedSec)}).
                      </p>
                      <button
                        type="button"
                        onClick={handleRetrySetupConnect}
                        disabled={isRetryingSetup}
                        className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isRetryingSetup ? "animate-spin" : ""}`} />
                        <span>{isRetryingSetup ? "Retrying..." : "Retry"}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="w-10 h-10 border-2 border-[#6B5B7B] border-t-transparent rounded-[2px] animate-spin mx-auto" />
                      <p className="text-xs font-semibold text-[var(--text-main)]">Setting up your chats...</p>
                      <p className="text-[11px] text-[var(--text-muted)] max-w-xs mx-auto leading-relaxed">
                        Syncing your chats from WhatsApp. If you have many chats this can take up to 5 minutes. Please be patient and keep WhatsApp open on your phone.
                      </p>
                      <p className="text-[11px] font-mono text-[var(--text-muted)]">
                        {formatSetupElapsed(setupElapsedSec)}
                      </p>
                    </div>
                  )}
                </div>
              ) : activeTab === "contacts" ? (
                /* VIEW A: CONTACTS DIRECTORY */
                <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                  {filteredContacts.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[var(--text-muted)] space-y-3">
                      <div className="w-12 h-12 rounded-[2px] bg-[#6B5B7B]/10 text-[#6B5B7B] flex items-center justify-center mx-auto shadow-xs">
                        <Users className="w-6 h-6" />
                      </div>
                      <div className="space-y-1">
                        <p className="font-bold text-sm text-[var(--text-main)]">
                          {chatSearch ? "No contacts match search" : "No synced contacts yet"}
                        </p>
                        <p className="text-[11px] max-w-[240px] mx-auto text-[var(--text-muted)] leading-relaxed">
                          {chatSearch
                            ? "Try searching by another name or phone number."
                            : "Contacts will automatically appear here as WhatsApp finishes syncing in the background."}
                        </p>
                      </div>
                      <button
                        onClick={handleManualRefresh}
                        className="px-3 py-1.5 rounded-[2px] bg-[var(--bg-elevated)] hover:bg-[var(--border-subtle)] text-[var(--text-main)] border border-[var(--border-subtle)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-[#6B5B7B]" : ""}`} />
                        <span>Refresh Contacts</span>
                      </button>
                    </div>
                  ) : (
                    filteredContacts.map((contact) => {
                      const isSyncing = syncingContactJid === contact.jid;
                      const hasActiveChat = contact.hasChat || chats.some((c) => c.jid === contact.jid);
                      return (
                        <div
                          key={contact.jid}
                          onClick={() => handleSelectContact(contact)}
                          className="p-3 hover:bg-[var(--bg-elevated)]/60 cursor-pointer flex items-center gap-3 transition-colors duration-100 group"
                        >
                          <WhatsAppAvatar
                            accountId={instance.id}
                            jid={contact.jid}
                            name={contact.name}
                            className="w-10 h-10 text-xs"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-xs text-[var(--text-main)] truncate">
                                {contact.name}
                              </span>
                              {isSyncing ? (
                                <RefreshCw className="w-3.5 h-3.5 text-[#6B5B7B] animate-spin shrink-0" />
                              ) : hasActiveChat ? (
                                <span className="px-1.5 py-0.5 rounded-[2px] bg-[#6B5B7B]/10 text-[#6B5B7B] text-[9px] font-semibold border border-[#6B5B7B]/20 shrink-0">
                                  Active Chat
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-[9px] font-bold shadow-xs shrink-0 inline-flex items-center gap-0.5">
                                  <Plus className="w-2.5 h-2.5 stroke-[2.5]" />
                                  <span>Sync</span>
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between mt-0.5">
                              <span className="text-[11px] text-[var(--text-muted)] font-mono truncate">
                                {contact.phoneNumber && !contact.phoneNumber.includes("@lid") ? contact.phoneNumber : (contact.isGroup ? "Group" : "")}
                              </span>
                              {contact.lastMessage && (
                                <span className="text-[10px] text-[var(--text-muted)] truncate max-w-[140px] ml-1">
                                  {contact.lastMessage}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              ) : (
                /* VIEW B: ACTIVE CHATS LIST */
                <div
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    if (el.scrollHeight - el.scrollTop - el.clientHeight < 200) {
                      setVisibleChatCount((prev) => Math.min(filteredChats.length, prev + 50));
                    }
                  }}
                  className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]"
                >
                  {filteredChats.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[var(--text-muted)] space-y-3">
                      <div className="w-12 h-12 rounded-[2px] bg-[#6B5B7B]/10 text-[#6B5B7B] flex items-center justify-center mx-auto shadow-xs">
                        <Users className="w-6 h-6" />
                      </div>
                      <div className="space-y-1">
                        <p className="font-bold text-sm text-[var(--text-main)]">Selective Sync Active</p>
                        <p className="text-[11px] max-w-[260px] mx-auto text-[var(--text-muted)] leading-relaxed">
                          Your phone history is kept lean to prevent slow downloads. Search contacts above or pick a contact from the Contacts tab to sync and view their previous messages.
                        </p>
                      </div>
                      <div className="pt-2 flex items-center justify-center gap-2">
                        <button
                          onClick={() => setActiveTab("contacts")}
                          className="px-3.5 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>Browse Contacts ({contacts.length})</span>
                        </button>
                        <button
                          onClick={() => setNewChatModalOpen(true)}
                          className="px-3 py-1.5 rounded-[2px] bg-[var(--bg-elevated)] hover:bg-[var(--border-subtle)] text-[var(--text-main)] border border-[var(--border-subtle)] text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>New Chat</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    filteredChats.slice(0, visibleChatCount).map((chat) => {
                      const displayName = formatDisplayName(chat.name, chat.jid, chat.phoneNumber);
                      const isPinned = chat.pinned && chat.pinned > 0;
                      return (
                        <div
                          key={chat.jid}
                          onClick={() => handleOpenChat(chat)}
                          className="p-3 hover:bg-[var(--bg-elevated)]/60 cursor-pointer flex items-center gap-3 transition-colors duration-100 group relative"
                        >
                          <WhatsAppAvatar
                            accountId={instance.id}
                            jid={chat.jid}
                            name={displayName}
                            className="w-10 h-10 text-xs"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-semibold text-xs text-[var(--text-main)] truncate">
                                  {displayName}
                                </span>
                                {isPinned ? (
                                  <Pin className="w-2.5 h-2.5 text-[#6B5B7B] shrink-0" />
                                ) : null}
                              </div>
                              <div className="flex items-center gap-1 ml-1 shrink-0">
                                {chat.timestamp ? (
                                  <span className="text-[10px] text-[var(--text-muted)] font-mono">
                                    {new Date(chat.timestamp).toLocaleTimeString([], {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}
                                  </span>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={(e) => handleRemoveChatFromActive(e, chat.jid)}
                                  className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-[var(--border-subtle)] rounded-[2px] text-[var(--text-muted)] hover:text-rose-400 transition-opacity"
                                  title="Remove from active chats view"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                            <div className="flex items-center justify-between mt-0.5">
                              <p className="text-[11px] text-[var(--text-muted)] truncate max-w-[220px]">
                                {chat.lastMessage}
                              </p>
                              {chat.unreadCount > 0 && (
                                <span className="w-4 h-4 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-[10px] font-bold font-mono flex items-center justify-center shrink-0 shadow-xs">
                                  {chat.unreadCount}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}

                  {/* If user is searching and contacts match that aren't yet active in chats */}
                  {matchingUnopenedContacts.length > 0 && (
                    <div className="pt-2">
                      <div className="px-3 py-1.5 bg-[var(--bg-elevated)] border-y border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider flex items-center justify-between">
                        <span>Contacts from Phone ({matchingUnopenedContacts.length})</span>
                        <span className="text-[9px] text-[#6B5B7B] font-semibold">Click to sync &amp; open</span>
                      </div>
                      {matchingUnopenedContacts.map((contact) => {
                        const isSyncing = syncingContactJid === contact.jid;
                        return (
                          <div
                            key={contact.jid}
                            onClick={() => handleSelectContact(contact)}
                            className="p-3 hover:bg-[var(--bg-elevated)]/60 cursor-pointer flex items-center gap-3 transition-colors duration-100"
                          >
                            <div className="w-9 h-9 rounded-[2px] bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)] flex items-center justify-center font-bold text-xs shrink-0">
                              {getInitials(contact.name)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-xs text-[var(--text-main)] truncate">
                                  {contact.name}
                                </span>
                                {isSyncing ? (
                                  <RefreshCw className="w-3.5 h-3.5 text-[#6B5B7B] animate-spin shrink-0" />
                                ) : (
                                  <span className="px-2 py-0.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-[9px] font-bold shadow-xs shrink-0 flex items-center gap-0.5">
                                    <Plus className="w-2.5 h-2.5 stroke-[2.5]" />
                                    <span>Sync</span>
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] text-[var(--text-muted)] font-mono block truncate mt-0.5">
                                {contact.phoneNumber && !contact.phoneNumber.includes("@lid") ? contact.phoneNumber : (contact.isGroup ? "Group" : "")}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Floating Action Button (FAB) */}
              <button
                onClick={() => setNewChatModalOpen(true)}
                className="absolute bottom-4 right-4 w-11 h-11 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xl flex items-center justify-center cursor-pointer transition-transform hover:scale-105 active:scale-95 z-10"
                title="Start a new chat with any number"
              >
                <Plus className="w-5 h-5 stroke-[2.5]" />
              </button>
            </div>
          ) : (
            /* SCREEN 2: ACTIVE CONVERSATION */
            <div className="flex-1 flex flex-col h-full animate-pop-in">
              {/* Conversation Top Header: Clean, distinct elevated surface */}
              {(() => {
                const activeDisplayName = formatDisplayName(
                  activeChat.name,
                  activeChat.jid,
                  activeChat.phoneNumber
                );
                return (
                  <div className="h-[46px] bg-[var(--bg-elevated)] text-[var(--text-main)] px-3.5 flex items-center justify-between shrink-0 shadow-xs border-b border-[var(--border-subtle)] text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        onClick={handleBackToChats}
                        className="p-1.5 hover:bg-[var(--bg-surface)] rounded-[2px] text-[var(--text-main)] transition-colors cursor-pointer"
                        title="Back to all chats"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>

                      <WhatsAppAvatar
                        accountId={instance.id}
                        jid={activeChat.jid}
                        name={activeDisplayName}
                        size="image"
                        className="w-7 h-7 text-xs"
                      />

                      <div className="min-w-0">
                        <div className="font-bold text-xs text-[var(--text-main)] truncate max-w-[200px] sm:max-w-md">
                          {activeDisplayName}
                        </div>
                        {isContactTyping ? (
                          <div className="text-[10px] text-[#6B5B7B] font-medium animate-pulse">
                            typing...
                          </div>
                        ) : activeChat.phoneNumber && !activeChat.phoneNumber.includes("@lid") && activeChat.phoneNumber !== "Group" ? (
                          <div className="text-[10px] text-[var(--text-muted)] font-mono mt-0.5 truncate">
                            {activeChat.phoneNumber.startsWith("+") ? activeChat.phoneNumber : `+${activeChat.phoneNumber}`}
                          </div>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 text-[var(--text-muted)]">
                      <button
                        type="button"
                        disabled
                        className="p-1.5 opacity-40 cursor-not-allowed rounded-[2px] transition-colors"
                        title="Video calls are not supported on WhatsApp Web multi-device"
                      >
                        <Video className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled
                        className="p-1.5 opacity-40 cursor-not-allowed rounded-[2px] transition-colors"
                        title="Voice calls are not supported on WhatsApp Web multi-device"
                      >
                        <Phone className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        className="p-1.5 hover:bg-[var(--bg-elevated)] hover:text-[#6B5B7B] rounded-[2px] transition-colors cursor-pointer"
                        title="More Options"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Connecting Status Banner */}
              {instance.uiStatus === "connecting" && (
                <div className="py-1 px-3 text-center text-[10px] text-[#6B5B7B] bg-[#6B5B7B]/10 border-b border-[#6B5B7B]/20 flex items-center justify-center gap-1.5 shrink-0">
                  <RefreshCw className="w-2.5 h-2.5 animate-spin text-[#6B5B7B]" />
                  <span>Connecting to WhatsApp...</span>
                </div>
              )}

              {/* Sync Status Banner */}
              {syncStatus === "syncing" && (
                <div className="py-1 px-3 text-center text-[10px] text-[#6B5B7B] bg-[#6B5B7B]/10 border-b border-[#6B5B7B]/20 flex items-center justify-center gap-1.5 shrink-0">
                  <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                  <span>Syncing older messages from phone...</span>
                </div>
              )}
              {syncStatus === "timeout" && (
                <div className="py-1 px-3 text-center text-[10px] text-amber-600 dark:text-amber-400 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-center gap-2 shrink-0">
                  <span>Couldn&apos;t load older messages, phone may be offline.</span>
                  <button onClick={handleRetrySync} className="underline font-semibold cursor-pointer hover:opacity-80">
                    Retry
                  </button>
                </div>
              )}

              {/* Messages Feed Container */}
              <div className="flex-1 relative overflow-hidden flex flex-col">
                <div
                  ref={messagesContainerRef}
                  onScroll={handleMessagesScroll}
                  style={{ visibility: isPositionRestored ? "visible" : "hidden" }}
                  className="flex-1 overflow-y-auto p-3 space-y-2 bg-[var(--bg-elevated)]/70 relative"
                >
                {isLoadingOlder && (
                  <div className="text-center py-1">
                    <span className="px-2 py-0.5 text-[9px] font-mono text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] inline-flex items-center gap-1">
                      <RefreshCw className="w-2.5 h-2.5 animate-spin" /> Loading older...
                    </span>
                  </div>
                )}

                {(activeChat.historyComplete || sessionCompleteJids.has(activeChat.jid)) && (
                  <div className="text-center my-1">
                    <span className="text-[10px] text-[var(--text-muted)] font-mono">
                      Start of conversation
                    </span>
                  </div>
                )}

                <div className="text-center my-1">
                  <span className="px-2 py-0.5 text-[9px] font-mono uppercase bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[2px] shadow-2xs">
                    MESSAGES
                  </span>
                </div>

                {isLoadingMessages ? (
                  <div className="text-center py-8">
                    <span className="px-2.5 py-1 text-[10px] font-mono text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] inline-flex items-center gap-1.5 shadow-2xs">
                      <RefreshCw className="w-3 h-3 animate-spin text-[#6B5B7B]" /> Loading messages...
                    </span>
                  </div>
                ) : renderedMessages.length === 0 ? (
                  <div className="p-4 rounded-[2px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-center text-xs text-[var(--text-muted)] max-w-xs mx-auto my-8">
                    This is the beginning of your chat with <strong>{activeChat.name}</strong>. Send a message below!
                  </div>
                ) : (
                  renderedMessages.map((msg) => {
                    const isMe = msg.fromMe;
                    if (msg.type === "system") {
                      return (
                        <div key={msg.id} data-msg-id={msg.id} className="text-center my-1.5">
                          <span className="px-2.5 py-1 text-[10px] font-medium text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xs inline-block">
                            {msg.text}
                          </span>
                        </div>
                      );
                    }

                    const isMediaMsg =
                      msg.type === "image" ||
                      msg.type === "video" ||
                      msg.type === "audio" ||
                      msg.type === "document" ||
                      msg.type === "sticker";
                    const uploadPct = uploadProgressMap[msg.id];
                    const isUploading = uploadPct !== undefined && !failedUploadIds.has(msg.id) && msg.status === "pending";
                    const isUploadFailed = failedUploadIds.has(msg.id) || msg.status === "error";

                    return (
                      <div
                        key={msg.id}
                        data-msg-id={msg.id}
                        className={`flex flex-col ${isMe ? "items-end" : "items-start"} group/msg`}
                      >
                        <div className={`flex items-center gap-1.5 max-w-[92%] ${isMe ? "flex-row-reverse" : "flex-row"}`}>
                          <div
                            className={`px-3 py-1.5 rounded-[2px] text-xs max-w-full shadow-xs break-words ${
                              isMe
                                ? "bg-[#6B5B7B] text-white"
                                : "bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-main)]"
                            }`}
                          >
                            {msg.isForwarded && (
                              <div className="flex items-center gap-1 text-[9px] italic opacity-75 mb-0.5">
                                <Forward className="w-2.5 h-2.5" />
                                <span>Forwarded</span>
                              </div>
                            )}
                            {msg.status === "deleted" ? (
                              <p className="italic text-[11px] opacity-75">This message was deleted</p>
                            ) : (
                              <>
                                {/* Media rendering (Requirements 3 & 5) */}
                                {(() => {
                                  if (!isMediaMsg) return null;

                                  const cachedUrl = cachedMediaUrls[msg.id];
                                  const isDownloading = downloadingMediaIds.has(msg.id);
                                  const dlPct = downloadProgress[msg.id];
                                  const isUnavailable =
                                    msg.mediaStatus === "unavailable" || unavailableMediaIds.has(msg.id);

                                  if (cachedUrl) {
                                    return (
                                      <div className="mb-1 rounded-[2px] overflow-hidden relative">
                                        {msg.type === "image" ? (
                                          /* eslint-disable-next-line @next/next/no-img-element */
                                          <img
                                            src={cachedUrl}
                                            alt={msg.text || "Image"}
                                            className="max-h-60 rounded-[2px] object-cover cursor-pointer hover:opacity-95 transition-opacity"
                                            onClick={() => openLightbox(msg)}
                                          />
                                        ) : msg.type === "video" ? (
                                          <div
                                            onClick={() => openLightbox(msg)}
                                            className="relative cursor-pointer group/vid rounded-[2px] overflow-hidden bg-black/40"
                                            title="Click to view video"
                                          >
                                            <video
                                              src={cachedUrl}
                                              muted
                                              playsInline
                                              preload="metadata"
                                              className="max-h-60 rounded-[2px] pointer-events-none"
                                            />
                                            <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover/vid:bg-black/30 transition-colors">
                                              <div className="w-9 h-9 rounded-[2px] bg-[#28282E]/85 text-[#F2C14E] border border-white/20 flex items-center justify-center shadow-sm">
                                                <span className="ml-0.5 text-xs">▶</span>
                                              </div>
                                            </div>
                                          </div>
                                        ) : msg.type === "audio" ? (
                                          <audio
                                            src={cachedUrl}
                                            controls
                                            className="w-full max-w-xs h-8"
                                          />
                                        ) : msg.type === "sticker" ? (
                                          /* eslint-disable-next-line @next/next/no-img-element */
                                          <img
                                            src={cachedUrl}
                                            alt="Sticker"
                                            className="w-28 h-28 object-contain"
                                          />
                                        ) : (
                                          <div
                                            className={`flex items-center justify-between gap-2 p-2 rounded-[2px] text-xs font-medium border ${
                                              isMe
                                                ? "bg-white/10 border-white/20 text-white"
                                                : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-main)]"
                                            }`}
                                          >
                                            <div className="flex items-center gap-1.5 truncate">
                                              <FileText className="w-4 h-4 shrink-0 text-[#F2C14E]" />
                                              <span className="truncate">{msg.fileName || "Document"}</span>
                                              {msg.fileSize && (
                                                <span className="text-[10px] opacity-75 shrink-0">
                                                  ({formatBytes(msg.fileSize)})
                                                </span>
                                              )}
                                            </div>
                                            {!isUploading && !isUploadFailed && (
                                              <button
                                                type="button"
                                                onClick={() => handleSaveMediaToComputer(msg)}
                                                className="px-2 py-1 rounded-[2px] bg-[#F2C14E] text-[#28282E] hover:bg-[#DFAC37] font-semibold text-[11px] shrink-0 transition-colors cursor-pointer"
                                              >
                                                Save
                                              </button>
                                            )}
                                          </div>
                                        )}

                                        {/* Upload Progress Overlay (Part D) */}
                                        {isUploading && (
                                          <div className="mt-1 p-1.5 rounded-[2px] bg-black/40 border border-white/15 text-white flex items-center justify-between gap-2 text-[10px]">
                                            <div className="flex-1 min-w-0">
                                              <div className="flex items-center justify-between mb-1">
                                                <span className="font-medium">Uploading...</span>
                                                <span className="font-mono">{uploadPct}%</span>
                                              </div>
                                              <div className="w-full h-1 bg-white/20 rounded-[2px] overflow-hidden">
                                                <div
                                                  className="h-full bg-[#F2C14E] transition-all duration-150"
                                                  style={{ width: `${uploadPct}%` }}
                                                />
                                              </div>
                                            </div>
                                            <button
                                              type="button"
                                              onClick={() => handleCancelUpload(msg.id)}
                                              className="px-1.5 py-0.5 rounded-[2px] bg-white/15 hover:bg-rose-500/80 text-white text-[10px] font-medium cursor-pointer shrink-0 transition-colors"
                                            >
                                              Cancel
                                            </button>
                                          </div>
                                        )}

                                        {/* Upload Failed Controls (Part D) */}
                                        {isUploadFailed && (
                                          <div className="mt-1 p-1.5 rounded-[2px] bg-rose-950/70 border border-rose-400/40 text-white flex items-center justify-between gap-2 text-[10px]">
                                            <div className="flex items-center gap-1 text-rose-200">
                                              <AlertCircle className="w-3 h-3 shrink-0" />
                                              <span>Failed to send</span>
                                            </div>
                                            <div className="flex items-center gap-1 shrink-0">
                                              <button
                                                type="button"
                                                onClick={() => handleRetryUpload(msg.id)}
                                                className="px-1.5 py-0.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] hover:bg-[#DFAC37] font-semibold cursor-pointer"
                                              >
                                                Retry
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleDeleteFailedUpload(msg.id)}
                                                className="px-1.5 py-0.5 rounded-[2px] bg-white/15 hover:bg-rose-500/80 text-white cursor-pointer"
                                              >
                                                Delete
                                              </button>
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  }

                                  if (isUnavailable) {
                                    return (
                                      <div
                                        className={`mb-1 p-2 rounded-[2px] flex items-center justify-between gap-2 text-xs border ${
                                          isMe
                                            ? "bg-black/20 border-white/20 text-white"
                                            : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)]"
                                        }`}
                                      >
                                        <div className="flex items-center gap-1.5 text-[11px]">
                                          <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                                          <span>No longer available</span>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => handleDownloadMedia(msg, true)}
                                          disabled={isDownloading}
                                          className="px-2 py-0.5 rounded-[2px] text-[10px] font-medium border border-current/30 hover:bg-white/10 transition-colors flex items-center gap-1 cursor-pointer"
                                        >
                                          {isDownloading ? (
                                            <Loader2 className="w-3 h-3 animate-spin" />
                                          ) : (
                                            <RefreshCw className="w-3 h-3" />
                                          )}
                                          <span>Retry</span>
                                        </button>
                                      </div>
                                    );
                                  }

                                  if (msg.type === "image" || msg.type === "video") {
                                    return (
                                      <div
                                        onClick={() => openLightbox(msg)}
                                        className="relative mb-1 rounded-[2px] overflow-hidden w-56 h-36 bg-black/30 flex items-center justify-center cursor-pointer"
                                      >
                                        {msg.thumbnail ? (
                                          /* eslint-disable-next-line @next/next/no-img-element */
                                          <img
                                            src={msg.thumbnail}
                                            alt="Thumbnail"
                                            className="absolute inset-0 w-full h-full object-cover filter blur-[2px] scale-105 opacity-60"
                                          />
                                        ) : (
                                          <div className="absolute inset-0 bg-gradient-to-br from-black/40 to-black/70" />
                                        )}
                                        <div className="relative z-10 flex flex-col items-center gap-1.5 p-2">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openLightbox(msg);
                                            }}
                                            disabled={isDownloading}
                                            className="px-2.5 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] hover:bg-[#DFAC37] active:scale-98 text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                                          >
                                            {isDownloading ? (
                                              <>
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                <span>
                                                  {dlPct && dlPct > 0 ? `Downloading ${dlPct}%` : "Downloading..."}
                                                </span>
                                              </>
                                            ) : (
                                              <>
                                                <Download className="w-3.5 h-3.5" />
                                                <span>
                                                  Download {msg.fileSize ? formatBytes(msg.fileSize) : ""}
                                                </span>
                                              </>
                                            )}
                                          </button>
                                          {msg.type === "video" && msg.duration ? (
                                            <span className="text-[10px] font-mono px-1 py-0.5 rounded-[2px] bg-black/60 text-white">
                                              {formatDuration(msg.duration)}
                                            </span>
                                          ) : null}
                                        </div>
                                      </div>
                                    );
                                  }

                                  if (msg.type === "document") {
                                    return (
                                      <div
                                        className={`mb-1 p-2 rounded-[2px] flex items-center justify-between gap-2 text-xs border ${
                                          isMe
                                            ? "bg-white/10 border-white/20 text-white"
                                            : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-main)]"
                                        }`}
                                      >
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <FileText className="w-4 h-4 shrink-0 text-[#F2C14E]" />
                                          <div className="truncate text-left">
                                            <div className="truncate font-medium">{msg.fileName || "Document"}</div>
                                            {msg.fileSize && (
                                              <div className="text-[10px] opacity-75">
                                                {formatBytes(msg.fileSize)}
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => handleDownloadMedia(msg)}
                                          disabled={isDownloading}
                                          className="px-2.5 py-1 rounded-[2px] bg-[#F2C14E] text-[#28282E] hover:bg-[#DFAC37] active:scale-98 text-xs font-semibold shrink-0 transition-all flex items-center gap-1 cursor-pointer"
                                        >
                                          {isDownloading ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                          ) : (
                                            <Download className="w-3.5 h-3.5" />
                                          )}
                                          <span>{isDownloading && dlPct && dlPct > 0 ? `${dlPct}%` : "Download"}</span>
                                        </button>
                                      </div>
                                    );
                                  }

                                if (msg.type === "audio") {
                                  return (
                                    <div
                                      className={`mb-1 p-2 rounded-[2px] flex items-center justify-between gap-2 text-xs border ${
                                        isMe
                                          ? "bg-white/10 border-white/20 text-white"
                                          : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-main)]"
                                      }`}
                                    >
                                      <div className="flex items-center gap-2">
                                        <Volume2 className="w-4 h-4 shrink-0 text-[#F2C14E]" />
                                        <div className="text-left">
                                          <div className="font-medium text-xs">Audio message</div>
                                          <div className="text-[10px] opacity-75 flex items-center gap-1 font-mono">
                                            {msg.duration && <span>{formatDuration(msg.duration)}</span>}
                                            {msg.fileSize && <span>({formatBytes(msg.fileSize)})</span>}
                                          </div>
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => handleDownloadMedia(msg)}
                                        disabled={isDownloading}
                                        className="px-2.5 py-1 rounded-[2px] bg-[#F2C14E] text-[#28282E] hover:bg-[#DFAC37] active:scale-98 text-xs font-semibold shrink-0 transition-all flex items-center gap-1 cursor-pointer"
                                      >
                                        {isDownloading ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <Download className="w-3.5 h-3.5" />
                                        )}
                                        <span>Download</span>
                                      </button>
                                    </div>
                                  );
                                }

                                if (msg.type === "sticker") {
                                  return (
                                    <div
                                      className={`mb-1 p-2 rounded-[2px] flex items-center gap-2 text-xs border ${
                                        isMe
                                          ? "bg-white/10 border-white/20 text-white"
                                          : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-main)]"
                                      }`}
                                    >
                                      <Smile className="w-4 h-4 shrink-0 text-[#F2C14E]" />
                                      <button
                                        type="button"
                                        onClick={() => handleDownloadMedia(msg)}
                                        disabled={isDownloading}
                                        className="px-2.5 py-1 rounded-[2px] bg-[#F2C14E] text-[#28282E] hover:bg-[#DFAC37] active:scale-98 text-xs font-semibold transition-all flex items-center gap-1 cursor-pointer"
                                      >
                                        {isDownloading ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <Download className="w-3.5 h-3.5" />
                                        )}
                                        <span>Download Sticker {msg.fileSize ? `(${formatBytes(msg.fileSize)})` : ""}</span>
                                      </button>
                                    </div>
                                  );
                                }

                                return null;
                              })()}

                              {msg.type === "unsupported" ? (
                                <p className="italic text-[11px] opacity-80">Unsupported message</p>
                              ) : msg.text ? (
                                <p className="leading-relaxed">{msg.text}</p>
                              ) : null}
                            </>
                          )}

                          <div
                            className={`flex items-center justify-end gap-1 text-[9px] font-mono mt-0.5 ${
                              isMe ? "text-white/70" : "text-[var(--text-muted)]"
                            }`}
                          >
                            <span>
                              {new Date(msg.timestamp).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                            {isMe && (
                              <span
                                className="inline-flex items-center ml-1"
                                title={
                                  msg.status === "read"
                                    ? "Read"
                                    : msg.status === "delivered"
                                    ? "Delivered"
                                    : msg.status === "pending"
                                    ? "Sending..."
                                    : "Sent"
                                }
                              >
                                {msg.status === "read" ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB]" />
                                ) : msg.status === "delivered" ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-white/60" />
                                ) : msg.status === "pending" ? (
                                  <Clock className="w-2.5 h-2.5 text-white/60 animate-pulse" />
                                ) : (
                                  <Check className="w-3 h-3 text-white/60" />
                                )}
                              </span>
                            )}
                          </div>
                          </div>

                          {/* Small action buttons next to media bubbles (Part B) or text bubbles (Part C) */}
                          {msg.status !== "deleted" && !isUploading && !isUploadFailed && (
                            <div className="opacity-0 group-hover/msg:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity duration-150 flex items-center gap-1 shrink-0">
                              {isMediaMsg && (
                                <button
                                  type="button"
                                  onClick={() => handleSaveMediaToComputer(msg)}
                                  disabled={downloadingMediaIds.has(msg.id)}
                                  title="Download"
                                  aria-label="Download media"
                                  className="w-6 h-6 rounded-[2px] flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[#6B5B7B] hover:border-[#6B5B7B] shadow-2xs cursor-pointer transition-colors"
                                >
                                  {downloadingMediaIds.has(msg.id) ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Download className="w-3 h-3" />
                                  )}
                                </button>
                              )}
                              {msg.type !== "unsupported" && !msg.id.startsWith("temp_") && (
                                <button
                                  type="button"
                                  onClick={() => openForwardPicker(msg)}
                                  title="Forward"
                                  aria-label="Forward message"
                                  className="w-6 h-6 rounded-[2px] flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[#6B5B7B] hover:border-[#6B5B7B] shadow-2xs cursor-pointer transition-colors"
                                >
                                  <Forward className="w-3 h-3" />
                                </button>
                              )}
                              {isMediaMsg && (
                                <button
                                  type="button"
                                  onClick={() => {}}
                                  title="Pin"
                                  aria-label="Pin media"
                                  className="w-6 h-6 rounded-[2px] flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[#6B5B7B] hover:border-[#6B5B7B] shadow-2xs cursor-pointer transition-colors"
                                >
                                  <Pin className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Reaction pills */}
                        {msg.reactions && msg.reactions.length > 0 && (
                          <div className={`flex flex-wrap gap-1 mt-1 ${isMe ? "justify-end" : "justify-start"}`}>
                            {msg.reactions.map((r, rIdx) => (
                              <span
                                key={rIdx}
                                className="px-1.5 py-0.5 rounded-[2px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10px] shadow-2xs inline-flex items-center gap-0.5 select-none"
                              >
                                {r.text}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Floating Scroll-to-bottom Button with Unseen Count Badge */}
              {showScrollBottomBtn && (
                <button
                  type="button"
                  onClick={handleScrollToBottom}
                  className="absolute bottom-4 right-4 z-20 w-9 h-9 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-md flex items-center justify-center text-[var(--text-main)] hover:text-[#6B5B7B] transition-all cursor-pointer group"
                  title="Scroll to bottom"
                  aria-label="Scroll to bottom"
                >
                  <ChevronDown className="w-5 h-5 transition-transform group-hover:translate-y-0.5" />
                  {unseenCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-[#F2C14E] text-[#28282E] text-[10px] font-bold rounded-[2px] flex items-center justify-center shadow-xs">
                      {unseenCount > 99 ? "99+" : unseenCount}
                    </span>
                  )}
                </button>
              )}
            </div>

            {/* Bottom Input Bar */}
              <form
                onSubmit={handleSendMessage}
                className="p-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-1.5 shrink-0"
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileSelect}
                  className="hidden"
                  tabIndex={-1}
                />

                <button
                  type="button"
                  disabled={instance.uiStatus !== "connected"}
                  onClick={() => fileInputRef.current?.click()}
                  className="p-1.5 text-[var(--text-muted)] hover:text-[#6B5B7B] rounded-[2px] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Attach file or photo"
                >
                  <Paperclip className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  disabled={instance.uiStatus !== "connected"}
                  className="p-1.5 text-[var(--text-muted)] hover:text-[#6B5B7B] rounded-[2px] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Smile className="w-4 h-4" />
                </button>

                <input
                  type="text"
                  placeholder={
                    instance.uiStatus === "connecting"
                      ? "Reconnecting to WhatsApp..."
                      : instance.uiStatus !== "connected"
                      ? "Disconnected from WhatsApp"
                      : "Type a message..."
                  }
                  disabled={instance.uiStatus !== "connected" || isSending}
                  value={messageInput}
                  onChange={handleMessageInputChange}
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] disabled:opacity-50 disabled:cursor-not-allowed"
                />

                {messageInput.trim() ? (
                  <button
                    type="submit"
                    disabled={isSending || instance.uiStatus !== "connected"}
                    className="p-1.5 bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] rounded-[2px] transition-transform active:scale-95 cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={instance.uiStatus !== "connected"}
                    className="p-1.5 text-[var(--text-muted)] hover:text-[#6B5B7B] rounded-[2px] disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                )}
              </form>
            </div>
          )}
        </div>
      )}

      {/* Start New Chat Modal */}
      {newChatModalOpen && (
        <div className="absolute inset-0 z-30 bg-black/60 backdrop-blur-2xs p-4 flex items-center justify-center animate-pop-in">
          <div className="w-full max-w-sm bg-[var(--bg-surface)] p-4 rounded-[2px] border border-[var(--border-subtle)] shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <span className="font-bold text-xs text-[var(--text-main)]">New WhatsApp Chat</span>
              <button
                onClick={() => setNewChatModalOpen(false)}
                className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-main)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <form onSubmit={handleStartNewChat} className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] font-medium text-[var(--text-main)]">
                  Phone Number (Country Code + Number)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 15551234567 or 919876543210"
                  value={newChatNumber}
                  onChange={(e) => setNewChatNumber(e.target.value)}
                  autoFocus
                  required
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                />
                <span className="text-[9px] text-[var(--text-muted)]">
                  Enter digits with country code, no + or spaces.
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setNewChatModalOpen(false)}
                  className="px-2.5 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1 text-xs font-semibold rounded-[2px] bg-[#F2C14E] text-[#28282E]"
                >
                  Open Chat
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PART A: Image / Video Lightbox Popup (same page) */}
      {lightboxMsg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Media preview"
          onClick={closeLightbox}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-2xs flex items-center justify-center p-4"
        >
          {/* Top-right action buttons: Forward, Download, Close */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="fixed top-4 right-4 z-50 flex items-center gap-2"
          >
            <button
              type="button"
              onClick={() => openForwardPicker(lightboxMsg)}
              title="Forward"
              aria-label="Forward media"
              className="w-9 h-9 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white border border-white/15 flex items-center justify-center shadow-md cursor-pointer transition-colors"
            >
              <Forward className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleSaveMediaToComputer(lightboxMsg)}
              disabled={downloadingMediaIds.has(lightboxMsg.id)}
              title="Download"
              aria-label="Download media"
              className="w-9 h-9 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white border border-white/15 flex items-center justify-center shadow-md cursor-pointer transition-colors"
            >
              {downloadingMediaIds.has(lightboxMsg.id) ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={closeLightbox}
              title="Close (Esc)"
              aria-label="Close preview"
              autoFocus
              className="w-9 h-9 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white border border-white/15 flex items-center justify-center shadow-md cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Left Navigation Arrow */}
          {lightboxIndex > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                navigateLightbox(-1);
              }}
              title="Previous (Left Arrow)"
              aria-label="Previous media"
              className="fixed left-4 top-1/2 -translate-y-1/2 z-50 w-10 h-10 rounded-[2px] bg-[#28282E]/90 hover:bg-[#3D3D47] text-white border border-white/15 flex items-center justify-center shadow-md cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          {/* Right Navigation Arrow */}
          {lightboxIndex >= 0 && lightboxIndex < lightboxMediaList.length - 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                navigateLightbox(1);
              }}
              title="Next (Right Arrow)"
              aria-label="Next media"
              className="fixed right-4 top-1/2 -translate-y-1/2 z-50 w-10 h-10 rounded-[2px] bg-[#28282E]/90 hover:bg-[#3D3D47] text-white border border-white/15 flex items-center justify-center shadow-md cursor-pointer transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}

          {/* Centered Media Container (fits ~80% viewport) */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex flex-col items-center justify-center max-w-[80vw] max-h-[80vh]"
          >
            {(() => {
              const cachedUrl = cachedMediaUrls[lightboxMsg.id];
              const isUnavailable =
                lightboxMsg.mediaStatus === "unavailable" || unavailableMediaIds.has(lightboxMsg.id);
              const isDownloading = downloadingMediaIds.has(lightboxMsg.id);
              const dlPct = downloadProgress[lightboxMsg.id];

              if (cachedUrl) {
                if (lightboxMsg.type === "video") {
                  return (
                    <video
                      src={cachedUrl}
                      controls
                      autoPlay
                      className="max-w-[80vw] max-h-[80vh] object-contain rounded-[2px] shadow-2xl bg-black"
                    />
                  );
                }
                return (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={cachedUrl}
                    alt={lightboxMsg.text || "Image"}
                    className="max-w-[80vw] max-h-[80vh] object-contain rounded-[2px] shadow-2xl"
                  />
                );
              }

              if (isUnavailable) {
                return (
                  <div className="p-6 rounded-[2px] bg-[#28282E] border border-white/15 text-white text-center space-y-3 shadow-xl">
                    <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" />
                    <p className="text-xs font-medium">No longer available</p>
                    <button
                      type="button"
                      onClick={() => handleDownloadMedia(lightboxMsg, true)}
                      disabled={isDownloading}
                      className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Retry</span>
                    </button>
                  </div>
                );
              }

              return (
                <div className="relative flex items-center justify-center min-w-[260px] min-h-[200px] max-w-[80vw] max-h-[80vh] rounded-[2px] overflow-hidden bg-[#1A1A1E] border border-white/15">
                  {lightboxMsg.thumbnail && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={lightboxMsg.thumbnail}
                      alt="Loading preview"
                      className="max-w-[80vw] max-h-[80vh] object-contain filter blur-[6px] opacity-60"
                    />
                  )}
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/40 text-white p-4">
                    <Loader2 className="w-7 h-7 animate-spin text-[#F2C14E]" />
                    <span className="text-xs font-mono">
                      {dlPct && dlPct > 0 ? `Downloading... ${dlPct}%` : "Downloading..."}
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* PART C: Forward Chat Picker Modal */}
      {forwardTargetMsg && (
        <div
          onClick={() => {
            if (forwardStatus !== "sending") closeForwardPicker();
          }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs p-4 flex items-center justify-center animate-pop-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[var(--bg-surface)] rounded-[2px] border border-[var(--border-subtle)] shadow-xl flex flex-col max-h-[80vh]"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)] shrink-0">
              <div className="flex items-center gap-2">
                <Forward className="w-4 h-4 text-[#6B5B7B]" />
                <span className="font-bold text-xs text-[var(--text-main)]">
                  Forward message {forwardStatus === "idle" ? `(${forwardSelectedJids.length}/5)` : ""}
                </span>
              </div>
              <button
                type="button"
                onClick={closeForwardPicker}
                className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {forwardStatus === "idle" && (
              <div className="p-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-2" />
                  <input
                    type="text"
                    placeholder="Search chats..."
                    value={forwardSearch}
                    onChange={(e) => setForwardSearch(e.target.value)}
                    autoFocus
                    className="w-full pl-8 pr-7 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B]"
                  />
                  {forwardSearch && (
                    <button
                      type="button"
                      onClick={() => setForwardSearch("")}
                      className="absolute right-2 top-2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]">
              {forwardStatus === "idle" ? (
                chats
                  .filter((c) => {
                    if (isSystemJid(c.jid)) return false;
                    if (!forwardSearch.trim()) return true;
                    const q = forwardSearch.toLowerCase();
                    const dName = formatDisplayName(c.name, c.jid, c.phoneNumber).toLowerCase();
                    return dName.includes(q) || (c.phoneNumber || "").toLowerCase().includes(q);
                  })
                  .map((c) => {
                    const checked = forwardSelectedJids.includes(c.jid);
                    const disabled = !checked && forwardSelectedJids.length >= 5;
                    const dName = formatDisplayName(c.name, c.jid, c.phoneNumber);
                    return (
                      <label
                        key={c.jid}
                        className={`px-3 py-2 flex items-center gap-3 text-xs transition-colors ${
                          disabled
                            ? "opacity-50 cursor-not-allowed"
                            : "hover:bg-[var(--bg-elevated)]/60 cursor-pointer"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabled}
                          onChange={() => toggleForwardTarget(c.jid)}
                          className="w-3.5 h-3.5 rounded-[2px] accent-[#6B5B7B] cursor-pointer"
                        />
                        <WhatsAppAvatar
                          accountId={instance.id}
                          jid={c.jid}
                          name={dName}
                          className="w-7 h-7 text-[10px]"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-[var(--text-main)] truncate">{dName}</div>
                          {c.phoneNumber && !c.phoneNumber.includes("@lid") && (
                            <div className="text-[10px] text-[var(--text-muted)] font-mono truncate">
                              {c.phoneNumber}
                            </div>
                          )}
                        </div>
                      </label>
                    );
                  })
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {forwardSelectedJids.map((jid) => {
                    const chatObj = chats.find((c) => c.jid === jid);
                    const dName = chatObj
                      ? formatDisplayName(chatObj.name, chatObj.jid, chatObj.phoneNumber)
                      : jid;
                    const resState = forwardResults[jid] || { status: "pending" };
                    return (
                      <div key={jid} className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <WhatsAppAvatar
                            accountId={instance.id}
                            jid={jid}
                            name={dName}
                            className="w-7 h-7 text-[10px]"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--text-main)] truncate">{dName}</div>
                            {resState.status === "failed" && resState.error && (
                              <div className="text-[10px] text-rose-500 truncate">{resState.error}</div>
                            )}
                          </div>
                        </div>
                        <div className="shrink-0 flex items-center gap-1.5">
                          {resState.status === "sending" && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-[#6B5B7B] font-medium">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>Sending...</span>
                            </span>
                          )}
                          {resState.status === "sent" && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-500 font-semibold">
                              <Check className="w-3.5 h-3.5" />
                              <span>Sent</span>
                            </span>
                          )}
                          {resState.status === "failed" && (
                            <button
                              type="button"
                              onClick={() => handleRetryForwardTarget(jid)}
                              className="px-2 py-0.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-[10px] font-semibold cursor-pointer"
                            >
                              Retry
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="px-4 py-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0 bg-[var(--bg-elevated)]">
              <div className="text-[11px] text-[var(--text-muted)]">
                {forwardStatus === "done" && (() => {
                  const vals = Object.values(forwardResults);
                  const sentCount = vals.filter((v) => v.status === "sent").length;
                  const failCount = vals.filter((v) => v.status === "failed").length;
                  return failCount === 0
                    ? `Sent to ${sentCount} of ${vals.length} chats`
                    : `${sentCount} sent, ${failCount} failed`;
                })()}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeForwardPicker}
                  className="px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                >
                  {forwardStatus === "done" ? "Close" : "Cancel"}
                </button>
                {forwardStatus === "idle" && (
                  <button
                    type="button"
                    disabled={forwardSelectedJids.length === 0}
                    onClick={handleStartForward}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Send ({forwardSelectedJids.length})
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
