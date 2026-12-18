import React, { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { InviteAcceptClient } from "@/components/accounting/invite-accept-client";

async function InviteContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <InviteAcceptClient token={token} />;
}

export default function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <AuthCard title="Team invitation">
      <Suspense fallback={<p className="text-xs text-[var(--text-muted)]">Loading invitation...</p>}>
        <InviteContent params={params} />
      </Suspense>
    </AuthCard>
  );
}
