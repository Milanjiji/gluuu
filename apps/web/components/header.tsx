"use client";

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { Moon, Sun, Bell, MessageSquare, Layers, LogOut, Settings, Check, X, Calculator, Megaphone, Users } from "lucide-react";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import {
  invalidateActiveBusinessCache,
  useActiveBusinessRole,
} from "@/components/accounting/use-active-business-role";
import { MediatorHeaderDropdown } from "@/components/outbox/mediator-header-dropdown";

function subscribe(callback: () => void) {
  if (typeof document === "undefined") return () => {};
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

function getSnapshot() {
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark");
}

function getServerSnapshot() {
  return false;
}

export default function Header() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const isDark = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const { activeBusiness, businesses } = useActiveBusinessRole();

  interface HeaderInvite {
    id: string;
    business_name: string;
    role: string;
    custom_role_name: string | null;
  }
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifInvites, setNotifInvites] = useState<HeaderInvite[]>([]);
  const [notifBusyId, setNotifBusyId] = useState<string | null>(null);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(async () => {
    if (!session?.user) {
      setNotifInvites([]);
      return;
    }
    try {
      const res = await fetch("/api/team/invites/my", { cache: "no-store" });
      if (res.ok) {
        const d = (await res.json()) as { invites?: HeaderInvite[] };
        setNotifInvites(d.invites ?? []);
      }
    } catch {}
  }, [session?.user]);

  useEffect(() => {
    const initTimer = window.setTimeout(() => void loadNotifications(), 0);
    const onUpdated = () => void loadNotifications();
    window.addEventListener("gluuu:invites-updated", onUpdated);
    const timer = window.setInterval(() => void loadNotifications(), 30_000);
    return () => {
      window.clearTimeout(initTimer);
      window.removeEventListener("gluuu:invites-updated", onUpdated);
      window.clearInterval(timer);
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (!notifOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    window.addEventListener("mousedown", onClickOutside);
    return () => window.removeEventListener("mousedown", onClickOutside);
  }, [notifOpen]);

  const handleNotifInviteAction = async (inviteId: string, action: "accept" | "decline") => {
    setNotifBusyId(inviteId);
    try {
      const res = await fetch("/api/team/invites/my", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteId, action }),
      });
      if (res.ok) {
        window.dispatchEvent(new Event("gluuu:invites-updated"));
        if (action === "accept") {
          setNotifOpen(false);
          window.location.reload();
        } else {
          setNotifInvites((prev) => prev.filter((i) => i.id !== inviteId));
        }
      }
    } finally {
      setNotifBusyId(null);
    }
  };

  const handleSwitchBusiness = async (businessId: string) => {
    if (!businessId || businessId === activeBusiness?.id) return;
    const res = await fetch("/api/team/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ businessId }),
    });
    if (res.ok) {
      invalidateActiveBusinessCache();
      window.location.reload();
    }
  };

  const userName = session?.user?.name || session?.user?.email || "Account";
  const userImage = session?.user?.image;
  const initials = userName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "U";

  const toggleTheme = () => {
    const nextDark = !isDark;
    if (nextDark) {
      document.documentElement.classList.add("dark");
      try { localStorage.setItem("theme", "dark"); } catch {}
    } else {
      document.documentElement.classList.remove("dark");
      try { localStorage.setItem("theme", "light"); } catch {}
    }
  };

  const isMarketingArea = pathname.startsWith("/marketing");
  const isHrArea = pathname.startsWith("/hr");
  const isAccountingArea = !isMarketingArea && !isHrArea && pathname !== "/design-template" && pathname !== "/whatsapp";

  const suiteLinks = [
    { href: "/dashboard", label: "Accounting", icon: Calculator, active: isAccountingArea },
    { href: "/marketing", label: "Marketing", icon: Megaphone, active: isMarketingArea },
    { href: "/hr", label: "HR", icon: Users, active: isHrArea },
  ];

  const navLinks = [
    { href: "/design-template", label: "Design System & Showcase", icon: Layers },
    { href: "/whatsapp", label: "WhatsApp Manager", icon: MessageSquare },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
      <div className="w-full px-3 sm:px-4 h-16 flex items-center justify-between gap-4">
        {/* Logo & Brand Identity */}
        <Link href="/" className="flex items-center gap-2.5 group">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="gluuu"
            className="w-8 h-8 object-contain transition-transform duration-150 group-hover:scale-105"
          />
          <span className="font-bold tracking-tight text-base text-[var(--text-main)]">gluuu</span>
        </Link>

        {/* Suite Switcher: Accounting | Marketing | HR */}
        <div className="flex items-center gap-1 border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1 rounded-[2px]">
          {suiteLinks.map((s) => {
            const Icon = s.icon;
            return (
              <Link
                key={s.href}
                href={s.href}
                className={`px-3 py-1.5 text-xs font-medium rounded-[2px] transition-all duration-150 inline-flex items-center gap-1.5 ${
                  s.active
                    ? "bg-[#F2C14E] text-[#28282E] shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)]/40"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{s.label}</span>
              </Link>
            );
          })}
        </div>

        {/* Navigation Links */}
        <nav className="hidden lg:flex items-center space-x-1">
          {navLinks.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3 py-1.5 text-xs font-medium rounded-[2px] transition-all duration-150 inline-flex items-center gap-1.5 ${
                  isActive
                    ? "bg-[#6B5B7B] text-white shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)]/40"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Action Tools: Business Switcher, Theme Toggle, Notifications, Profile */}
        <div className="flex items-center gap-2">
          {session?.user && businesses.length > 1 && activeBusiness ? (
            <div className="min-w-[170px] max-w-[230px]">
              <AccountingSelect
                ariaLabel="Active business"
                value={activeBusiness.id}
                onChange={handleSwitchBusiness}
                options={businesses.map((b) => ({
                  value: b.businessId,
                  label: `${b.isOwnBusiness ? "My business" : b.ownerLabel} (${b.role})`,
                }))}
              />
            </div>
          ) : null}
          {/* Theme Toggle Button */}
          <button
            onClick={toggleTheme}
            type="button"
            className="p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer"
            title={isDark ? "Switch to Light Mode" : "Switch to Charcoal Dark Mode"}
          >
            {isDark ? <Sun className="w-4 h-4 text-[#F2C14E]" /> : <Moon className="w-4 h-4 text-[#6B5B7B]" />}
          </button>

          {/* Global Share Mediator Dropdown */}
          <MediatorHeaderDropdown signedIn={Boolean(session?.user)} />

          {/* Notifications Button & Dropdown */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                void loadNotifications();
              }}
              className="relative p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
              title="Notifications"
              aria-expanded={notifOpen}
            >
              <Bell className="w-4 h-4" />
              {notifInvites.length > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#F2C14E] rounded-full ring-2 ring-[var(--bg-surface)]" />
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg z-50">
                <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--border-subtle)]">
                  <span className="text-xs font-semibold text-[var(--text-main)]">Notifications</span>
                  {notifInvites.length > 0 && (
                    <span className="rounded-[2px] bg-[#F2C14E] text-[#28282E] px-1.5 py-0.5 text-[10px] font-semibold">
                      {notifInvites.length}
                    </span>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                  {notifInvites.length === 0 ? (
                    <div className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">
                      You&apos;re all caught up.
                    </div>
                  ) : (
                    notifInvites.map((inv) => (
                      <div key={inv.id} className="p-3 space-y-2">
                        <div>
                          <p className="text-xs font-medium text-[var(--text-main)]">
                            Team invitation from {inv.business_name}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            Role: {inv.custom_role_name ? `${inv.custom_role_name} (${inv.role})` : inv.role}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={notifBusyId === inv.id}
                            onClick={() => handleNotifInviteAction(inv.id, "accept")}
                            className="inline-flex items-center gap-1 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] px-2.5 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3 h-3" />
                            Accept
                          </button>
                          <button
                            type="button"
                            disabled={notifBusyId === inv.id}
                            onClick={() => handleNotifInviteAction(inv.id, "decline")}
                            className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--border-subtle)] hover:bg-[#6B5B7B]/10 px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)] cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-3 h-3" />
                            Decline
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <div className="px-3 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/40">
                  <Link
                    href="/accounting/team"
                    onClick={() => setNotifOpen(false)}
                    className="block text-center text-[11px] font-medium text-[#6B5B7B] hover:underline"
                  >
                    Open Team &amp; Roles
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* User Profile Pill & Auth Actions */}
          <div className="flex items-center gap-2 pl-2 border-l border-[var(--border-subtle)]">
            {session?.user ? (
              <>
                <Link
                  href="/settings"
                  className="flex items-center gap-2 px-1.5 py-1 rounded-[2px] hover:bg-[var(--border-subtle)]/40 transition-colors"
                  title="Account settings"
                >
                  {userImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={userImage}
                      alt={userName}
                      className="w-7 h-7 rounded-full object-cover ring-1 ring-[var(--border-subtle)]"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-[2px] bg-[#28282E] text-[#F2C14E] flex items-center justify-center font-bold text-xs ring-1 ring-[var(--border-subtle)]">
                      {initials}
                    </div>
                  )}
                  <span className="text-xs font-medium hidden lg:inline-block text-[var(--text-main)] max-w-[140px] truncate">
                    {userName}
                  </span>
                  <Settings className="w-3.5 h-3.5 text-[var(--text-muted)] hidden sm:inline-block" />
                </Link>
                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: "/login" })}
                  className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Log out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Log out</span>
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-medium transition-colors"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
