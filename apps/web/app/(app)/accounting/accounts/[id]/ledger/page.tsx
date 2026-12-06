import React, { Suspense } from "react";
import { AccountLedgerView } from "@/components/accounting/account-ledger-view";

async function AccountLedgerContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AccountLedgerView accountId={id} />;
}

export default function AccountLedgerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 text-xs text-[var(--text-muted)]">
          Loading account ledger...
        </div>
      }
    >
      <AccountLedgerContent params={params} />
    </Suspense>
  );
}
