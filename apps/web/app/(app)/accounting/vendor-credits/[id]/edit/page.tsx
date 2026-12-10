import { VendorCreditEditor } from "@/components/accounting/vendor-credit-editor";

export default async function EditVendorCreditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <VendorCreditEditor vendorCreditId={id} />;
}
