"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, Settings } from "lucide-react";

export interface PoBusinessSettings {
  business_name?: string | null;
  business_address?: string | null;
  business_gstin?: string | null;
  business_phone?: string | null;
  business_email?: string | null;
  business_state?: string | null;
  business_logo_url?: string | null;
  order_default_terms?: string | null;
}

export function getMissingBusinessDetails(settings: PoBusinessSettings | null): string[] {
  if (!settings) return ["Business Name", "Business Address", "Company Logo"];
  const missing: string[] = [];
  if (!settings.business_name?.trim()) missing.push("Business Name");
  if (!settings.business_address?.trim()) missing.push("Business Address");
  if (!settings.business_logo_url?.trim()) missing.push("Company Logo");
  return missing;
}

export function BusinessDetailsWarningBanner({
  settings,
}: {
  settings: PoBusinessSettings | null;
}) {
  const missing = getMissingBusinessDetails(settings);
  if (missing.length === 0) return null;

  return (
    <div className="p-3.5 rounded-[2px] border border-[#F2C14E] bg-[#FEF9EC] text-[#28282E] flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <AlertTriangle className="w-4 h-4 text-[#B8891B] shrink-0 mt-0.5" />
        <div className="text-xs space-y-0.5">
          <p className="font-semibold">
            Your business details haven&apos;t been set up completely yet
          </p>
          <p className="text-[#555562]">
            Missing: <span className="font-medium">{missing.join(", ")}</span>. Add them in Business Settings so your logo, name, and address appear automatically on Purchase Orders.
          </p>
        </div>
      </div>
      <Link
        href="/accounting/settings"
        className="px-3 py-1.5 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors"
      >
        <Settings className="w-3.5 h-3.5" />
        <span>Set up Business Details</span>
      </Link>
    </div>
  );
}

export function PoStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    draft: "bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)]",
    confirmed: "bg-[#F4F0F7] text-[#6B5B7B] border border-[#6B5B7B]/40",
    closed: "bg-emerald-500/10 text-emerald-700 border border-emerald-500/30",
    cancelled: "bg-rose-500/10 text-rose-700 border border-rose-500/30",
  };
  return (
    <span
      className={`px-2 py-0.5 text-[11px] font-medium uppercase rounded-[2px] ${
        styles[status] || styles.draft
      }`}
    >
      {status}
    </span>
  );
}
