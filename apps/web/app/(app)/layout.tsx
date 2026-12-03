import React from "react";
import Header from "@/components/header";
import AppSidebar from "@/components/app-sidebar";

export default function AppShellLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="h-screen bg-[var(--bg-page)] text-[var(--text-main)] transition-colors duration-200 flex flex-col overflow-hidden">
      <Header />
      <div className="flex-1 min-h-0 flex flex-col md:flex-row">
        <AppSidebar />
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
}
