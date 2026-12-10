import { BankingWorkspace } from "@/components/accounting/banking-workspace";

export default async function BankingAccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ accountId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { accountId } = await params;
  const sp = await searchParams;
  return <BankingWorkspace accountId={accountId} initialTab={sp.tab} />;
}
