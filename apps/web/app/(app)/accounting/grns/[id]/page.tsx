import React, { Suspense } from "react";
import { GrnDetail } from "@/components/accounting/grn-detail";

async function GrnDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GrnDetail grnId={id} />;
}

export default function GrnDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <GrnDetailContent params={params} />
    </Suspense>
  );
}
