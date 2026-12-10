import React from "react";
import { BillDetail } from "@/components/accounting/bill-detail";

export default async function BillDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <BillDetail billId={id} />;
}
