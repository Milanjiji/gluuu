"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  MessageSquare,
  Calculator,
  Store,
  ShoppingBag,
  Receipt,
  Users,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
} from "lucide-react";

import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";

const STORAGE_KEY = "gluuu_sidebar_collapsed";
const STORAGE_EVENT = "gluuu:sidebar-collapsed";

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

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: Home },
  { href: "/whatsapp", label: "WhatsApp Manager", icon: MessageSquare },
  { href: "/accounting", label: "Accounting", icon: Calculator, badge: "Soon" },
  { href: "/billing", label: "Billing", icon: Receipt },
  { href: "/store", label: "Store", icon: Store },
  { href: "/store/orders", label: "Store Orders", icon: ShoppingBag },
  { href: "/accounting/team", label: "Team & Roles", icon: Users },
];

export default function AppSidebar() {
  const pathname = usePathname();
  const { role } = useActiveBusinessRole();
  const isCollapsed = useSyncExternalStore(
    subscribeCollapsed,
    getCollapsedSnapshot,
    getCollapsedServerSnapshot
  );
  const [mobileOpen, setMobileOpen] = useState(false);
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

  const isRouteActive = (href: string) => {
    if (href === "/store") {
      return (
        pathname === "/store" ||
        pathname.startsWith("/store/design") ||
        pathname.startsWith("/store/products")
      );
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderNavLinks = (collapsed: boolean, onNavigate?: () => void) => (
    <nav className="flex-1 p-2 space-y-1 overflow-y-auto" aria-label="App sections">
      {NAV_ITEMS.filter((item) => {
        if (item.href === "/billing") {
          return role === "owner" || role === "accountant" || role === "cashier";
        }
        if (role === "cashier") {
          return item.href === "/dashboard" || item.href === "/billing";
        }
        return true;
      }).map((item) => {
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
          {NAV_ITEMS.find((item) => isRouteActive(item.href))?.label || "Workspace"}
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
            {renderNavLinks(false, () => setMobileOpen(false))}
          </aside>
        </div>
      )}
    </>
  );
}
