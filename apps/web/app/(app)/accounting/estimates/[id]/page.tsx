import { EstimateDetail } from "@/components/accounting/estimate-detail";

export default async function EstimateDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ print?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  return <EstimateDetail estimateId={id} printMode={sp.print === "1"} />;
}
