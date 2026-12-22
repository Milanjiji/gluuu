import React, { Suspense } from "react";
import { PurchaseOrderEditor } from "@/components/accounting/purchase-order-editor";

async function EditPurchaseOrderContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PurchaseOrderEditor orderId={id} />;
}

export default function EditPurchaseOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <EditPurchaseOrderContent params={params} />
    </Suspense>
  );
}
