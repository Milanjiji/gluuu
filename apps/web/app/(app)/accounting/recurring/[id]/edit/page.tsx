import { RecurringEditor } from "@/components/accounting/recurring-editor";

export default async function EditRecurringPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RecurringEditor profileId={id} />;
}
