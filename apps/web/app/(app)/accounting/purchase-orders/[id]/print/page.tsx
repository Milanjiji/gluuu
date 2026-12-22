import React, { Suspense } from "react";
import { PurchaseOrderDetail } from "@/components/accounting/purchase-order-detail";

async function PurchaseOrderPrintContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PurchaseOrderDetail orderId={id} autoPrint />;
}

export default function PurchaseOrderPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <PurchaseOrderPrintContent params={params} />
    </Suspense>
  );
}
