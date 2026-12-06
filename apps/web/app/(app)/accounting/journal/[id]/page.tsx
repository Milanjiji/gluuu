import React, { Suspense } from "react";
import { JournalEntryDetail } from "@/components/accounting/journal-entry-detail";

async function JournalEntryDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <JournalEntryDetail entryId={id} />;
}

export default function JournalEntryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 text-xs text-[var(--text-muted)]">
          Loading journal entry...
        </div>
      }
    >
      <JournalEntryDetailContent params={params} />
    </Suspense>
  );
}
