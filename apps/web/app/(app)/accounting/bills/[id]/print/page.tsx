import React, { Suspense } from "react";
import { BillDetail } from "@/components/accounting/bill-detail";

async function BillPrintContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <BillDetail billId={id} printMode />;
}

export default function BillPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <BillPrintContent params={params} />
    </Suspense>
  );
}
