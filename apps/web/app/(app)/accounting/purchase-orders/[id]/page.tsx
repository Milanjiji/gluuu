import React, { Suspense } from "react";
import { PurchaseOrderDetail } from "@/components/accounting/purchase-order-detail";

async function PurchaseOrderDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PurchaseOrderDetail orderId={id} />;
}

export default function PurchaseOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <PurchaseOrderDetailContent params={params} />
    </Suspense>
  );
}
