"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  MessageSquare,
  Calculator,
  Store,
  ShoppingBag,
  Receipt,
  Users,
  Package,
  ClipboardList,
  FileText,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  ChevronDown,
  Check,
} from "lucide-react";

import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

const STORAGE_KEY = "gluuu_sidebar_collapsed";
const STORAGE_EVENT = "gluuu:sidebar-collapsed";
const PERSPECTIVE_KEY = "gluuu_workspace_perspective";
const PERSPECTIVE_EVENT = "gluuu:workspace-perspective";

type WorkspacePerspective = "store" | "accounting";

function subscribeCollapsed(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(STORAGE_EVENT, callback);
  };
}

function getCollapsedSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getCollapsedServerSnapshot(): boolean {
  return false;
}

function subscribePerspective(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === PERSPECTIVE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(PERSPECTIVE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(PERSPECTIVE_EVENT, callback);
  };
}

function getPerspectiveSnapshot(): WorkspacePerspective {
  if (typeof window === "undefined") return "store";
  try {
    const val = localStorage.getItem(PERSPECTIVE_KEY);
    return val === "accounting" ? "accounting" : "store";
  } catch {
    return "store";
  }
}

function getPerspectiveServerSnapshot(): WorkspacePerspective {
  return "store";
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

const STORE_NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: Home },
  { href: "/billing", label: "Counter Billing", icon: Receipt },
  { href: "/store/products", label: "Products", icon: Package },
  { href: "/accounting/purchase-orders", label: "Purchase Orders", icon: ClipboardList },
  { href: "/accounting/invoices", label: "Invoices", icon: FileText },
  { href: "/store/orders", label: "Online Orders", icon: ShoppingBag },
  { href: "/store/design", label: "Store Design", icon: Store },
  { href: "/whatsapp", label: "WhatsApp Manager", icon: MessageSquare },
  { href: "/accounting/team", label: "Team & Roles", icon: Users },
  { href: "/accounting/settings", label: "Business Settings", icon: Settings },
];

const ACCOUNTING_NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: Home },
  { href: "/accounting", label: "Accounting", icon: Calculator },
  { href: "/accounting/invoices", label: "Invoices", icon: FileText },
  { href: "/whatsapp", label: "WhatsApp Manager", icon: MessageSquare },
  { href: "/accounting/team", label: "Team & Roles", icon: Users },
  { href: "/accounting/settings", label: "Business Settings", icon: Settings },
];

const PERSPECTIVE_OPTIONS: Array<{
  id: WorkspacePerspective;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  {
    id: "store",
    label: "Store (Online & Counter)",
    shortLabel: "Store",
    hint: "POS billing, products & online orders",
  },
  {
    id: "accounting",
    label: "Accounting",
    shortLabel: "Accounting",
    hint: "Invoices, bills, GST & ledger reports",
  },
];

