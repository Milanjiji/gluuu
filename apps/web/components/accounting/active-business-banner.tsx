"use client";

import React, { useState } from "react";
import { Building2, ArrowLeftRight } from "lucide-react";
import {
  invalidateActiveBusinessCache,
  useActiveBusinessRole,
} from "@/components/accounting/use-active-business-role";

export function ActiveBusinessBanner() {
  const { activeBusiness, businesses } = useActiveBusinessRole();
  const [switching, setSwitching] = useState(false);

  if (!activeBusiness || activeBusiness.isOwnBusiness) {
    return null;
  }

  const ownBusiness = businesses.find((b) => b.isOwnBusiness);
  const roleLabel =
    activeBusiness.role === "accountant"
      ? "Accountant"
      : activeBusiness.role === "staff"
      ? "Staff"
      : "Owner";

  const handleSwitchBack = async () => {
    if (!ownBusiness || switching) return;
    setSwitching(true);
    try {
      const res = await fetch("/api/team/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId: ownBusiness.businessId }),
      });
      if (res.ok) {
        invalidateActiveBusinessCache();
        window.location.reload();
      }
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div
      role="status"
      className="print:hidden shrink-0 border-b border-[#F2C14E]/50 bg-[#FEF9EC] dark:bg-[#2C2535] px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#28282E] dark:text-[var(--text-main)]"
    >
      <div className="flex items-center gap-2 font-medium">
        <Building2 className="w-3.5 h-3.5 text-[#6B5B7B] shrink-0" />
        <span>
          You are working in{" "}
          <strong className="font-semibold">
            {activeBusiness.ownerLabel || "another business"}
          </strong>{" "}
          as <strong className="font-semibold">{roleLabel}</strong>
        </span>
      </div>
      {ownBusiness ? (
        <button
          type="button"
          onClick={handleSwitchBack}
          disabled={switching}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] border border-[#6B5B7B] bg-[var(--bg-surface)] text-[#6B5B7B] hover:bg-[#6B5B7B] hover:text-white font-medium transition-colors cursor-pointer disabled:opacity-50"
        >
          <ArrowLeftRight className="w-3 h-3" />
          <span>{switching ? "Switching..." : "Switch to my business"}</span>
        </button>
      ) : null}
    </div>
  );
}
