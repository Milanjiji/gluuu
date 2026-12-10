import { RecurringDetail } from "@/components/accounting/recurring-detail";

export default async function RecurringDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RecurringDetail profileId={id} />;
}
