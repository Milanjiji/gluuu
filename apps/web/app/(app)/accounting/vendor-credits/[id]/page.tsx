import { VendorCreditDetail } from "@/components/accounting/vendor-credit-detail";

export default async function VendorCreditDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <VendorCreditDetail vendorCreditId={id} />;
}
