import React from "react";
import Link from "next/link";
import { ArrowLeft, Calculator } from "lucide-react";

export default function AccountingPlaceholderPage() {
  return (
    <main className="max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="p-8 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-5">
        <div className="flex items-center justify-between">
          <div className="w-10 h-10 rounded-[2px] bg-[#6B5B7B]/10 border border-[#6B5B7B]/20 text-[#6B5B7B] flex items-center justify-center">
            <Calculator className="w-5 h-5" />
          </div>
          <span className="px-2 py-0.5 text-[10px] font-mono font-medium uppercase tracking-wider bg-[#F2C14E] text-[#28282E] rounded-[2px]">
            Coming soon
          </span>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-lg font-bold tracking-tight text-[var(--text-main)]">
            Accounting
          </h1>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            This section is a placeholder for upcoming accounting tools, ledgers, and financial workflows.
          </p>
        </div>

        <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center gap-3">
          <Link
            href="/dashboard"
            className="px-3.5 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-main)] inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard</span>
          </Link>
          <Link
            href="/whatsapp"
            className="px-3.5 py-1.5 text-xs font-medium rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white transition-colors"
          >
            Go to WhatsApp Manager
          </Link>
        </div>
      </div>
    </main>
  );
}
