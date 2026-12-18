"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { Moon, Sun, Bell, MessageSquare, Layers, LogOut, Settings } from "lucide-react";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import {
  invalidateActiveBusinessCache,
  useActiveBusinessRole,
} from "@/components/accounting/use-active-business-role";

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

  const navLinks = [
    { href: "/", label: "Design System & Showcase", icon: Layers },
    { href: "/whatsapp", label: "WhatsApp Manager", icon: MessageSquare },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
      <div className="w-full px-3 sm:px-4 h-16 flex items-center justify-between gap-4">
        {/* Logo & Brand Identity */}
        <Link href="/" className="flex items-center gap-3 group">
          <div className="w-8 h-8 bg-[#6B5B7B] rounded-[2px] flex items-center justify-center text-white font-bold text-sm shadow-sm ring-1 ring-[#28282E]/10 group-hover:bg-[#8E7D9F] transition-colors">
            G
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold tracking-tight text-sm text-[var(--text-main)]">GLUUU</span>
              <span className="px-1.5 py-0.5 text-[10px] font-mono font-medium uppercase tracking-wider bg-[#F2C14E] text-[#28282E] rounded-[2px]">
                2PX RADIUS
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] hidden sm:block">
              Web Application Platform
            </p>
          </div>
        </Link>

        {/* Navigation Links */}
        <nav className="flex items-center space-x-1">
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

          {/* Notifications Button */}
          <button
            type="button"
            className="relative p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
            title="Notifications"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#F2C14E] rounded-full ring-2 ring-[var(--bg-surface)]"></span>
          </button>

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
