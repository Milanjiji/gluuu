import { CreditNoteEditor } from "@/components/accounting/credit-note-editor";

export default async function EditCreditNotePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CreditNoteEditor creditNoteId={id} />;
}
