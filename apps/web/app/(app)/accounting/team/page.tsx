import React from "react";
import { TeamManager } from "@/components/accounting/team-manager";
import { MyInvitesInbox } from "@/components/accounting/my-invites-inbox";

export default function TeamPage() {
  return (
    <div className="space-y-6">
      <MyInvitesInbox />
      <TeamManager />
    </div>
  );
}
