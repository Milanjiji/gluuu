"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { MessageSquare, X } from "lucide-react";
import { getCachedAvatarUrl, invalidateAvatarCache } from "@/lib/whatsapp/avatar-cache";

export interface NotificationSettings {
  desktop: boolean;
  inSite: boolean;
}

interface InSiteToast {
  id: string;
  accountId: string;
  chatJid: string;
  title: string;
  body: string;
  count: number;
  createdAt: number;
}

interface SSEPayload {
  type: string;
  accountId: string;
  data: Record<string, unknown>;
  timestamp?: number;
}

type SSEListener = (payload: SSEPayload) => void;

interface WhatsAppContextValue {
  clientId: string;
  sseConnected: boolean;
  subscribeSSE: (eventType: string, listener: SSEListener) => () => void;
  notificationSettings: NotificationSettings;
  desktopPermission: NotificationPermission | "unsupported";
  toggleDesktopNotifications: () => Promise<void>;
  toggleInSiteNotifications: () => void;
  setActiveChatView: (accountId: string, chatJid: string | null, isAtBottom: boolean) => void;
  syncUnreadCounts: (accountId: string, totalUnreadForAccount: number) => void;
}

const WhatsAppContext = createContext<WhatsAppContextValue | null>(null);

export function useWhatsAppContext() {
  return useContext(WhatsAppContext);
}

const NOTIF_SETTINGS_KEY = "gluuu_wa_notif_settings";

function loadNotificationSettings(): NotificationSettings {
  if (typeof window === "undefined") {
    return { desktop: false, inSite: true };
  }
  try {
    const raw = localStorage.getItem(NOTIF_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<NotificationSettings>;
      const desktopGranted =
        typeof Notification !== "undefined" && Notification.permission === "granted";
      return {
        desktop: Boolean(parsed.desktop) && desktopGranted,
        inSite: parsed.inSite !== undefined ? Boolean(parsed.inSite) : true,
      };
    }
  } catch {}
  return { desktop: false, inSite: true };
}

function formatMessageBodyForNotif(msg: {
  text?: string;
  type?: string;
  fileName?: string | null;
}): string {
  if (msg.type === "image") return msg.text ? `Photo: ${msg.text}` : "Photo";
  if (msg.type === "video") return msg.text ? `Video: ${msg.text}` : "Video";
  if (msg.type === "audio") return "Voice message";
  if (msg.type === "sticker") return "Sticker";
  if (msg.type === "document") return `Document: ${msg.fileName || "File"}`;
  return msg.text || "New message";
}

function formatSafeSenderTitle(
  senderName: string | undefined,
  chatName: string | undefined,
  chatJid: string
): string {
  const candidate = chatName || senderName;
  if (
    candidate &&
    !candidate.includes("@lid") &&
    !candidate.includes("@s.whatsapp.net") &&
    candidate !== "Unknown contact"
  ) {
    return candidate;
  }
  if (chatJid.endsWith("@g.us")) return "Group Chat";
  if (chatJid.endsWith("@s.whatsapp.net")) {
    const num = chatJid.split("@")[0]?.split(":")[0] || "";
    if (num.length >= 7) return `+${num}`;
  }
  return "New WhatsApp message";
}

