import { CreditNoteDetail } from "@/components/accounting/credit-note-detail";

export default async function PrintCreditNotePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CreditNoteDetail creditNoteId={id} printMode />;
}
