"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Header from "@/components/header";
import PhoneWindow, { WhatsAppInstance } from "@/components/whatsapp/phone-window";
import { useWhatsAppContext } from "@/components/whatsapp/whatsapp-provider";
import {
  MessageSquare,
  Plus,
  RefreshCw,
  CheckCircle2,
  X,
  Columns2,
  Maximize2,
  QrCode,
  Settings,
  Trash2,
  AlertTriangle,
  HardDrive,
} from "lucide-react";
import { getMediaCacheUsage, clearMediaCache } from "@/lib/whatsapp/media-cache";

export default function WhatsAppManagerPage() {
  const [instances, setInstances] = useState<WhatsAppInstance[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newInstanceName, setNewInstanceName] = useState("");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Settings dropdown & purge states
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isPurgeModalOpen, setIsPurgeModalOpen] = useState(false);
  const [isPurging, setIsPurging] = useState(false);
  const [mediaUsageMB, setMediaUsageMB] = useState("0.0");
  const [isClearingMedia, setIsClearingMedia] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);

  // Split-window layout states (persisted via localStorage)
  const [splitRatio, setSplitRatio] = useState<number>(() => {
    if (typeof window !== "undefined") {
      try {
        const savedRatio = localStorage.getItem("gluuu_wa_split_ratio");
        if (savedRatio !== null) {
          const val = parseFloat(savedRatio);
          if (!isNaN(val) && val >= 20 && val <= 80) return val;
        }
      } catch {}
    }
    return 50;
  });
  const [showRightPane, setShowRightPane] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      try {
        const savedShowRight = localStorage.getItem("gluuu_wa_show_right_pane");
        if (savedShowRight !== null) return savedShowRight === "true";
      } catch {}
    }
    return true;
  });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const splitRatioRef = useRef<number>(splitRatio);

  // Sync splitRatioRef
  useEffect(() => {
    splitRatioRef.current = splitRatio;
  }, [splitRatio]);

  const updateShowRightPane = useCallback((show: boolean) => {
    setShowRightPane(show);
    try {
      localStorage.setItem("gluuu_wa_show_right_pane", String(show));
    } catch {}
  }, []);

  const updateSplitRatio = useCallback((ratio: number) => {
    setSplitRatio(ratio);
    splitRatioRef.current = ratio;
    try {
      localStorage.setItem("gluuu_wa_split_ratio", String(ratio));
    } catch {}
  }, []);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Close settings dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        setIsSettingsOpen(false);
      }
    };
    if (isSettingsOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isSettingsOpen]);

  // Track downloaded media cache usage in settings
  useEffect(() => {
    const refreshUsage = () => {
      getMediaCacheUsage()
        .then((res) => setMediaUsageMB(res.totalMB))
        .catch(() => {});
    };
    refreshUsage();
    window.addEventListener("wa:media-cache-updated", refreshUsage);
    return () => window.removeEventListener("wa:media-cache-updated", refreshUsage);
  }, []);

  const handleClearDownloadedMedia = async () => {
    setIsClearingMedia(true);
    try {
      await clearMediaCache();
      setMediaUsageMB("0.0");
      triggerToast("Downloaded media cache cleared");
    } catch {
      triggerToast("Failed to clear media cache");
    } finally {
      setIsClearingMedia(false);
    }
  };

  // Purge all data & sessions completely
  const handlePurgeAllData = async () => {
    setIsPurging(true);
    try {
      const res = await fetch("/api/whatsapp/purge", {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) {
        setIsPurgeModalOpen(false);
        triggerToast("Complete sync wiped! WhatsApp reset to clean state.");
        try {
          localStorage.removeItem("gluuu_wa_show_right_pane");
          localStorage.removeItem("gluuu_wa_split_ratio");
        } catch {}
        setShowRightPane(false);
        setSplitRatio(50);
        await fetchInstances();
      } else {
        triggerToast(data.error || "Failed to purge WhatsApp data");
      }
    } catch {
      triggerToast("Failed to purge WhatsApp data");
    } finally {
      setIsPurging(false);
    }
  };

  // Fetch all instances
  const fetchInstances = async () => {
    try {
      const res = await fetch("/api/whatsapp/instances");
      const data = await res.json();
      if (data.success && Array.isArray(data.instances)) {
        setInstances(data.instances);
      }
    } catch (e: unknown) {
      console.error("Failed to load instances:", e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchInstances();
  }, []);

  const waCtx = useWhatsAppContext();
  const sseConnected = waCtx?.sseConnected ?? false;

  // Reuse single shared SSE connection from root WhatsAppProvider
  useEffect(() => {
    if (!waCtx) return;
    const unsubUpdate = waCtx.subscribeSSE("account:update", (payload) => {
      const updatedAcc = payload.data as unknown as WhatsAppInstance | undefined;
      if (!updatedAcc?.id) return;
      setInstances((prev) => {
        const idx = prev.findIndex((i) => i.id === updatedAcc.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...updatedAcc };
          return next;
        }
        return [...prev, updatedAcc];
      });
    });

    const unsubDelete = waCtx.subscribeSSE("account:delete", (payload) => {
      const deletedId = (payload.data as { id?: string } | undefined)?.id;
      if (deletedId) {
        setInstances((prev) => prev.filter((i) => i.id !== deletedId));
      }
    });

    return () => {
      unsubUpdate();
      unsubDelete();
    };
  }, [waCtx]);

  const handleToggleShowOnline = async (instanceId: string, nextValue: boolean) => {
    setInstances((prev) =>
      prev.map((i) => (i.id === instanceId ? { ...i, showOnline: nextValue } : i))
    );
    try {
      const res = await fetch(`/api/whatsapp/instances/${encodeURIComponent(instanceId)}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ showOnline: nextValue }),
      });
      const data = await res.json();
      if (!data.success) {
        setInstances((prev) =>
          prev.map((i) => (i.id === instanceId ? { ...i, showOnline: !nextValue } : i))
        );
        triggerToast(data.error || "Failed to update online visibility setting");
      }
    } catch {
      setInstances((prev) =>
        prev.map((i) => (i.id === instanceId ? { ...i, showOnline: !nextValue } : i))
      );
      triggerToast("Failed to update online visibility setting");
    }
  };

  // Draggable splitter physics
  const startDragging = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const relativeX = e.clientX - rect.left;
      const newRatio = (relativeX / rect.width) * 100;
      // Clamp between 20% and 80% so both windows remain comfortably usable
      const clamped = Math.max(20, Math.min(80, newRatio));
      setSplitRatio(clamped);
      splitRatioRef.current = clamped;
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      try {
        localStorage.setItem("gluuu_wa_split_ratio", String(splitRatioRef.current));
      } catch {}
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging]);

  // Quick initial device connect
  const handleInitialConnect = async () => {
    try {
      const res = await fetch("/api/whatsapp/instances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "WhatsApp Primary" }),
      });
      const data = await res.json();
      if (data.success && data.instance) {
        triggerToast("Creating session & generating QR code...");
        await handleConnect(data.instance.id);
        await fetchInstances();
      }
    } catch {
      triggerToast("Failed to initialize session");
    }
  };

  // Create new instance from modal
  const handleCreateInstance = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/whatsapp/instances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newInstanceName.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setIsCreateModalOpen(false);
        setNewInstanceName("");
        triggerToast(`Phone instance "${data.instance.name}" created!`);
        updateShowRightPane(true);
        await handleConnect(data.instance.id);
        await fetchInstances();
      }
    } catch {
      triggerToast("Error creating instance");
    }
  };

  // Quick connect second device directly from right slot
  const handleQuickAddSecondDevice = async () => {
    try {
      const name = `WhatsApp Device ${instances.length + 1}`;
      const res = await fetch("/api/whatsapp/instances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (data.success && data.instance) {
        triggerToast(`Setting up "${name}"...`);
        updateShowRightPane(true);
        await handleConnect(data.instance.id);
        await fetchInstances();
      }
    } catch {
      triggerToast("Failed to create device");
    }
  };

  // Connect & generate QR
  const handleConnect = async (id: string) => {
    try {
      const res = await fetch(`/api/whatsapp/instances/${id}/connect`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) {
        if (data.instance) {
          setInstances((prev) =>
            prev.map((i) => (i.id === id ? { ...i, ...data.instance } : i))
          );
        }
        triggerToast("Generating QR code...");
        await fetchInstances();
      } else {
        triggerToast(data.error || "Connection failed");
      }
    } catch {
      triggerToast("Failed to connect");
    }
  };

  // Disconnect session
  const handleDisconnect = async (id: string) => {
    try {
      const res = await fetch(`/api/whatsapp/instances/${id}/disconnect`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) {
        triggerToast("WhatsApp session disconnected");
        await fetchInstances();
      }
    } catch {
      triggerToast("Failed to disconnect");
    }
  };

  // Delete instance
  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete "${name}"?`)) return;
    try {
      const res = await fetch(`/api/whatsapp/instances/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        triggerToast(`Instance "${name}" deleted`);
        await fetchInstances();
      }
    } catch {
      triggerToast("Failed to delete instance");
    }
  };

  const primaryInstance = instances[0];
  const secondaryInstance = instances[1];

  return (
    <div className="h-screen bg-[var(--bg-page)] text-[var(--text-main)] transition-colors duration-200 flex flex-col overflow-hidden select-none">
      <Header />

      {/* Main Workspace: Fills all leftover vertical space */}
      <main className="flex-1 min-h-0 flex flex-col p-3 sm:p-4 gap-2.5 max-w-[1700px] w-full mx-auto">
        {/* Compact Top Action Toolbar */}
        <div className="flex items-center justify-between shrink-0 bg-[var(--bg-surface)] px-3.5 py-2 rounded-[2px] border border-[var(--border-subtle)] shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
              <MessageSquare className="w-3.5 h-3.5" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-[var(--text-main)]">
                WhatsApp Manager
              </h1>
            </div>

            {/* Settings Dropdown Button & Container */}
            <div className="relative" ref={settingsRef}>
              <button
                type="button"
                onClick={() => setIsSettingsOpen((prev) => !prev)}
                className={`p-1.5 rounded-[2px] border transition-colors cursor-pointer ${
                  isSettingsOpen
                    ? "border-[#6B5B7B] bg-[#6B5B7B]/10 text-[#6B5B7B]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B]"
                }`}
                title="Settings & Data Management"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>

              {/* Custom Sharp Dropdown Container */}
              {isSettingsOpen && (
                <div className="absolute left-0 mt-1.5 w-72 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-lg p-1 z-50 animate-pop-in">
                  {primaryInstance && (
                    <div className="p-2 border-b border-[var(--border-subtle)] mb-1 space-y-1.5">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1">
                        Presence &amp; Privacy
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--text-main)] leading-snug">
                          Show me as online while I use the website
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={Boolean(primaryInstance.showOnline)}
                          onClick={() =>
                            handleToggleShowOnline(
                              primaryInstance.id,
                              !Boolean(primaryInstance.showOnline)
                            )
                          }
                          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-[2px] border border-transparent transition-colors duration-150 ease-in-out focus:outline-none ${
                            primaryInstance.showOnline ? "bg-[#F2C14E]" : "bg-[var(--border-subtle)]"
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-[2px] bg-white dark:bg-[#28282E] shadow-sm transition duration-150 ease-in-out mt-[1px] ${
                              primaryInstance.showOnline ? "translate-x-5" : "translate-x-0.5"
                            }`}
                          />
                        </button>
                      </div>
                      <p className="text-[10px] text-[var(--text-muted)] leading-snug">
                        While this is on, WhatsApp may stop sending notifications to your phone.
                      </p>
                    </div>
                  )}

                  {waCtx && (
                    <div className="p-2 border-b border-[var(--border-subtle)] mb-1 space-y-2.5">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                        Notifications
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[var(--text-main)]">
                            Desktop notifications
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={
                              waCtx.notificationSettings.desktop &&
                              waCtx.desktopPermission === "granted"
                            }
                            onClick={() => void waCtx.toggleDesktopNotifications()}
                            className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-[2px] border border-transparent transition-colors duration-150 ease-in-out focus:outline-none ${
                              waCtx.notificationSettings.desktop &&
                              waCtx.desktopPermission === "granted"
                                ? "bg-[#6B5B7B]"
                                : "bg-[var(--border-subtle)]"
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-5 w-5 transform rounded-[2px] bg-white dark:bg-[#28282E] shadow-sm transition duration-150 ease-in-out mt-[1px] ${
                                waCtx.notificationSettings.desktop &&
                                waCtx.desktopPermission === "granted"
                                  ? "translate-x-5"
                                  : "translate-x-0.5"
                              }`}
                            />
                          </button>
                        </div>
                        {waCtx.desktopPermission === "denied" && (
                          <p className="text-[10px] text-[var(--text-muted)] leading-snug">
                            Blocked by browser. Enable Notifications in your browser&apos;s site settings to turn this on.
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--text-main)]">
                          In-site notifications
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={waCtx.notificationSettings.inSite}
                          onClick={waCtx.toggleInSiteNotifications}
                          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-[2px] border border-transparent transition-colors duration-150 ease-in-out focus:outline-none ${
                            waCtx.notificationSettings.inSite
                              ? "bg-[#6B5B7B]"
                              : "bg-[var(--border-subtle)]"
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-[2px] bg-white dark:bg-[#28282E] shadow-sm transition duration-150 ease-in-out mt-[1px] ${
                              waCtx.notificationSettings.inSite ? "translate-x-5" : "translate-x-0.5"
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)] mb-1">
                    Data &amp; Sync Management
                  </div>

                  {/* Browser Media Cache Section (Requirement 6) */}
                  <div className="p-2 border-b border-[var(--border-subtle)] mb-1">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-[var(--text-muted)]">Downloaded Media</span>
                      <span className="font-mono text-[11px] font-semibold text-[var(--text-main)]">
                        {mediaUsageMB} MB
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleClearDownloadedMedia}
                      disabled={isClearingMedia || mediaUsageMB === "0.0"}
                      className="w-full text-left px-2 py-1.5 text-xs font-medium rounded-[2px] text-[#6B5B7B] hover:bg-[#6B5B7B]/10 disabled:opacity-50 disabled:pointer-events-none transition-colors flex items-center gap-2 cursor-pointer"
                    >
                      <HardDrive className="w-3.5 h-3.5 text-[#6B5B7B] shrink-0" />
                      <span>{isClearingMedia ? "Clearing..." : "Clear downloaded media"}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsSettingsOpen(false);
                      setIsPurgeModalOpen(true);
                    }}
                    className="w-full text-left px-2.5 py-2 text-xs font-medium rounded-[2px] text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 hover:text-rose-600 transition-colors flex items-center gap-2.5 cursor-pointer group"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-500 group-hover:scale-110 transition-transform shrink-0" />
                    <div>
                      <div className="font-semibold text-xs leading-none">Delete Complete Sync</div>
                      <div className="text-[10px] text-[var(--text-muted)] mt-1">Wipe all chats, sessions &amp; caches</div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Toolbar Controls: Windows 11 Snapping Presets & Actions */}
          <div className="flex items-center gap-2">
            {primaryInstance && (
              <>
                {showRightPane ? (
                  /* Windows 11 Alignment Presets */
                  <div className="hidden md:flex items-center gap-1 px-1 py-0.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-mono">
                    <button
                      onClick={() => updateSplitRatio(50)}
                      className={`px-2 py-1 rounded-[2px] transition-colors ${
                        Math.round(splitRatio) === 50
                          ? "bg-[#6B5B7B] text-white font-semibold shadow-xs"
                          : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                      }`}
                      title="Split 50% / 50%"
                    >
                      50:50
                    </button>
                    <button
                      onClick={() => updateSplitRatio(65)}
                      className={`px-2 py-1 rounded-[2px] transition-colors ${
                        Math.round(splitRatio) === 65
                          ? "bg-[#6B5B7B] text-white font-semibold shadow-xs"
                          : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                      }`}
                      title="Wide Left: 65% / 35%"
                    >
                      65:35
                    </button>
                    <button
                      onClick={() => updateSplitRatio(35)}
                      className={`px-2 py-1 rounded-[2px] transition-colors ${
                        Math.round(splitRatio) === 35
                          ? "bg-[#6B5B7B] text-white font-semibold shadow-xs"
                          : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                      }`}
                      title="Wide Right: 35% / 65%"
                    >
                      35:65
                    </button>
                    <button
                      onClick={() => updateShowRightPane(false)}
                      className="px-2 py-1 rounded-[2px] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)] transition-colors inline-flex items-center gap-1 cursor-pointer"
                      title="Maximize to Single Window"
                    >
                      <Maximize2 className="w-3 h-3" />
                      <span className="hidden lg:inline">Single</span>
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      updateShowRightPane(true);
                      updateSplitRatio(50);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white shadow-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                    <span>+ Split Window</span>
                  </button>
                )}
              </>
            )}

            <div
              className="flex items-center gap-1.5 px-2 py-1 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-muted)]"
              title={sseConnected ? "Live real-time SSE stream connected" : "Connecting to SSE stream..."}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  sseConnected ? "bg-emerald-400 shadow-xs" : "bg-rose-400 animate-pulse"
                }`}
              />
              <span className="hidden sm:inline">{sseConnected ? "Live" : "Offline"}</span>
            </div>

            <button
              onClick={() => fetchInstances()}
              className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer"
              title="Refresh sessions"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="px-3 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs inline-flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add Device</span>
            </button>
          </div>
        </div>

        {/* =========================================================
            CENTRAL WINDOW CONTAINER (Flexible Split or Full Window)
           ========================================================= */}
        <div
          ref={containerRef}
          className="relative flex-1 min-h-0 w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xs flex overflow-hidden"
        >
          {isLoading ? (
            <div className="flex-1 flex items-center justify-center text-xs text-[var(--text-muted)]">
              Loading WhatsApp sessions...
            </div>
          ) : instances.length === 0 ? (
            /* =========================================================
               STATE 0: NO PHONES CONNECTED -> CLEAN PLUS SLOT
               ========================================================= */
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[var(--bg-surface)]">
              <div
                onClick={handleInitialConnect}
                className="w-full max-w-md p-10 rounded-[2px] border-2 border-dashed border-[var(--border-subtle)] hover:border-[#F2C14E] bg-[var(--bg-elevated)]/40 hover:bg-[#F2C14E]/5 transition-all cursor-pointer flex flex-col items-center space-y-4 group shadow-xs"
              >
                <div className="w-16 h-16 rounded-[2px] bg-[#F2C14E]/10 border border-[#F2C14E]/30 text-[#28282E] dark:text-[#F2C14E] flex items-center justify-center group-hover:scale-110 transition-transform shadow-xs">
                  <Plus className="w-8 h-8 stroke-[2.5]" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-bold text-base text-[var(--text-main)]">Connect WhatsApp Phone</h3>
                  <p className="text-xs text-[var(--text-muted)] max-w-xs mx-auto">
                    Link your phone using a fast QR code scan to start managing chats right inside this window.
                  </p>
                </div>
                <span className="px-5 py-2.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-xs font-bold shadow-xs transition-transform group-hover:scale-105">
                  + Connect WhatsApp
                </span>
              </div>
            </div>
          ) : (
            /* =========================================================
               STATE 1 & 2: CONNECTED WHATSAPP WITH WINDOW 11 SPLITTER
               ========================================================= */
            <>
              {/* LEFT WINDOW PANE */}
              <div
                style={{
                  width: showRightPane ? `${splitRatio}%` : "100%",
                }}
                className="h-full overflow-hidden flex flex-col min-w-[280px] transition-[width] duration-75"
              >
                <PhoneWindow
                  instance={primaryInstance}
                  onConnect={handleConnect}
                  onDisconnect={handleDisconnect}
                  onDelete={handleDelete}
                  onTriggerToast={triggerToast}
                />
              </div>

              {/* DRAGGABLE DIVIDER BAR (Windows 11 Window Aligning Style) */}
              {showRightPane && (
                <div
                  onMouseDown={startDragging}
                  onDoubleClick={() => updateSplitRatio(50)}
                  title="Drag to resize windows • Double-click to reset 50:50"
                  className={`w-2 shrink-0 bg-[var(--bg-elevated)] hover:bg-[#6B5B7B]/30 active:bg-[#F2C14E]/40 border-x border-[var(--border-subtle)] cursor-col-resize flex items-center justify-center select-none transition-colors group relative z-20 ${
                    isDragging ? "bg-[#6B5B7B]/40 ring-1 ring-[#6B5B7B]" : ""
                  }`}
                >
                  {/* Subtle Windows 11 grip handle */}
                  <div className="w-0.5 h-8 rounded-[2px] bg-[var(--text-muted)]/50 group-hover:bg-[#6B5B7B] group-active:bg-[#F2C14E] transition-colors" />
                </div>
              )}

              {/* RIGHT WINDOW PANE (Second Phone OR Clean Plus Slot) */}
              {showRightPane && (
                <div
                  style={{
                    width: `${100 - splitRatio}%`,
                  }}
                  className="h-full overflow-hidden flex flex-col min-w-[280px] bg-[var(--bg-surface)] relative transition-[width] duration-75"
                >
                  {secondaryInstance ? (
                    /* Second Connected Phone Window */
                    <PhoneWindow
                      instance={secondaryInstance}
                      onConnect={handleConnect}
                      onDisconnect={handleDisconnect}
                      onDelete={handleDelete}
                      onTriggerToast={triggerToast}
                      onCloseSplit={() => updateShowRightPane(false)}
                    />
                  ) : (
                    /* Clean Right Plus Slot to Connect Second WhatsApp */
                    <div className="w-full h-full flex flex-col bg-[var(--bg-surface)]">
                      {/* Clean Window Header with Close X */}
                      <div className="h-[46px] bg-[#28282E] text-white px-3.5 flex items-center justify-between shrink-0 shadow-xs border-b border-black/20 text-xs">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-[2px] bg-[#F2C14E] text-[#28282E] flex items-center justify-center text-xs font-bold shrink-0 shadow-xs">
                            +
                          </div>
                          <span className="text-xs font-semibold text-white">
                            Link Second Device
                          </span>
                        </div>
                        <button
                          onClick={() => updateShowRightPane(false)}
                          className="p-1.5 hover:bg-white/10 text-white/70 hover:text-white rounded-[2px] transition-colors cursor-pointer"
                          title="Close split pane (expand left window)"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Plus Slot Body */}
                      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center overflow-y-auto">
                        <div
                          onClick={handleQuickAddSecondDevice}
                          className="w-full max-w-sm p-8 rounded-[2px] border-2 border-dashed border-[var(--border-subtle)] hover:border-[#F2C14E] bg-[var(--bg-elevated)]/30 hover:bg-[#F2C14E]/5 transition-all cursor-pointer flex flex-col items-center space-y-4 group shadow-xs"
                        >
                          <div className="w-14 h-14 rounded-[2px] bg-[#F2C14E]/10 border border-[#F2C14E]/30 text-[#28282E] dark:text-[#F2C14E] flex items-center justify-center group-hover:scale-110 transition-transform shadow-xs">
                            <Plus className="w-7 h-7 stroke-[2.5]" />
                          </div>
                          <div className="space-y-1">
                            <h3 className="font-bold text-sm text-[var(--text-main)]">
                              Add Another WhatsApp
                            </h3>
                            <p className="text-xs text-[var(--text-muted)] max-w-[240px] mx-auto">
                              Run a second WhatsApp number side-by-side with real-time sync.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleQuickAddSecondDevice();
                            }}
                            className="px-4 py-2 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-bold shadow-xs transition-transform group-hover:scale-105 cursor-pointer inline-flex items-center gap-1.5"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>Link Second Device</span>
                          </button>
                        </div>

                        <div className="mt-6">
                          <button
                            onClick={() => updateShowRightPane(false)}
                            className="text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] underline underline-offset-4 cursor-pointer"
                          >
                            Close split &amp; fill with existing WhatsApp
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Transparent full-screen overlay during mouse drag to ensure silky smooth tracking */}
          {isDragging && (
            <div
              className="fixed inset-0 z-50 cursor-col-resize select-none"
              style={{ userSelect: "none", cursor: "col-resize" }}
            />
          )}
        </div>
      </main>

      {/* Modal: Create New Instance */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-pop-in">
          <div className="w-full max-w-md bg-[var(--bg-surface)] rounded-[2px] border border-[var(--border-subtle)] shadow-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-[2px] bg-[#F2C14E] text-[#28282E] flex items-center justify-center text-xs font-bold">
                  +
                </div>
                <h3 className="text-sm font-bold text-[var(--text-main)]">Add WhatsApp Phone Window</h3>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="p-1 rounded-[2px] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateInstance} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Phone Window Name / Department
                </label>
                <input
                  type="text"
                  placeholder="e.g. Support Phone, Sales Desk, Personal WhatsApp"
                  value={newInstanceName}
                  onChange={(e) => setNewInstanceName(e.target.value)}
                  autoFocus
                  required
                  className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                />
                <p className="text-[11px] text-[var(--text-muted)]">
                  Creates an isolated phone window where you can scan and pair a new WhatsApp account.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--border-subtle)]/30 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs transition-colors cursor-pointer"
                >
                  Add &amp; Connect
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Warning Modal: Delete Complete Sync */}
      {isPurgeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-pop-in">
          <div className="w-full max-w-md bg-[var(--bg-surface)] rounded-[2px] border border-rose-500/30 shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-[2px] bg-rose-500/10 border border-rose-500/30 text-rose-500 flex items-center justify-center shrink-0 shadow-xs">
                <AlertTriangle className="w-5 h-5 stroke-[2.2]" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-[var(--text-main)]">
                  Delete Complete Sync &amp; Wipe Everything?
                </h3>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  This will permanently disconnect all phones and wipe all synced data from disk and memory:
                </p>
              </div>
            </div>

            <div className="p-3 rounded-[2px] bg-rose-500/5 border border-rose-500/20 text-[11px] text-[var(--text-main)] space-y-1.5">
              <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                <span>Disconnects all phones &amp; linked WhatsApp accounts</span>
              </div>
              <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                <span>Permanently deletes all cached messages, chats, and contacts</span>
              </div>
              <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                <span>Deletes all authentication files &amp; resets to a clean state</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setIsPurgeModalOpen(false)}
                disabled={isPurging}
                className="px-3.5 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePurgeAllData}
                disabled={isPurging}
                className="px-4 py-1.5 text-xs font-bold rounded-[2px] bg-rose-600 hover:bg-rose-700 text-white shadow-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isPurging ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Wiping Everything...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Yes, Delete Complete Sync</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 animate-pop-in">
          <div className="flex items-center gap-3 px-4 py-3 rounded-[2px] bg-[#28282E] text-white shadow-xl border border-white/10 ring-1 ring-black/20 text-xs font-medium">
            <CheckCircle2 className="w-4 h-4 text-[#F2C14E] shrink-0" />
            <span>{toastMessage}</span>
            <button
              onClick={() => setToastMessage(null)}
              className="ml-2 text-white/60 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
