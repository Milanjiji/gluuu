import React, { Suspense } from "react";
import Header from "@/components/header";
import AppSidebar from "@/components/app-sidebar";

export default function AppShellLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="h-screen bg-[var(--bg-page)] text-[var(--text-main)] transition-colors duration-200 flex flex-col overflow-hidden">
      <Suspense fallback={<div className="h-16 shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]" />}>
        <Header />
      </Suspense>
      <div className="flex-1 min-h-0 flex flex-col md:flex-row">
        <Suspense fallback={null}>
          <AppSidebar />
        </Suspense>
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-y-auto">
          <Suspense fallback={null}>{children}</Suspense>
        </div>
      </div>
    </div>
  );
}
