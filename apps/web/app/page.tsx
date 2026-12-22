import Link from "next/link";
import { ArrowRight, Layers, Package, Receipt, ShieldCheck, Store } from "lucide-react";
import { HomeAuthButton } from "@/components/home-auth-button";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)]">
      {/* Top Bar */}
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="gluuu" className="w-8 h-8 object-contain" />
            <span className="text-lg font-extrabold tracking-tight text-[var(--text-main)]">
              gluuu
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/design-template"
              className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] inline-flex items-center gap-1.5 transition-colors"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Design Template</span>
            </Link>
            <HomeAuthButton />
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1 flex items-center">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 w-full">
          <div className="max-w-2xl space-y-6">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="gluuu" className="w-14 h-14 object-contain" />
              <div>
                <span className="inline-block px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider rounded-[2px] bg-[#F4F0F7] dark:bg-[#2C2535] text-[#6B5B7B] border border-[#6B5B7B]/30">
                  Business Operations Suite
                </span>
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-main)] mt-1">
                  gluuu
                </h1>
              </div>
            </div>

            <p className="text-base sm:text-lg text-[var(--text-muted)] leading-relaxed">
              Run counter billing, purchase orders, GRN &amp; stock valuation, double-entry accounting, online store orders, and WhatsApp reminders from one unified workspace.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/dashboard"
                className="px-5 py-2.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/billing"
                className="px-4 py-2.5 rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
              >
                <Receipt className="w-4 h-4" />
                <span>Counter Billing</span>
              </Link>
              <Link
                href="/design-template"
                className="px-4 py-2.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-sm font-medium text-[var(--text-main)] inline-flex items-center gap-2 transition-colors"
              >
                <Layers className="w-4 h-4" />
                <span>View Design Template</span>
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-6">
              <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1.5">
                <Package className="w-4 h-4 text-[#6B5B7B]" />
                <h2 className="text-xs font-semibold text-[var(--text-main)]">
                  PO, GRN &amp; Inventory
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Track purchase orders, goods received notes, and weighted-average stock value.
                </p>
              </div>
              <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1.5">
                <ShieldCheck className="w-4 h-4 text-[#6B5B7B]" />
                <h2 className="text-xs font-semibold text-[var(--text-main)]">
                  Ledger &amp; GST Ready
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Immutable integer-paise postings, trial balance, P&amp;L, and bank reconciliation.
                </p>
              </div>
              <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1.5">
                <Store className="w-4 h-4 text-[#6B5B7B]" />
                <h2 className="text-xs font-semibold text-[var(--text-main)]">
                  POS &amp; Online Store
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Fast counter checkout, public storefront, and WhatsApp payment reminders.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
