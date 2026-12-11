import React from "react";
import { AccountingAuditManager } from "@/components/accounting/accounting-audit";

export default function AccountingAuditPage() {
  return (
    <div className="space-y-4 px-4 py-4 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-base font-bold text-[var(--text-main)]">Audit trail</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Immutable record of every accounting change. Owner-only.
        </p>
      </div>
      <AccountingAuditManager />
    </div>
  );
}
