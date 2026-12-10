import { RecurringEditor } from "@/components/accounting/recurring-editor";

export default async function NewRecurringPage({
  searchParams,
}: {
  searchParams: Promise<{ fromInvoice?: string; fromExpense?: string }>;
}) {
  const sp = await searchParams;
  return (
    <RecurringEditor
      fromInvoiceId={sp.fromInvoice}
      fromExpenseId={sp.fromExpense}
    />
  );
}
