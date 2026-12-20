import type { PoolClient } from "pg";
import type { UserRole } from "@/auth";
import { withTransaction, query } from "@/lib/db";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";

export type MemberRole = "accountant" | "staff" | "cashier";

export interface TeamMemberInfo {
  userId: string;
  name: string | null;
  email: string;
  role: UserRole;
  addedAt: string;
  addedBy: string | null;
}

export interface AccessibleBusiness {
  businessId: string;
  role: UserRole;
  ownerName: string | null;
  ownerEmail: string;
  ownerLabel: string;
  isOwnBusiness: boolean;
}

export class TeamError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function listUserBusinesses(
  memberUserId: string
): Promise<AccessibleBusiness[]> {
  const res = await query<{
    business_id: string;
    role: UserRole;
    owner_name: string | null;
    owner_email: string;
  }>(
    `SELECT m.business_id, m.role, u.name AS owner_name, u.email AS owner_email
     FROM accounting_business_members m
     JOIN auth_users u ON u.id = m.business_id AND u.deleted_at IS NULL
     WHERE m.member_user_id = $1
     ORDER BY (m.business_id = $1) DESC, m.created_at ASC`,
    [memberUserId]
  );

  return res.rows.map((r) => ({
    businessId: r.business_id,
    role: r.role,
    ownerName: r.owner_name,
    ownerEmail: r.owner_email,
    ownerLabel: r.owner_name || r.owner_email,
    isOwnBusiness: r.business_id === memberUserId,
  }));
}

export async function listMembers(businessId: string): Promise<TeamMemberInfo[]> {
  const res = await query<{
    member_user_id: string;
    name: string | null;
    email: string;
    role: UserRole;
    created_at: string;
    added_by: string | null;
  }>(
    `SELECT m.member_user_id, u.name, u.email, m.role, m.created_at, m.added_by
     FROM accounting_business_members m
     JOIN auth_users u ON u.id = m.member_user_id AND u.deleted_at IS NULL
     WHERE m.business_id = $1
     ORDER BY (m.role = 'owner') DESC, m.created_at ASC`,
    [businessId]
  );

  return res.rows.map((r) => ({
    userId: r.member_user_id,
    name: r.name,
    email: r.email,
    role: r.role,
    addedAt: new Date(r.created_at).toISOString(),
    addedBy: r.added_by,
  }));
}

export async function addMemberInTx(
  client: PoolClient,
  params: {
    businessId: string;
    memberUserId: string;
    role: string;
    actor: AuditContext | null;
  }
): Promise<TeamMemberInfo> {
  const { businessId, memberUserId, role, actor } = params;

  if (role !== "accountant" && role !== "staff" && role !== "cashier") {
    throw new TeamError("Member role must be accountant, staff, or cashier", 400);
  }
  if (memberUserId === businessId) {
    throw new TeamError("The business owner cannot be added as a team member", 400);
  }

  const userRes = await client.query<{
    id: string;
    name: string | null;
    email: string;
    deleted_at: string | null;
  }>(
    `SELECT id, name, email, deleted_at FROM auth_users WHERE id = $1 LIMIT 1`,
    [memberUserId]
  );
  const memberUser = userRes.rows[0];
  if (!memberUser || memberUser.deleted_at) {
    throw new TeamError("User not found", 404);
  }

  const existingRes = await client.query<{ id: string }>(
    `SELECT id FROM accounting_business_members
     WHERE business_id = $1 AND member_user_id = $2
     LIMIT 1`,
    [businessId, memberUserId]
  );
  if (existingRes.rows[0]) {
    throw new TeamError("User is already a member of this business", 409);
  }

  const inserted = await client.query<{ created_at: string; added_by: string | null }>(
    `INSERT INTO accounting_business_members (business_id, member_user_id, role, added_by)
     VALUES ($1, $2, $3, $4)
     RETURNING created_at, added_by`,
    [businessId, memberUserId, role, actor?.actorUserId ?? null]
  );

  const label = memberUser.name || memberUser.email;
  await recordAudit(client, {
    userId: businessId,
    actor,
    action: "team.member_added",
    entityType: "team_member",
    entityId: memberUserId,
    entityLabel: label,
    summary: `Added ${label} as ${role}`,
    after: { member_user_id: memberUserId, role },
  });

  return {
    userId: memberUserId,
    name: memberUser.name,
    email: memberUser.email,
    role,
    addedAt: new Date(inserted.rows[0].created_at).toISOString(),
    addedBy: inserted.rows[0].added_by,
  };
}

