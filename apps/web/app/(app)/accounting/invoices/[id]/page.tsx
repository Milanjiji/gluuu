import React, { Suspense } from "react";
import { InvoiceDetail } from "@/components/accounting/invoice-detail";

async function InvoiceDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <InvoiceDetail invoiceId={id} />;
}

export default function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <InvoiceDetailContent params={params} />
    </Suspense>
  );
}
