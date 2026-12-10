import React from "react";
import { BillEditor } from "@/components/accounting/bill-editor";

export default async function EditBillPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <BillEditor billId={id} />;
}
