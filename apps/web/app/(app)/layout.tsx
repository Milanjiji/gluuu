import React, { Suspense } from "react";
import Header from "@/components/header";
import AppSidebar from "@/components/app-sidebar";
import { OnboardingGate } from "@/components/accounting/onboarding-gate";

export default function AppShellLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="h-screen print:h-auto bg-[var(--bg-page)] text-[var(--text-main)] transition-colors duration-200 flex flex-col print:block overflow-hidden print:overflow-visible">
      <OnboardingGate />
      <div className="print:hidden">
        <Suspense fallback={<div className="h-16 shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]" />}>
          <Header />
        </Suspense>
      </div>
      <div className="flex-1 min-h-0 flex flex-col md:flex-row print:block">
        <div className="shrink-0 md:flex md:h-full print:hidden">
          <Suspense fallback={null}>
            <AppSidebar />
          </Suspense>
        </div>
        <div className="flex-1 min-w-0 min-h-0 flex flex-col print:block overflow-y-auto print:overflow-visible">
          <Suspense fallback={null}>{children}</Suspense>
        </div>
      </div>
    </div>
  );
}
