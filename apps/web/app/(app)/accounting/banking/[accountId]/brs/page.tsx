import { BankingBrsView } from "@/components/accounting/banking-brs-view";

export default async function BankingBrsPage({
  params,
  searchParams,
}: {
  params: Promise<{ accountId: string }>;
  searchParams: Promise<{ asOf?: string }>;
}) {
  const { accountId } = await params;
  const sp = await searchParams;
  return <BankingBrsView accountId={accountId} initialAsOf={sp.asOf} />;
}
