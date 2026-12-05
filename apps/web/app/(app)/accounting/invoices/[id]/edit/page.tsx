import React, { Suspense } from "react";
import { InvoiceEditor } from "@/components/accounting/invoice-editor";

async function EditInvoiceContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <InvoiceEditor invoiceId={id} />;
}

export default function EditInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <EditInvoiceContent params={params} />
    </Suspense>
  );
}