export async function addMember(
  businessId: string,
  memberUserId: string,
  role: string,
  actor: AuditContext | null
): Promise<TeamMemberInfo> {
  return withTransaction((client) =>
    addMemberInTx(client, { businessId, memberUserId, role, actor })
  );
}

export async function changeRole(
  businessId: string,
  memberUserId: string,
  newRole: string,
  actor: AuditContext | null
): Promise<TeamMemberInfo> {
  if (newRole !== "accountant" && newRole !== "staff" && newRole !== "cashier") {
    throw new TeamError("Role must be accountant, staff, or cashier", 400);
  }

  return withTransaction(async (client) => {
    const existingRes = await client.query<{
      id: string;
      role: UserRole;
      created_at: string;
      added_by: string | null;
      name: string | null;
      email: string;
    }>(
      `SELECT m.id, m.role, m.created_at, m.added_by, u.name, u.email
       FROM accounting_business_members m
       JOIN auth_users u ON u.id = m.member_user_id
       WHERE m.business_id = $1 AND m.member_user_id = $2
       FOR UPDATE OF m`,
      [businessId, memberUserId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new TeamError("Member not found", 404);
    }
    if (existing.role === "owner" || memberUserId === businessId) {
      throw new TeamError("Owner role cannot be changed", 400);
    }

    if (existing.role !== newRole) {
      await client.query(
        `UPDATE accounting_business_members
         SET role = $3, updated_at = now()
         WHERE business_id = $1 AND member_user_id = $2`,
        [businessId, memberUserId, newRole]
      );
    }

    const label = existing.name || existing.email;
    await recordAudit(client, {
      userId: businessId,
      actor,
      action: "team.role_changed",
      entityType: "team_member",
      entityId: memberUserId,
      entityLabel: label,
      summary: `Changed ${label} role from ${existing.role} to ${newRole}`,
      before: { role: existing.role },
      after: { role: newRole },
    });

    return {
      userId: memberUserId,
      name: existing.name,
      email: existing.email,
      role: newRole,
      addedAt: new Date(existing.created_at).toISOString(),
      addedBy: existing.added_by,
    };
  });
}

export async function removeMember(
  businessId: string,
  memberUserId: string,
  actor: AuditContext | null
): Promise<void> {
  return withTransaction(async (client) => {
    const existingRes = await client.query<{
      id: string;
      role: UserRole;
      name: string | null;
      email: string;
    }>(
      `SELECT m.id, m.role, u.name, u.email
       FROM accounting_business_members m
       JOIN auth_users u ON u.id = m.member_user_id
       WHERE m.business_id = $1 AND m.member_user_id = $2
       FOR UPDATE OF m`,
      [businessId, memberUserId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new TeamError("Member not found", 404);
    }
    if (existing.role === "owner" || memberUserId === businessId) {
      throw new TeamError("Cannot remove the business owner", 400);
    }

    await client.query(
      `DELETE FROM accounting_business_members
       WHERE business_id = $1 AND member_user_id = $2`,
      [businessId, memberUserId]
    );

    const label = existing.name || existing.email;
    await recordAudit(client, {
      userId: businessId,
      actor,
      action: "team.member_removed",
      entityType: "team_member",
      entityId: memberUserId,
      entityLabel: label,
      summary: `Removed ${label} (${existing.role}) from business`,
      before: { member_user_id: memberUserId, role: existing.role },
    });
  });
}

export async function leaveBusiness(
  memberUserId: string,
  businessId: string,
  actor: AuditContext | null
): Promise<void> {
  if (memberUserId === businessId) {
    throw new TeamError("Owner cannot leave their own business", 400);
  }

  return withTransaction(async (client) => {
    const existingRes = await client.query<{
      id: string;
      role: UserRole;
      name: string | null;
      email: string;
    }>(
      `SELECT m.id, m.role, u.name, u.email
       FROM accounting_business_members m
       JOIN auth_users u ON u.id = m.member_user_id
       WHERE m.business_id = $1 AND m.member_user_id = $2
       FOR UPDATE OF m`,
      [businessId, memberUserId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new TeamError("Membership not found", 404);
    }
    if (existing.role === "owner") {
      throw new TeamError("Owner cannot leave their own business", 400);
    }

    await client.query(
      `DELETE FROM accounting_business_members
       WHERE business_id = $1 AND member_user_id = $2`,
      [businessId, memberUserId]
    );

    const label = existing.name || existing.email;
    await recordAudit(client, {
      userId: businessId,
      actor,
      action: "team.member_left",
      entityType: "team_member",
      entityId: memberUserId,
      entityLabel: label,
      summary: `${label} (${existing.role}) left the business`,
      before: { member_user_id: memberUserId, role: existing.role },
    });
  });
}
