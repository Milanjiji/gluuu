import Link from "next/link";
import React from "react";

interface AuthCardProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function AuthCard({ title, subtitle, children }: AuthCardProps) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-page)] px-4 py-10">
      <div className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-sm p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <Link href="/login" className="inline-flex items-center gap-2.5 group">
            <div className="w-8 h-8 bg-[#6B5B7B] rounded-[2px] flex items-center justify-center text-white font-bold text-sm">
              G
            </div>
            <span className="font-semibold tracking-tight text-sm text-[var(--text-main)]">
              GLUUU
            </span>
          </Link>
          <h1 className="text-lg font-semibold text-[var(--text-main)] pt-1">{title}</h1>
          {subtitle ? (
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">{subtitle}</p>
          ) : null}
        </div>
        {children}
      </div>
    </div>
  );
}
