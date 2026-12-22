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
  Package,
  ClipboardList,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  ChevronDown,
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

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  children?: Array<{ href: string; label: string }>;
}

const ACCOUNTING_SUB_ITEMS: Array<{ href: string; label: string }> = [
  { href: "/accounting", label: "Overview" },
  { href: "/accounting/invoices", label: "Invoices" },
  { href: "/accounting/bills", label: "Bills" },
  { href: "/accounting/purchase-orders", label: "Purchase Orders" },
  { href: "/accounting/grns", label: "Goods Received (GRN)" },
  { href: "/accounting/expenses", label: "Expenses" },
  { href: "/accounting/payments", label: "Payments" },
  { href: "/accounting/customers", label: "Customers & Vendors" },
  { href: "/accounting/items", label: "Items & Stock" },
  { href: "/accounting/reports", label: "Reports" },
];

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: Home },
  { href: "/billing", label: "Counter Billing", icon: Receipt },
  { href: "/store/products", label: "Products", icon: Package },
  { href: "/accounting/purchase-orders", label: "Purchase Orders", icon: ClipboardList },
  { href: "/store/orders", label: "Online Orders", icon: ShoppingBag },
  { href: "/store/design", label: "Store Design", icon: Store },
  {
    href: "/accounting",
    label: "Accounting",
    icon: Calculator,
    children: ACCOUNTING_SUB_ITEMS,
  },
  { href: "/whatsapp", label: "WhatsApp Manager", icon: MessageSquare },
  { href: "/accounting/team", label: "Team & Roles", icon: Users },
  { href: "/accounting/settings", label: "Business Settings", icon: Settings },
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
  const [accountingExpanded, setAccountingExpanded] = useState(true);
  const [newOrdersCount, setNewOrdersCount] = useState<number>(0);
  const [pendingInvitesCount, setPendingInvitesCount] = useState<number>(0);
  const [lowStockCount, setLowStockCount] = useState<number>(0);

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
      fetch("/api/store/products", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { lowStockCount?: number } | null) => {
          if (active && typeof d?.lowStockCount === "number") {
            setLowStockCount(d.lowStockCount);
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
    if (href === "/accounting") {
      return (
        pathname === "/accounting" ||
        (pathname.startsWith("/accounting/") &&
          !pathname.startsWith("/accounting/team") &&
          !pathname.startsWith("/accounting/purchase-orders") &&
          !pathname.startsWith("/accounting/settings"))
      );
    }
    if (href === "/store/design") {
      return pathname === "/store" || pathname.startsWith("/store/design");
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const activeItems = NAV_ITEMS.filter((item) => {
    if (item.href === "/billing") {
      return role === "owner" || role === "accountant" || role === "cashier";
    }
    if (role === "cashier") {
      return item.href === "/dashboard" || item.href === "/billing";
    }
    return true;
  });

  const isChildActive = (href: string) => {
    if (href === "/accounting") return pathname === "/accounting";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderNavLinks = (collapsed: boolean, onNavigate?: () => void) => (
    <nav className="flex-1 p-2 space-y-1 overflow-y-auto" aria-label="App sections">
      {activeItems.map((item) => {
        const hasChildren = Boolean(!collapsed && item.children && item.children.length > 0);
        const active = hasChildren ? false : isRouteActive(item.href);
        const parentHighlighted = hasChildren && isRouteActive(item.href);
        const Icon = item.icon;
        const dynamicBadge =
          item.href === "/store/orders" && newOrdersCount > 0
            ? String(newOrdersCount)
            : item.href === "/accounting/team" && pendingInvitesCount > 0
              ? String(pendingInvitesCount)
              : item.href === "/store/products" && lowStockCount > 0
                ? "i"
                : item.badge;
        const hasAlertDot =
          (item.href === "/store/orders" && newOrdersCount > 0) ||
          (item.href === "/accounting/team" && pendingInvitesCount > 0) ||
          (item.href === "/store/products" && lowStockCount > 0);
        return (
          <div key={item.href} className="space-y-0.5">
            {hasChildren ? (
              <button
                type="button"
                onClick={() => setAccountingExpanded((v) => !v)}
                className={`w-full relative flex items-center justify-between px-2.5 py-2 text-xs font-medium rounded-[2px] transition-all duration-150 cursor-pointer ${
                  parentHighlighted
                    ? "bg-[#6B5B7B]/15 text-[#6B5B7B]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)]/40"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                    accountingExpanded ? "rotate-180" : ""
                  }`}
                />
              </button>
            ) : (
              <Link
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
                    title={
                      item.href === "/store/products" && lowStockCount > 0
                        ? `${lowStockCount} product${lowStockCount === 1 ? "" : "s"} low on stock`
                        : undefined
                    }
                    className={`px-1.5 py-0.5 text-[10px] font-mono font-medium tracking-wider rounded-[2px] shrink-0 ${
                      item.href === "/store/products" && lowStockCount > 0
                        ? "bg-[#F2C14E] text-[#28282E] font-bold lowercase"
                        : active || item.href === "/store/orders" || item.href === "/accounting/team"
                          ? "bg-[#F2C14E] text-[#28282E] uppercase"
                          : "bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)] uppercase"
                    }`}
                  >
                    {dynamicBadge}
                  </span>
                )}
              </Link>
            )}

            {hasChildren && accountingExpanded && item.children && (
              <div className="ml-4 pl-2.5 border-l border-[var(--border-subtle)] space-y-0.5 py-0.5">
                {item.children.map((child) => {
                  const childActive = isChildActive(child.href);
                  return (
                    <Link
                      key={child.href}
                      href={child.href}
                      onClick={onNavigate}
                      className={`block px-2 py-1.5 text-[11px] font-medium rounded-[2px] transition-colors ${
                        childActive
                          ? "bg-[#6B5B7B] text-white"
                          : "text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)]/40"
                      }`}
                    >
                      {child.label}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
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
