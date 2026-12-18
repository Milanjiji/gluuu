import React, { Suspense } from "react";
import { AccountingSubNav } from "@/components/accounting/accounting-sub-nav";
import { ActiveBusinessBanner } from "@/components/accounting/active-business-banner";

export default function AccountingLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <Suspense fallback={null}>
        <ActiveBusinessBanner />
      </Suspense>
      <Suspense fallback={<div className="h-11 shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]" />}>
        <AccountingSubNav />
      </Suspense>
      <div className="flex-1 min-h-0">
        <Suspense fallback={null}>{children}</Suspense>
      </div>
    </div>
  );
}
