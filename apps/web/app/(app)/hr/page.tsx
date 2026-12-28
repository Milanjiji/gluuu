"use client";

import React from "react";
import Link from "next/link";
import { Users } from "lucide-react";

export default function HrHubPage() {
  return (
    <div className="w-full p-6 max-w-5xl mx-auto space-y-4">
      <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-6 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-main)]">
              Employees &amp; HR Hub
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Dedicated workspace for employee directory, attendance, leave tracking &amp; payroll.
            </p>
          </div>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Full HR &amp; Payroll modules are queued next after the Marketing &amp; CRM suite. For app login roles &amp; permissions right now, manage your team under{" "}
          <Link href="/accounting/team" className="text-[#6B5B7B] underline font-medium">
            Team &amp; Roles
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
