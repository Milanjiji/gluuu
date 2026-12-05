import React, { Suspense } from "react";
import { InvoiceDetail } from "@/components/accounting/invoice-detail";

async function InvoicePrintContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <InvoiceDetail invoiceId={id} printMode />;
}

export default function InvoicePrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <InvoicePrintContent params={params} />
    </Suspense>
  );
}
