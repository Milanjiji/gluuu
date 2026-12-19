import React from "react";
import Link from "next/link";
import { Store, Palette, Package, ShoppingBag } from "lucide-react";

export default function StoreHomePage() {
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-2.5">
        <Store className="w-5 h-5 text-[#6B5B7B]" />
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-main)]">Online Store</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Publish a clean product showcase page for your customers with direct WhatsApp contact.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          href="/store/design"
          className="p-5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] rounded-[2px] space-y-2 transition-colors"
        >
          <div className="flex items-center gap-2 text-[#6B5B7B] font-semibold text-sm">
            <Palette className="w-4 h-4" />
            <span>Manage store design</span>
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Choose your store link, hero image, welcome text, WhatsApp button, ordering settings, and publish status.
          </p>
        </Link>

        <Link
          href="/store/products"
          className="p-5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] rounded-[2px] space-y-2 transition-colors"
        >
          <div className="flex items-center gap-2 text-[#6B5B7B] font-semibold text-sm">
            <Package className="w-4 h-4" />
            <span>Manage store products</span>
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Pick which active items appear in your store, upload product photos, and set display order.
          </p>
        </Link>

        <Link
          href="/store/orders"
          className="p-5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] rounded-[2px] space-y-2 transition-colors"
        >
          <div className="flex items-center gap-2 text-[#6B5B7B] font-semibold text-sm">
            <ShoppingBag className="w-4 h-4" />
            <span>Online orders</span>
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Review incoming customer orders, confirm them into sales orders, and create invoices.
          </p>
        </Link>
      </div>
    </div>
  );
}
