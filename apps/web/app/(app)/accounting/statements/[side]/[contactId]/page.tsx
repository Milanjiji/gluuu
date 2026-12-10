import { notFound } from "next/navigation";
import { PartyStatementView } from "@/components/accounting/party-statement-view";

export default async function PartyStatementPage({
  params,
}: {
  params: Promise<{ side: string; contactId: string }>;
}) {
  const { side, contactId } = await params;
  if (side !== "receivable" && side !== "payable") {
    notFound();
  }
  return <PartyStatementView side={side} contactId={contactId} />;
}