export default function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { role } = useActiveBusinessRole();
  const isCollapsed = useSyncExternalStore(
    subscribeCollapsed,
    getCollapsedSnapshot,
    getCollapsedServerSnapshot
  );
  const perspective = useSyncExternalStore(
    subscribePerspective,
    getPerspectiveSnapshot,
    getPerspectiveServerSnapshot
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [perspectiveMenuOpen, setPerspectiveMenuOpen] = useState(false);
  const perspectiveMenuRef = useRef<HTMLDivElement | null>(null);
  const [newOrdersCount, setNewOrdersCount] = useState<number>(0);
  const [pendingInvitesCount, setPendingInvitesCount] = useState<number>(0);

  useEffect(() => {
    let active = true;
    const fetchCount = () => {
      fetch("/api/store/orders?status=new&pageSize=1", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { newCount?: number } | null) => {
          if (active && typeof d?.newCount === "number") {
            setNewOrdersCount(d.newCount);
          }
        })
        .catch(() => {});
      fetch("/api/team/invites/my", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { invites?: unknown[] } | null) => {
          if (active && Array.isArray(d?.invites)) {
            setPendingInvitesCount(d.invites.length);
          }
        })
        .catch(() => {});
    };
    fetchCount();
    const onInvitesUpdated = () => fetchCount();
    window.addEventListener("gluuu:invites-updated", onInvitesUpdated);
    const timer = window.setInterval(fetchCount, 30_000);
    return () => {
      active = false;
      window.removeEventListener("gluuu:invites-updated", onInvitesUpdated);
      window.clearInterval(timer);
    };
  }, [pathname]);

  const toggleCollapsed = () => {
    const next = !isCollapsed;
    try {
      localStorage.setItem(STORAGE_KEY, String(next));
      window.dispatchEvent(new Event(STORAGE_EVENT));
    } catch {}
  };

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  useEffect(() => {
    if (!perspectiveMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        perspectiveMenuRef.current &&
        !perspectiveMenuRef.current.contains(e.target as Node)
      ) {
        setPerspectiveMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPerspectiveMenuOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [perspectiveMenuOpen]);

  const setWorkspacePerspective = (next: WorkspacePerspective) => {
    setPerspectiveMenuOpen(false);
    try {
      localStorage.setItem(PERSPECTIVE_KEY, next);
      window.dispatchEvent(new Event(PERSPECTIVE_EVENT));
    } catch {}
    if (
      next === "store" &&
      pathname.startsWith("/accounting") &&
      !pathname.startsWith("/accounting/team") &&
      !pathname.startsWith("/accounting/purchase-orders") &&
      !pathname.startsWith("/accounting/invoices") &&
      !pathname.startsWith("/accounting/settings")
    ) {
      router.push("/store/products");
    } else if (next === "accounting" && (pathname.startsWith("/store") || pathname.startsWith("/billing"))) {
      router.push("/accounting");
    }
  };

  const isRouteActive = (href: string) => {
    if (href === "/accounting") {
      return (
        pathname === "/accounting" ||
        (pathname.startsWith("/accounting/") &&
          !pathname.startsWith("/accounting/team") &&
          !pathname.startsWith("/accounting/purchase-orders") &&
          !pathname.startsWith("/accounting/invoices") &&
          !pathname.startsWith("/accounting/settings"))
      );
    }
    if (href === "/store/design") {
      return pathname === "/store" || pathname.startsWith("/store/design");
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const activeItems = (perspective === "accounting" ? ACCOUNTING_NAV_ITEMS : STORE_NAV_ITEMS).filter((item) => {
    if (item.href === "/billing") {
      return role === "owner" || role === "accountant" || role === "cashier";
    }
    if (role === "cashier") {
      return item.href === "/dashboard" || item.href === "/billing";
    }
    return true;
  });

  const renderPerspectiveSwitcher = (collapsed: boolean) => {
    if (role === "cashier" || collapsed) return null;
    const current = PERSPECTIVE_OPTIONS.find((o) => o.id === perspective) ?? PERSPECTIVE_OPTIONS[0];
    return (
      <div ref={perspectiveMenuRef} className="relative px-2 pt-2 pb-1 border-b border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setPerspectiveMenuOpen((v) => !v)}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[#6B5B7B] text-left transition-colors cursor-pointer"
          aria-haspopup="listbox"
          aria-expanded={perspectiveMenuOpen}
        >
          <span className="min-w-0">
            <span className="block text-[9px] font-mono font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Perspective
            </span>
            <span className="block text-xs font-semibold text-[var(--text-main)] truncate">
              {current.label}
            </span>
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
              perspectiveMenuOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {perspectiveMenuOpen && (
          <div
            role="listbox"
            className="absolute left-2 right-2 top-[calc(100%+2px)] z-40 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg p-1 space-y-0.5"
          >
            {PERSPECTIVE_OPTIONS.map((opt) => {
              const selected = opt.id === perspective;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => setWorkspacePerspective(opt.id)}
                  className={`w-full flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-[2px] text-left transition-colors cursor-pointer ${
                    selected
                      ? "bg-[#6B5B7B]/15 text-[#6B5B7B]"
                      : "text-[var(--text-main)] hover:bg-[#6B5B7B]/10 hover:text-[#6B5B7B]"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block text-xs font-medium truncate">{opt.label}</span>
                    <span className="block text-[10px] text-[var(--text-muted)] leading-tight">
                      {opt.hint}
                    </span>
                  </span>
                  {selected && <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#6B5B7B]" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderNavLinks = (collapsed: boolean, onNavigate?: () => void) => (
    <nav className="flex-1 p-2 space-y-1 overflow-y-auto" aria-label="App sections">
      {activeItems.map((item) => {
        const active = isRouteActive(item.href);
        const Icon = item.icon;
        const dynamicBadge =
          item.href === "/store/orders" && newOrdersCount > 0
            ? String(newOrdersCount)
            : item.href === "/accounting/team" && pendingInvitesCount > 0
              ? String(pendingInvitesCount)
              : item.badge;
        const hasAlertDot =
          (item.href === "/store/orders" && newOrdersCount > 0) ||
          (item.href === "/accounting/team" && pendingInvitesCount > 0);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            title={collapsed ? item.label : undefined}
            className={`relative flex items-center ${
              collapsed ? "justify-center px-2" : "justify-between px-2.5"
            } py-2 text-xs font-medium rounded-[2px] transition-all duration-150 active:scale-[0.98] ${
              active
                ? "bg-[#6B5B7B] text-white shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)]/40"
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="relative shrink-0">
                <Icon className="w-4 h-4" />
                {collapsed && hasAlertDot && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#F2C14E]" />
                )}
              </span>
              {!collapsed && <span className="truncate">{item.label}</span>}
            </span>
            {!collapsed && dynamicBadge && (
              <span
                className={`px-1.5 py-0.5 text-[10px] font-mono font-medium uppercase tracking-wider rounded-[2px] shrink-0 ${
                  active || item.href === "/store/orders" || item.href === "/accounting/team"
                    ? "bg-[#F2C14E] text-[#28282E]"
                    : "bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)]"
                }`}
              >
                {dynamicBadge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Mobile Hamburger Trigger Bar */}
      <div className="md:hidden shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-xs font-medium text-[var(--text-main)] transition-colors cursor-pointer"
          aria-label="Open navigation menu"
        >
          <Menu className="w-4 h-4 text-[#6B5B7B]" />
          <span>Sections</span>
        </button>
        <span className="text-[11px] font-mono text-[var(--text-muted)]">
          {activeItems.find((item) => isRouteActive(item.href))?.label || "Workspace"}
        </span>
      </div>

      {/* Desktop Persistent Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] select-none ${
          isCollapsed ? "w-14" : "w-56"
        }`}
      >
        <div
          className={`h-11 px-2.5 border-b border-[var(--border-subtle)] flex items-center ${
            isCollapsed ? "justify-center" : "justify-between"
          }`}
        >
          {!isCollapsed && (
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Workspace
            </span>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer"
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-3.5 h-3.5" />
            ) : (
              <PanelLeftClose className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {renderPerspectiveSwitcher(isCollapsed)}
        {renderNavLinks(isCollapsed)}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] shadow-2xl flex flex-col animate-pop-in select-none">
            <div className="h-12 px-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Workspace
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[#6B5B7B] transition-colors cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderPerspectiveSwitcher(false)}
            {renderNavLinks(false, () => setMobileOpen(false))}
          </aside>
        </div>
      )}
    </>
  );
}
