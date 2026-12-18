"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";
import {
  Users,
  Package,
  ClipboardList,
  ClipboardCheck,
  ShoppingBag,
  Repeat,
  FileText,
  FileCheck2,
  FileMinus,
  FileOutput,
  CreditCard,
  Landmark,
  Bell,
  Receipt,
  BarChart3,
  BookOpen,
  CalendarDays,
  FileSpreadsheet,
  FileCheck,
  Layers,
  Settings,
  ScrollText,
  UserPlus,
} from "lucide-react";

interface SubNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  disabled?: boolean;
}

const SUB_NAV_ITEMS: SubNavItem[] = [
  { href: "/accounting/customers", label: "Customers", icon: Users },
  { href: "/accounting/items", label: "Items", icon: Package },
  { href: "/accounting/estimates", label: "Estimates", icon: ClipboardList },
  { href: "/accounting/sales-orders", label: "Sales orders", icon: ShoppingBag },
  { href: "/accounting/purchase-orders", label: "Purchase orders", icon: ClipboardCheck },
  { href: "/accounting/recurring", label: "Recurring", icon: Repeat },
  { href: "/accounting/invoices", label: "Invoices", icon: FileText },
  { href: "/accounting/credit-notes", label: "Credit notes", icon: FileMinus },
  { href: "/accounting/bills", label: "Bills", icon: FileCheck2 },
  { href: "/accounting/vendor-credits", label: "Vendor credits", icon: FileOutput },
  { href: "/accounting/payments", label: "Payments", icon: CreditCard },
  { href: "/accounting/reminders", label: "Reminders", icon: Bell },
  { href: "/accounting/banking", label: "Banking", icon: Landmark },
  { href: "/accounting/expenses", label: "Expenses", icon: Receipt },
  { href: "/accounting/reports", label: "Reports", icon: BarChart3 },
  { href: "/accounting/gst", label: "GST", icon: FileCheck },
  { href: "/accounting/voucher-register", label: "Voucher register", icon: FileSpreadsheet },
  { href: "/accounting/day-book", label: "Day book", icon: CalendarDays },
  { href: "/accounting/journal", label: "Journal", icon: BookOpen },
  { href: "/accounting/accounts", label: "Chart of accounts", icon: Layers },
  { href: "/accounting/audit", label: "Audit trail", icon: ScrollText },
  { href: "/accounting/team", label: "Team", icon: UserPlus },
  { href: "/accounting/settings", label: "Settings", icon: Settings },
];

export function AccountingSubNav() {
  const pathname = usePathname();
  const { role } = useActiveBusinessRole();
  const visibleItems = SUB_NAV_ITEMS.filter(
    (item) => item.href !== "/accounting/audit" || role === "owner"
  );

  return (
    <div className="shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 sm:px-6 lg:px-8">
      <nav
        className="flex items-center gap-1 overflow-x-auto py-2"
        aria-label="Accounting sections"
      >
        {visibleItems.map((item) => {
          const Icon = item.icon;
          if (item.disabled) {
            return (
              <span
                key={item.href}
                aria-disabled="true"
                className="px-3 py-1.5 text-xs font-medium rounded-[2px] inline-flex items-center gap-1.5 text-[var(--text-faint)] pointer-events-none select-none shrink-0"
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                <span className="px-1 py-0.2 text-[9px] font-mono uppercase tracking-wider rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-faint)]">
                  Soon
                </span>
              </span>
            );
          }

          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`px-3 py-1.5 text-xs font-medium rounded-[2px] transition-all duration-150 inline-flex items-center gap-1.5 shrink-0 ${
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
    </div>
  );
}
