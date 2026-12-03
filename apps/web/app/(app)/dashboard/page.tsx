"use client";

import React from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  ArrowRight,
  Calculator,
  Home,
  MessageSquare,
} from "lucide-react";

export default function DashboardPage() {
  const { data: session } = useSession();
  const displayName =
    session?.user?.name || session?.user?.email || "there";

  return (
    <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Welcome Banner */}
      <section className="p-6 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
        <div className="inline-flex items-center gap-2 px-2 py-0.5 rounded-[2px] bg-[#6B5B7B]/10 border border-[#6B5B7B]/20 text-[#6B5B7B] text-[11px] font-mono font-medium uppercase tracking-wider">
          <Home className="w-3 h-3" />
          <span>Dashboard</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
          Welcome back, {displayName}
        </h1>
        <p className="text-xs text-[var(--text-muted)] max-w-xl leading-relaxed">
          Select a workspace section below or use the sidebar to switch between tools.
        </p>
      </section>

      {/* Section Cards */}
      <section className="space-y-3">
        <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Sections
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* WhatsApp Manager Card */}
          <Link
            href="/whatsapp"
            className="group p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] transition-colors duration-150 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center shadow-xs">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <span className="px-2 py-0.5 text-[10px] font-mono font-medium uppercase tracking-wider bg-emerald-500/10 text-emerald-600 rounded-[2px]">
                  Active
                </span>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-main)] group-hover:text-[#6B5B7B] transition-colors">
                  WhatsApp Manager
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                  Link and manage multiple WhatsApp accounts, sync chats, and message in real time.
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs font-semibold text-[#6B5B7B]">
              <span>Open WhatsApp Manager</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
            </div>
          </Link>

          {/* Accounting Placeholder Card */}
          <Link
            href="/accounting"
            className="group p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] transition-colors duration-150 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] flex items-center justify-center">
                  <Calculator className="w-4 h-4" />
                </div>
                <span className="px-2 py-0.5 text-[10px] font-mono font-medium uppercase tracking-wider bg-[#F2C14E] text-[#28282E] rounded-[2px]">
                  Coming soon
                </span>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-main)] group-hover:text-[#6B5B7B] transition-colors">
                  Accounting
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                  Ledgers, invoicing, and expense tracking are planned for an upcoming release.
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs font-medium text-[var(--text-muted)] group-hover:text-[var(--text-main)] transition-colors">
              <span>View section status</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
            </div>
          </Link>
        </div>
      </section>
    </main>
  );
}
