import { EstimateEditor } from "@/components/accounting/estimate-editor";

export default async function EditEstimatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EstimateEditor estimateId={id} />;
}
