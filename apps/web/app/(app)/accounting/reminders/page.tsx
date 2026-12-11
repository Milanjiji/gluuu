import React, { Suspense } from "react";
import { RemindersManager } from "@/components/accounting/reminders-manager";

export default function RemindersPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[var(--text-muted)]">Loading reminders...</div>}>
      <RemindersManager />
    </Suspense>
  );
}
