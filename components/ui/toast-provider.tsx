"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AlertCircle, CheckCircle2, Info, MessageSquare, X } from "lucide-react";

export type ToastVariant = "message" | "info" | "success" | "error";

export interface ShowToastOptions {
  id?: string;
  title: string;
  body?: string;
  icon?: React.ReactNode;
  variant?: ToastVariant;
  duration?: number;
  onClick?: () => void;
}

interface ToastItem {
  id: string;
  title: string;
  body?: string;
  icon?: React.ReactNode;
  variant: ToastVariant;
  duration: number;
  onClick?: () => void;
  version: number;
  exiting: boolean;
}

interface ToastContextValue {
  show: (options: ShowToastOptions) => string;
  dismiss: (id: string) => void;
  dismissAll: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const MAX_VISIBLE = 3;
const EXIT_ANIMATION_MS = 220;

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}

function getDrainColor(variant: ToastVariant): string {
  switch (variant) {
    case "error":
      return "#F43F5E"; // rose-500
    case "info":
      return "#8E7D9F"; // Dusty Purple light
    case "success":
    case "message":
    default:
      return "#F2C14E"; // Gold
  }
}

function DefaultVariantIcon({ variant }: { variant: ToastVariant }) {
  switch (variant) {
    case "error":
      return <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />;
    case "info":
      return <Info className="w-4 h-4 text-[#8E7D9F] shrink-0" />;
    case "message":
      return <MessageSquare className="w-4 h-4 text-[#F2C14E] shrink-0" />;
    case "success":
    default:
      return <CheckCircle2 className="w-4 h-4 text-[#F2C14E] shrink-0" />;
  }
}