export function WhatsAppProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [clientId, setClientId] = useState<string>("");
  useEffect(() => {
    const t = setTimeout(() => {
      setClientId(`tab_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(
    loadNotificationSettings
  );
  const notificationSettingsRef = useRef<NotificationSettings>(notificationSettings);
  useEffect(() => {
    notificationSettingsRef.current = notificationSettings;
  }, [notificationSettings]);
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [desktopPermission, setDesktopPermission] = useState<
    NotificationPermission | "unsupported"
  >(() => {
    if (typeof window === "undefined" || typeof Notification === "undefined") {
      return "unsupported";
    }
    return Notification.permission;
  });

  const [inSiteToasts, setInSiteToasts] = useState<InSiteToast[]>([]);
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const recentBurstsRef = useRef<number[]>([]);

  // Listeners subscribed by PhoneWindow / WhatsApp page (reusing the single shared SSE)
  const sseListenersRef = useRef<Map<string, Set<SSEListener>>>(new Map());

  // Active chat view tracked for notification suppression
  const activeViewRef = useRef<{
    accountId: string | null;
    chatJid: string | null;
    isAtBottom: boolean;
  }>({ accountId: null, chatJid: null, isAtBottom: false });

  // Deduplication & initial sync suppression
  const seenMessageIdsRef = useRef<Set<string>>(new Set());
  const initialSyncUntilRef = useRef<Map<string, number>>(new Map());
  const chatNameCacheRef = useRef<Map<string, string>>(new Map());
  const unreadByAccountRef = useRef<Map<string, number>>(new Map());
  const baseTitleRef = useRef<string>("");
  const connectedAccountsRef = useRef<Set<string>>(new Set());
  const visibilityDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notifCoordChannelRef = useRef<BroadcastChannel | null>(null);

  const updateDocumentTitle = useCallback(() => {
    if (typeof document === "undefined") return;
    if (!baseTitleRef.current) {
      baseTitleRef.current = document.title.replace(/^\(\d+\)\s+/, "");
    }
    let total = 0;
    for (const c of unreadByAccountRef.current.values()) {
      total += c;
    }
    document.title = total > 0 ? `(${total}) ${baseTitleRef.current}` : baseTitleRef.current;
  }, []);

  const syncUnreadCounts = useCallback(
    (accountId: string, totalUnreadForAccount: number) => {
      unreadByAccountRef.current.set(accountId, totalUnreadForAccount);
      updateDocumentTitle();
    },
    [updateDocumentTitle]
  );

  const setActiveChatView = useCallback(
    (accountId: string, chatJid: string | null, isAtBottom: boolean) => {
      activeViewRef.current = { accountId, chatJid, isAtBottom };
    },
    []
  );

  const subscribeSSE = useCallback((eventType: string, listener: SSEListener) => {
    let set = sseListenersRef.current.get(eventType);
    if (!set) {
      set = new Set();
      sseListenersRef.current.set(eventType, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
    };
  }, []);

  const toggleDesktopNotifications = useCallback(async () => {
    if (typeof window === "undefined" || typeof Notification === "undefined") {
      setDesktopPermission("unsupported");
      return;
    }

    if (notificationSettings.desktop) {
      const next = { ...notificationSettings, desktop: false };
      setNotificationSettings(next);
      try {
        localStorage.setItem(NOTIF_SETTINGS_KEY, JSON.stringify(next));
      } catch {}
      return;
    }

    // Request permission ONLY from user click
    let perm = Notification.permission;
    if (perm === "default") {
      perm = await Notification.requestPermission();
    }
    setDesktopPermission(perm);

    const next = { ...notificationSettings, desktop: perm === "granted" };
    setNotificationSettings(next);
    try {
      localStorage.setItem(NOTIF_SETTINGS_KEY, JSON.stringify(next));
    } catch {}
  }, [notificationSettings]);

  const toggleInSiteNotifications = useCallback(() => {
    setNotificationSettings((prev) => {
      const next = { ...prev, inSite: !prev.inSite };
      try {
        localStorage.setItem(NOTIF_SETTINGS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const dismissToast = useCallback((toastId: string) => {
    const t = toastTimersRef.current.get(toastId);
    if (t) {
      clearTimeout(t);
      toastTimersRef.current.delete(toastId);
    }
    setInSiteToasts((prev) => prev.filter((item) => item.id !== toastId));
  }, []);

  const openChatFromNotification = useCallback(
    (accountId: string, chatJid: string) => {
      try {
        window.focus();
      } catch {}
      router.push(`/whatsapp?account=${encodeURIComponent(accountId)}&chat=${encodeURIComponent(chatJid)}`);
      window.dispatchEvent(
        new CustomEvent("wa:open-chat", { detail: { accountId, chatJid } })
      );
    },
    [router]
  );

  const pushInSiteNotification = useCallback(
    (accountId: string, chatJid: string, title: string, body: string) => {
      const now = Date.now();
      recentBurstsRef.current = recentBurstsRef.current.filter((ts) => now - ts <= 2000);
      recentBurstsRef.current.push(now);

      // Collapse if more than 3 messages arrive within 2 seconds
      if (recentBurstsRef.current.length > 3) {
        const collapsedId = "collapsed_burst";
        const existingTimer = toastTimersRef.current.get(collapsedId);
        if (existingTimer) clearTimeout(existingTimer);

        setInSiteToasts((prev) => {
          const existing = prev.find((t) => t.id === collapsedId);
          const newCount = existing ? existing.count + 1 : recentBurstsRef.current.length;
          const collapsedToast: InSiteToast = {
            id: collapsedId,
            accountId,
            chatJid,
            title: "WhatsApp",
            body: `${newCount} new messages`,
            count: newCount,
            createdAt: now,
          };
          const others = prev.filter((t) => t.id !== collapsedId).slice(0, 2);
          return [collapsedToast, ...others];
        });

        const t = setTimeout(() => dismissToast(collapsedId), 5000);
        toastTimersRef.current.set(collapsedId, t);
        return;
      }

      const id = `toast_${now}_${Math.random().toString(36).slice(2, 6)}`;
      const newToast: InSiteToast = {
        id,
        accountId,
        chatJid,
        title,
        body,
        count: 1,
        createdAt: now,
      };

      setInSiteToasts((prev) => [newToast, ...prev].slice(0, 3));
      const t = setTimeout(() => dismissToast(id), 5000);
      toastTimersRef.current.set(id, t);
    },
    [dismissToast]
  );

  // Coordinate across open tabs so only ONE tab shows the notification (preferring visible tab)
  const claimNotificationLeader = useCallback(async (msgId: string): Promise<boolean> => {
    const lockKey = `gluuu_wa_notif_claim_${msgId}`;
    // 1. If tab is hidden, give visible tabs a brief 80ms head start
    if (document.visibilityState !== "visible") {
      await new Promise((r) => setTimeout(r, 80));
    }

    // 2. Try Web Locks API if available
    if (typeof navigator !== "undefined" && navigator.locks && typeof navigator.locks.request === "function") {
      let claimed = false;
      await navigator.locks.request(lockKey, { ifAvailable: true }, async (lock) => {
        if (!lock) return;
        try {
          if (localStorage.getItem(lockKey)) return;
          localStorage.setItem(lockKey, clientId);
          claimed = true;
          setTimeout(() => {
            try {
              localStorage.removeItem(lockKey);
            } catch {}
          }, 15000);
        } catch {}
      });
      return claimed;
    }

    // 3. Fallback: BroadcastChannel + localStorage atomic check
    try {
      if (localStorage.getItem(lockKey)) return false;
      localStorage.setItem(lockKey, clientId);
      notifCoordChannelRef.current?.postMessage({ type: "claimed", msgId, clientId });
      setTimeout(() => {
        try {
          localStorage.removeItem(lockKey);
        } catch {}
      }, 15000);
      return true;
    } catch {
      return true;
    }
  }, [clientId]);

  // Seed initial unread counts & chat names from /api/whatsapp/instances
  useEffect(() => {
    let active = true;
    fetch("/api/whatsapp/instances")
      .then((r) => r.json())
      .then(async (data) => {
        if (!active || !data.success || !Array.isArray(data.instances)) return;
        for (const inst of data.instances as Array<{ id: string; uiStatus: string }>) {
          if (inst.uiStatus === "connected") {
            connectedAccountsRef.current.add(inst.id);
            try {
              const cRes = await fetch(`/api/whatsapp/instances/${inst.id}/chats`);
              const cData = await cRes.json();
              if (active && cData.success && Array.isArray(cData.chats)) {
                let sum = 0;
                for (const c of cData.chats as Array<{ jid: string; name: string; unreadCount?: number }>) {
                  if (c.name) chatNameCacheRef.current.set(`${inst.id}:${c.jid}`, c.name);
                  sum += c.unreadCount || 0;
                }
                unreadByAccountRef.current.set(inst.id, sum);
              }
            } catch {}
          }
        }
        if (active) updateDocumentTitle();
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [updateDocumentTitle]);

  // Report tab visibility to server (debounced) for optional "Show me as online" toggle
  useEffect(() => {
    if (!clientId) return;
    const reportVisibility = (visible: boolean, useBeacon = false) => {
      for (const accountId of connectedAccountsRef.current) {
        const url = `/api/whatsapp/instances/${encodeURIComponent(accountId)}/presence-state`;
        const body = JSON.stringify({ clientId, visible });
        if (useBeacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
          navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
        } else {
          fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body,
          }).catch(() => {});
        }
      }
    };

    const onVisibilityChange = () => {
      const visible = document.visibilityState === "visible";
      if (visibilityDebounceRef.current) clearTimeout(visibilityDebounceRef.current);
      visibilityDebounceRef.current = setTimeout(() => {
        reportVisibility(visible);
      }, 250);
    };

    const onPageHide = () => {
      reportVisibility(false, true);
    };

    // Report initial state shortly after mount
    const initTimer = setTimeout(() => {
      if (document.visibilityState === "visible") {
        reportVisibility(true);
      }
    }, 500);

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onPageHide);

    return () => {
      clearTimeout(initTimer);
      if (visibilityDebounceRef.current) clearTimeout(visibilityDebounceRef.current);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onPageHide);
    };
  }, [clientId]);

  // Single shared SSE connection at app root
  useEffect(() => {
    if (!clientId) return;
    if (typeof BroadcastChannel !== "undefined") {
      notifCoordChannelRef.current = new BroadcastChannel("gluuu_wa_notif_coord");
    }

    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let delay = 1000;

    const dispatchToListeners = (eventType: string, payload: SSEPayload) => {
      const set = sseListenersRef.current.get(eventType);
      if (set) {
        for (const fn of set) {
          try {
            fn(payload);
          } catch {}
        }
      }
    };

    const eventTypes = [
      "account:update",
      "account:delete",
      "chats:update",
      "chats:upsert",
      "contacts:update",
      "contacts:upsert",
      "message:new",
      "message:update",
      "sync:done",
      "sync:timeout",
      "presence:update",
      "forward:progress",
      "avatar:update",
    ];

    const connectSSE = () => {
      es = new EventSource(`/api/whatsapp/events?clientId=${encodeURIComponent(clientId)}`);
      es.onopen = () => {
        setSseConnected(true);
        delay = 1000;
      };
      es.onerror = () => {
        setSseConnected(false);
        es?.close();
        es = null;
        delay = Math.min(10000, delay * 1.5);
        reconnectTimer = setTimeout(connectSSE, delay);
      };

      for (const evtType of eventTypes) {
        es.addEventListener(evtType, (e: MessageEvent) => {
          try {
            const payload = JSON.parse(e.data) as SSEPayload;
            dispatchToListeners(evtType, payload);

            if (evtType === "avatar:update" && payload.accountId && payload.data?.jid) {
              void invalidateAvatarCache(payload.accountId, payload.data.jid as string);
            }

            if (evtType === "account:update" && payload.data) {
              const acc = payload.data as { id?: string; uiStatus?: string; chatsCount?: number };
              if (acc.id) {
                if (acc.uiStatus === "connected") {
                  if (!connectedAccountsRef.current.has(acc.id)) {
                    connectedAccountsRef.current.add(acc.id);
                    if (!acc.chatsCount || acc.chatsCount === 0) {
                      initialSyncUntilRef.current.set(acc.id, Date.now() + 8000);
                    }
                    if (document.visibilityState === "visible") {
                      fetch(`/api/whatsapp/instances/${encodeURIComponent(acc.id)}/presence-state`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ clientId, visible: true }),
                      }).catch(() => {});
                    }
                  }
                } else {
                  connectedAccountsRef.current.delete(acc.id);
                }
              }
            }

            if (evtType === "chats:update" && payload.accountId) {
              fetch(`/api/whatsapp/instances/${encodeURIComponent(payload.accountId)}/chats`)
                .then((r) => r.json())
                .then((d) => {
                  if (d.success && Array.isArray(d.chats)) {
                    let sum = 0;
                    for (const c of d.chats as Array<{ jid: string; name: string; unreadCount?: number }>) {
                      if (c.name) chatNameCacheRef.current.set(`${payload.accountId}:${c.jid}`, c.name);
                      sum += c.unreadCount || 0;
                    }
                    unreadByAccountRef.current.set(payload.accountId, sum);
                    updateDocumentTitle();
                  }
                })
                .catch(() => {});
            }

            if (evtType === "message:new" && payload.data?.message) {
              const msg = payload.data.message as {
                id: string;
                fromMe: boolean;
                sender?: string;
                text?: string;
                type?: string;
                fileName?: string | null;
                timestamp: number;
              };
              const chatJid = payload.data.chatJid as string;
              const isLiveNotify = Boolean(payload.data.isLiveNotify);
              const isHistorySync = Boolean(payload.data.isHistorySync);

              if (
                msg.fromMe ||
                isHistorySync ||
                !isLiveNotify ||
                seenMessageIdsRef.current.has(msg.id)
              ) {
                return;
              }

              // Ignore messages older than 60s when received
              if (Date.now() - msg.timestamp > 60_000) {
                return;
              }

              // Ignore during initial history sync after linking
              const syncUntil = initialSyncUntilRef.current.get(payload.accountId) || 0;
              if (Date.now() < syncUntil) {
                return;
              }

              seenMessageIdsRef.current.add(msg.id);
              if (seenMessageIdsRef.current.size > 1000) {
                const first = seenMessageIdsRef.current.values().next().value;
                if (first) seenMessageIdsRef.current.delete(first);
              }

              // Update unread count if user is not actively at bottom of this chat
              const isViewingExactChat =
                document.visibilityState === "visible" &&
                document.hasFocus() &&
                activeViewRef.current.accountId === payload.accountId &&
                activeViewRef.current.chatJid === chatJid &&
                activeViewRef.current.isAtBottom;

              if (isViewingExactChat) {
                return;
              }

              unreadByAccountRef.current.set(
                payload.accountId,
                (unreadByAccountRef.current.get(payload.accountId) || 0) + 1
              );
              updateDocumentTitle();

              // Coordinate across tabs so only one tab notifies
              void (async () => {
                const won = await claimNotificationLeader(msg.id);
                if (!won) return;

                let chatName = chatNameCacheRef.current.get(`${payload.accountId}:${chatJid}`);
                if (!chatName) {
                  try {
                    const cRes = await fetch(
                      `/api/whatsapp/instances/${encodeURIComponent(payload.accountId)}/chats`
                    );
                    const cData = await cRes.json();
                    if (cData.success && Array.isArray(cData.chats)) {
                      for (const c of cData.chats as Array<{ jid: string; name: string }>) {
                        if (c.name) chatNameCacheRef.current.set(`${payload.accountId}:${c.jid}`, c.name);
                      }
                      chatName = chatNameCacheRef.current.get(`${payload.accountId}:${chatJid}`);
                    }
                  } catch {}
                }

                const title = formatSafeSenderTitle(msg.sender, chatName, chatJid);
                const body = formatMessageBodyForNotif(msg);

                const isTabHiddenOrUnfocused =
                  document.visibilityState !== "visible" || !document.hasFocus();

                if (isTabHiddenOrUnfocused) {
                  if (
                    notificationSettingsRef.current.desktop &&
                    typeof Notification !== "undefined" &&
                    Notification.permission === "granted"
                  ) {
                    const cachedAvatar = await getCachedAvatarUrl(payload.accountId, chatJid, "preview").catch(
                      () => ({ url: null })
                    );
                    const notif = new Notification(title, {
                      body,
                      tag: chatJid,
                      icon: cachedAvatar.url || undefined,
                    });
                    notif.onclick = () => {
                      notif.close();
                      openChatFromNotification(payload.accountId, chatJid);
                    };
                  }
                } else if (notificationSettingsRef.current.inSite) {
                  pushInSiteNotification(payload.accountId, chatJid, title, body);
                }
              })();
            }
          } catch {}
        });
      }
    };

    connectSSE();

    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (es) es.close();
      notifCoordChannelRef.current?.close();
    };
  }, [
    clientId,
    claimNotificationLeader,
    openChatFromNotification,
    pushInSiteNotification,
    updateDocumentTitle,
  ]);

  return (
    <WhatsAppContext.Provider
      value={{
        clientId,
        sseConnected,
        subscribeSSE,
        notificationSettings,
        desktopPermission,
        toggleDesktopNotifications,
        toggleInSiteNotifications,
        setActiveChatView,
        syncUnreadCounts,
      }}
    >
      {children}

      {/* In-Site Notifications (reusing existing toast template, stacked max 3) */}
      {inSiteToasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-xs w-full pointer-events-none">
          {inSiteToasts.map((toast) => (
            <div
              key={toast.id}
              onClick={() => {
                dismissToast(toast.id);
                openChatFromNotification(toast.accountId, toast.chatJid);
              }}
              className="pointer-events-auto cursor-pointer animate-pop-in flex items-center gap-3 px-4 py-3 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white shadow-xl border border-white/10 ring-1 ring-black/20 text-xs transition-colors"
            >
              <MessageSquare className="w-4 h-4 text-[#F2C14E] shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate text-white">{toast.title}</div>
                <div className="text-[11px] text-white/80 truncate">{toast.body}</div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  dismissToast(toast.id);
                }}
                className="ml-1 text-white/60 hover:text-white cursor-pointer shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </WhatsAppContext.Provider>
  );
}