function ToastCard({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const touchStartXRef = useRef<number | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState(0);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;

    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) {
        setSize({ w, h });
      }
    };
    measure();

    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [toast.title, toast.body]);

  // Rounded-rect perimeter path starting & ending at top-center, clockwise, with 2px corner radius
  const borderPath = React.useMemo(() => {
    const { w, h } = size;
    if (w < 10 || h < 10) return "";
    const r = 2;
    const half = 0.75;
    const x0 = half;
    const y0 = half;
    const x1 = w - half;
    const y1 = h - half;
    const midX = w / 2;
    return [
      `M ${midX} ${y0}`,
      `H ${x1 - r}`,
      `A ${r} ${r} 0 0 1 ${x1} ${y0 + r}`,
      `V ${y1 - r}`,
      `A ${r} ${r} 0 0 1 ${x1 - r} ${y1}`,
      `H ${x0 + r}`,
      `A ${r} ${r} 0 0 1 ${x0} ${y1 - r}`,
      `V ${y0 + r}`,
      `A ${r} ${r} 0 0 1 ${x0 + r} ${y0}`,
      `H ${midX}`,
    ].join(" ");
  }, [size]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const dx = (e.touches[0]?.clientX ?? 0) - touchStartXRef.current;
    if (dx > 0) {
      setDragOffsetX(dx);
    }
  };

  const handleTouchEnd = () => {
    if (dragOffsetX > 60) {
      onDismiss(toast.id);
    } else {
      setDragOffsetX(0);
    }
    touchStartXRef.current = null;
  };

  return (
    <div
      className={`grid transition-[grid-template-rows,margin] duration-[220ms] ease-out ${
        toast.exiting ? "grid-rows-[0fr] -mb-2" : "grid-rows-[1fr]"
      }`}
    >
      <div className="overflow-hidden">
        <div
          ref={cardRef}
          role={toast.variant === "error" ? "alert" : "status"}
          tabIndex={0}
          onClick={() => {
            if (toast.exiting) return;
            toast.onClick?.();
            onDismiss(toast.id);
          }}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          style={
            dragOffsetX > 0 && !toast.exiting
              ? { transform: `translateX(${dragOffsetX}px)`, opacity: Math.max(0.2, 1 - dragOffsetX / 160) }
              : undefined
          }
          className={`toast-card pointer-events-auto relative flex items-center gap-3 px-4 py-3 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white dark:bg-[#FFFFFF] dark:hover:bg-[#F3F1F6] dark:text-[#28282E] shadow-xl ring-1 ring-black/20 dark:ring-black/10 text-xs select-none focus:outline-none focus:ring-1 focus:ring-[#F2C14E] ${
            toast.onClick ? "cursor-pointer" : "cursor-default"
          } ${toast.exiting ? "toast-exit" : "toast-enter"}`}
        >
          {/* Static faint border + Animated SVG Timeout Border aligned to exact perimeter */}
          {borderPath && !toast.exiting && (
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full"
              viewBox={`0 0 ${size.w} ${size.h}`}
              preserveAspectRatio="none"
            >
              <path
                d={borderPath}
                fill="none"
                className="stroke-white/15 dark:stroke-[#28282E]/20"
                strokeWidth="1"
              />
              <path
                key={toast.version}
                d={borderPath}
                fill="none"
                stroke={getDrainColor(toast.variant)}
                strokeWidth="1.5"
                pathLength={100}
                strokeDasharray="100"
                className="toast-border-drain"
                style={{ animationDuration: `${toast.duration}ms` }}
                onAnimationEnd={(e) => {
                  if (e.animationName === "toastBorderDrain") {
                    onDismiss(toast.id);
                  }
                }}
              />
            </svg>
          )}

          {toast.icon ?? <DefaultVariantIcon variant={toast.variant} />}

          <div className="flex-1 min-w-0">
            <div className="font-semibold text-white dark:text-[#28282E] truncate">{toast.title}</div>
            {toast.body && (
              <div className="text-[11px] text-white/80 dark:text-[#6C6877] truncate mt-0.5">{toast.body}</div>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss(toast.id);
            }}
            className="ml-1 p-0.5 text-white/60 hover:text-white dark:text-[#6C6877] dark:hover:text-[#28282E] cursor-pointer shrink-0 rounded-[2px]"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [visibleToasts, setVisibleToasts] = useState<ToastItem[]>([]);
  const queueRef = useRef<ToastItem[]>([]);
  const visibleRef = useRef<ToastItem[]>([]);

  useEffect(() => {
    visibleRef.current = visibleToasts;
  }, [visibleToasts]);

  const promoteFromQueue = useCallback(() => {
    setVisibleToasts((prev) => {
      const activeCount = prev.filter((t) => !t.exiting).length;
      if (activeCount >= MAX_VISIBLE || queueRef.current.length === 0) {
        return prev;
      }
      const slots = MAX_VISIBLE - activeCount;
      const nextItems = queueRef.current.splice(0, slots);
      return [...nextItems, ...prev];
    });
  }, []);

  const dismiss = useCallback(
    (id: string) => {
      // Remove from queue if queued
      queueRef.current = queueRef.current.filter((t) => t.id !== id);

      setVisibleToasts((prev) => {
        const target = prev.find((t) => t.id === id);
        if (!target || target.exiting) return prev;
        return prev.map((t) => (t.id === id ? { ...t, exiting: true } : t));
      });

      setTimeout(() => {
        setVisibleToasts((prev) => prev.filter((t) => t.id !== id));
        promoteFromQueue();
      }, EXIT_ANIMATION_MS);
    },
    [promoteFromQueue]
  );

  const dismissAll = useCallback(() => {
    queueRef.current = [];
    setVisibleToasts((prev) => prev.map((t) => ({ ...t, exiting: true })));
    setTimeout(() => {
      setVisibleToasts([]);
    }, EXIT_ANIMATION_MS);
  }, []);

  const show = useCallback((options: ShowToastOptions): string => {
    const variant: ToastVariant = options.variant || "info";
    const duration = options.duration ?? (variant === "error" ? 8000 : 5000);
    const id =
      options.id || `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    // Dedupe/replace if same id is in queue
    const queuedIdx = queueRef.current.findIndex((t) => t.id === id);
    if (queuedIdx >= 0) {
      const existing = queueRef.current[queuedIdx];
      queueRef.current[queuedIdx] = {
        ...existing,
        title: options.title,
        body: options.body,
        icon: options.icon,
        variant,
        duration,
        onClick: options.onClick,
        version: existing.version + 1,
        exiting: false,
      };
      return id;
    }

    setVisibleToasts((prev) => {
      const existingIdx = prev.findIndex((t) => t.id === id);
      if (existingIdx >= 0) {
        const existing = prev[existingIdx];
        const updated: ToastItem = {
          ...existing,
          title: options.title,
          body: options.body,
          icon: options.icon,
          variant,
          duration,
          onClick: options.onClick,
          version: existing.version + 1,
          exiting: false,
        };
        const without = prev.filter((t) => t.id !== id);
        return [updated, ...without];
      }

      const newItem: ToastItem = {
        id,
        title: options.title,
        body: options.body,
        icon: options.icon,
        variant,
        duration,
        onClick: options.onClick,
        version: 1,
        exiting: false,
      };

      const activeCount = prev.filter((t) => !t.exiting).length;
      if (activeCount >= MAX_VISIBLE) {
        queueRef.current.push(newItem);
        return prev;
      }
      return [newItem, ...prev];
    });

    return id;
  }, []);

  // Escape dismisses newest toast only when no modal/dialog is open
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const newest = visibleRef.current.find((t) => !t.exiting);
      if (newest) {
        e.preventDefault();
        dismiss(newest.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dismiss]);

  const hasErrorToast = visibleToasts.some((t) => t.variant === "error" && !t.exiting);

  return (
    <ToastContext.Provider value={{ show, dismiss, dismissAll }}>
      {children}

      {/* Universal Top-Right Toast Stack */}
      <div
        aria-live={hasErrorToast ? "assertive" : "polite"}
        className="fixed z-[100] pointer-events-none flex flex-col gap-2 left-4 right-4 min-[480px]:left-auto min-[480px]:w-[360px]"
        style={{
          top: "calc(16px + env(safe-area-inset-top, 0px))",
          right: "calc(16px + env(safe-area-inset-right, 0px))",
        }}
      >
        {visibleToasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
