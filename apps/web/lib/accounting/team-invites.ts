import type { PoolClient } from "pg";
import { query, withTransaction } from "@/lib/db";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";
import { getBaseUrl } from "@/lib/auth/constants";
import { checkRateLimit, incrementRateLimit } from "@/lib/auth/rate-limit";
import { sendTeamInviteEmail, type SendTeamInviteEmailParams } from "@/lib/mail";
import { TeamError } from "@/lib/accounting/team";
import {
  INVALID_INVITE_MESSAGE,
  INVITES_PER_DAY_PER_EMAIL,
  INVITES_PER_HOUR_PER_BUSINESS,
  INVITE_LOOKUP_FAILED_LIMIT,
  INVITE_LOOKUP_WINDOW_SECONDS,
  MAX_SENDS_PER_INVITE,
} from "@/lib/accounting/team-config";
import {
  checkMemberLimit,
  checkPendingInviteLimit,
  computeInviteExpiry,
  generateInviteToken,
  hashInviteToken,
  isInviteExpired,
  isValidInviteEmail,
  maskEmail,
  normalizeInviteEmail,
} from "@/lib/accounting/team-invites-math";

export type InviteMailSender = (params: SendTeamInviteEmailParams) => Promise<void>;

export interface TeamInviteListItem {
  id: string;
  email: string;
  role: "accountant" | "staff" | "cashier";
  status: "pending";
  isExpired: boolean;
  invitedByLabel: string | null;
  expiresAt: string;
  lastSentAt: string | null;
  sendCount: number;
  createdAt: string;
}

export interface InvitePreviewResult {
  valid: true;
  businessName: string;
  role: "accountant" | "staff" | "cashier";
  invitedEmailMasked: string;
  emailMatches: boolean;
  emailVerified: boolean;
}

async function getBusinessAndOwnerInfo(
  client: PoolClient,
  businessId: string
): Promise<{ ownerEmail: string; ownerName: string; businessName: string }> {
  const res = await client.query<{
    email: string;
    name: string | null;
    business_name: string | null;
  }>(
    `SELECT u.email, u.name, s.business_name
     FROM auth_users u
     LEFT JOIN accounting_settings s ON s.user_id = u.id
     WHERE u.id = $1 AND u.deleted_at IS NULL
     LIMIT 1`,
    [businessId]
  );
  const row = res.rows[0];
  if (!row) {
    throw new TeamError("Business not found", 404);
  }
  const ownerName = row.name || row.email;
  const businessName = row.business_name?.trim() || `${ownerName}'s business`;
  return {
    ownerEmail: normalizeInviteEmail(row.email),
    ownerName,
    businessName,
  };
}

export async function listInvites(businessId: string): Promise<TeamInviteListItem[]> {
  const res = await query<{
    id: string;
    email: string;
    role: "accountant" | "staff" | "cashier";
    expires_at: string;
    invited_by_label: string | null;
    last_sent_at: string | null;
    send_count: number;
    created_at: string;
  }>(
    `SELECT id, email, role, expires_at, invited_by_label, last_sent_at, send_count, created_at
     FROM accounting_business_invites
     WHERE business_id = $1 AND status = 'pending'
     ORDER BY created_at DESC`,
    [businessId]
  );

  const now = new Date();
  return res.rows.map((r) => ({
    id: r.id,
    email: r.email,
    role: r.role,
    status: "pending",
    isExpired: isInviteExpired(r.expires_at, now),
    invitedByLabel: r.invited_by_label,
    expiresAt: new Date(r.expires_at).toISOString(),
    lastSentAt: r.last_sent_at ? new Date(r.last_sent_at).toISOString() : null,
    sendCount: Number(r.send_count),
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function createInvite(
  businessId: string,
  actor: AuditContext | null,
  input: { email: string; role: string; customRoleId?: string | null },
  options: { sendMail?: InviteMailSender; now?: Date } = {}
): Promise<{ invite: TeamInviteListItem; inviteUrl: string; emailSent: boolean }> {
  const email = normalizeInviteEmail(input.email || "");
  if (!isValidInviteEmail(email)) {
    throw new TeamError("Enter a valid email address", 400);
  }
  if (input.role !== "accountant" && input.role !== "staff" && input.role !== "cashier") {
    throw new TeamError("Role must be accountant, staff, or cashier", 400);
  }
  const role = input.role;
  const now = options.now ?? new Date();

  const [bizLimit, emailLimit] = await Promise.all([
    checkRateLimit(`invite:biz:${businessId}`, INVITES_PER_HOUR_PER_BUSINESS, 3600),
    checkRateLimit(`invite:email:${email}`, INVITES_PER_DAY_PER_EMAIL, 86400),
  ]);
  if (!bizLimit.allowed) {
    throw new TeamError(
      `Too many invitations sent from this business. Try again in ${bizLimit.retryAfterMinutes} minutes.`,
      429
    );
  }
  if (!emailLimit.allowed) {
    throw new TeamError(
      `Daily invitation limit reached for this email address. Try again in ${emailLimit.retryAfterMinutes} minutes.`,
      429
    );
  }

  const { rawToken, tokenHash } = generateInviteToken();
  const expiresAt = computeInviteExpiry(now);

  const txResult = await withTransaction(async (client) => {
    const bizInfo = await getBusinessAndOwnerInfo(client, businessId);
    if (email === bizInfo.ownerEmail) {
      throw new TeamError("You cannot invite your own owner email address.", 400);
    }

    const existingMemberRes = await client.query<{ id: string }>(
      `SELECT m.id
       FROM accounting_business_members m
       JOIN auth_users u ON u.id = m.member_user_id AND u.deleted_at IS NULL
       WHERE m.business_id = $1 AND lower(u.email) = $2
       LIMIT 1`,
      [businessId, email]
    );
    if (existingMemberRes.rows[0]) {
      throw new TeamError("This person is already on your team.", 409);
    }

    const memberCountRes = await client.query<{ c: string }>(
      `SELECT COUNT(*)::text AS c
       FROM accounting_business_members
       WHERE business_id = $1 AND role <> 'owner'`,
      [businessId]
    );
    const memberErr = checkMemberLimit(Number(memberCountRes.rows[0]?.c || 0));
    if (memberErr) {
      throw new TeamError(memberErr, 409);
    }

    // Expire any stale pending invite for this email so a fresh one can be created
    await client.query(
      `UPDATE accounting_business_invites
       SET status = 'expired', updated_at = $3
       WHERE business_id = $1 AND email = $2 AND status = 'pending' AND expires_at <= $3`,
      [businessId, email, now.toISOString()]
    );

    const existingPendingRes = await client.query<{ id: string }>(
      `SELECT id
       FROM accounting_business_invites
       WHERE business_id = $1 AND email = $2 AND status = 'pending'
       LIMIT 1`,
      [businessId, email]
    );
    if (existingPendingRes.rows[0]) {
      throw new TeamError("An invite is already pending. Resend it instead.", 409);
    }

    const pendingCountRes = await client.query<{ c: string }>(
      `SELECT COUNT(*)::text AS c
       FROM accounting_business_invites
       WHERE business_id = $1 AND status = 'pending' AND expires_at > $2`,
      [businessId, now.toISOString()]
    );
    const pendingErr = checkPendingInviteLimit(Number(pendingCountRes.rows[0]?.c || 0));
    if (pendingErr) {
      throw new TeamError(pendingErr, 409);
    }

    const insRes = await client.query<{
      id: string;
      created_at: string;
      last_sent_at: string;
    }>(
      `INSERT INTO accounting_business_invites (
         business_id, email, role, custom_role_id, token_hash, status,
         invited_by, invited_by_label, expires_at, last_sent_at, send_count
       )
       VALUES ($1, $2, $3, $4, $5, 'pending', $6, $7, $8, $9, 1)
       RETURNING id, created_at, last_sent_at`,
      [
        businessId,
        email,
        role,
        input.customRoleId ?? null,
        tokenHash,
        actor?.actorUserId ?? null,
        actor?.actorLabel ?? bizInfo.ownerName,
        expiresAt.toISOString(),
        now.toISOString(),
      ]
    );

    const row = insRes.rows[0];
    await recordAudit(client, {
      userId: businessId,
      actor,
      action: "team.invite_sent",
      entityType: "team_invite",
      entityId: row.id,
      entityLabel: email,
      summary: `Invited ${email} as ${role}`,
      after: { id: row.id, email, role, expires_at: expiresAt.toISOString() },
    });

    return {
      bizInfo,
      invite: {
        id: row.id,
        email,
        role: role as "accountant" | "staff",
        status: "pending" as const,
        isExpired: false,
        invitedByLabel: actor?.actorLabel ?? bizInfo.ownerName,
        expiresAt: expiresAt.toISOString(),
        lastSentAt: new Date(row.last_sent_at).toISOString(),
        sendCount: 1,
        createdAt: new Date(row.created_at).toISOString(),
      },
    };
  });

  await Promise.all([
    incrementRateLimit(`invite:biz:${businessId}`, INVITES_PER_HOUR_PER_BUSINESS, 3600),
    incrementRateLimit(`invite:email:${email}`, INVITES_PER_DAY_PER_EMAIL, 86400),
  ]);

  const inviteUrl = `${getBaseUrl()}/invite/${encodeURIComponent(rawToken)}`;
  const sendMail = options.sendMail ?? sendTeamInviteEmail;
  let emailSent = true;
  try {
    await sendMail({
      to: email,
      ownerName: txResult.bizInfo.ownerName,
      businessName: txResult.bizInfo.businessName,
      role,
      acceptUrl: inviteUrl,
      expiresAt,
    });
  } catch (err) {
    console.error("[team-invites] Failed to send invite email (invite kept):", err);
    emailSent = false;
  }

  return { invite: txResult.invite, inviteUrl, emailSent };
}

export async function resendInvite(
  businessId: string,
  actor: AuditContext | null,
  inviteId: string,
  options: { sendMail?: InviteMailSender; now?: Date } = {}
): Promise<{ invite: TeamInviteListItem; inviteUrl: string; emailSent: boolean }> {
  const now = options.now ?? new Date();
  const { rawToken, tokenHash } = generateInviteToken();
  const newExpiresAt = computeInviteExpiry(now);

  const txResult = await withTransaction(async (client) => {
    const bizInfo = await getBusinessAndOwnerInfo(client, businessId);
    const invRes = await client.query<{
      id: string;
      email: string;
      role: "accountant" | "staff" | "cashier";
      status: string;
      expires_at: string;
      send_count: number;
      invited_by_label: string | null;
      created_at: string;
    }>(
      `SELECT id, email, role, status, expires_at, send_count, invited_by_label, created_at
       FROM accounting_business_invites
       WHERE id = $1 AND business_id = $2
       LIMIT 1
       FOR UPDATE`,
      [inviteId, businessId]
    );
    const inv = invRes.rows[0];
    if (!inv) {
      throw new TeamError("Invitation not found", 404);
    }
    if (inv.status !== "pending") {
      throw new TeamError("Only pending invitations can be resent", 400);
    }
    if (inv.send_count >= MAX_SENDS_PER_INVITE) {
      throw new TeamError(
        `Maximum of ${MAX_SENDS_PER_INVITE} sends reached for this invitation.`,
        429
      );
    }

    const emailLimit = await incrementRateLimit(
      `invite:email:${inv.email}`,
      INVITES_PER_DAY_PER_EMAIL,
      86400
    );
    if (!emailLimit.allowed) {
      throw new TeamError(
        `Daily invitation limit reached for this email address. Try again in ${emailLimit.retryAfterMinutes} minutes.`,
        429
      );
    }

    const nextCount = Number(inv.send_count) + 1;
    await client.query(
      `UPDATE accounting_business_invites
       SET token_hash = $2,
           expires_at = $3,
           last_sent_at = $4,
           send_count = $5,
           updated_at = $4
       WHERE id = $1`,
      [inv.id, tokenHash, newExpiresAt.toISOString(), now.toISOString(), nextCount]
    );

    await recordAudit(client, {
      userId: businessId,
      actor,
      action: "team.invite_resent",
      entityType: "team_invite",
      entityId: inv.id,
      entityLabel: inv.email,
      summary: `Resent invitation to ${inv.email} (send #${nextCount})`,
      after: { id: inv.id, email: inv.email, send_count: nextCount, expires_at: newExpiresAt.toISOString() },
    });

    return {
      bizInfo,
      invite: {
        id: inv.id,
        email: inv.email,
        role: inv.role,
        status: "pending" as const,
        isExpired: false,
        invitedByLabel: inv.invited_by_label,
        expiresAt: newExpiresAt.toISOString(),
        lastSentAt: now.toISOString(),
        sendCount: nextCount,
        createdAt: new Date(inv.created_at).toISOString(),
      },
    };
  });

  const inviteUrl = `${getBaseUrl()}/invite/${encodeURIComponent(rawToken)}`;
  const sendMail = options.sendMail ?? sendTeamInviteEmail;
  let emailSent = true;
  try {
    await sendMail({
      to: txResult.invite.email,
      ownerName: txResult.bizInfo.ownerName,
      businessName: txResult.bizInfo.businessName,
      role: txResult.invite.role,
      acceptUrl: inviteUrl,
      expiresAt: newExpiresAt,
    });
  } catch (err) {
    console.error("[team-invites] Failed to resend invite email (invite kept):", err);
    emailSent = false;
  }

  return { invite: txResult.invite, inviteUrl, emailSent };
}

export async function revokeInvite(
  businessId: string,
  actor: AuditContext | null,
  inviteId: string
): Promise<void> {
  await withTransaction(async (client) => {
    const invRes = await client.query<{
      id: string;
      email: string;
      role: string;
      status: string;
    }>(
      `SELECT id, email, role, status
       FROM accounting_business_invites
       WHERE id = $1 AND business_id = $2
       LIMIT 1
       FOR UPDATE`,
      [inviteId, businessId]
    );
    const inv = invRes.rows[0];
    if (!inv) {
      throw new TeamError("Invitation not found", 404);
    }
    if (inv.status !== "pending") {
      throw new TeamError("Only pending invitations can be revoked", 400);
    }

    await client.query(
      `UPDATE accounting_business_invites
       SET status = 'revoked', revoked_at = now(), updated_at = now()
       WHERE id = $1`,
      [inv.id]
    );

    await recordAudit(client, {
      userId: businessId,
      actor,
      action: "team.invite_revoked",
      entityType: "team_invite",
      entityId: inv.id,
      entityLabel: inv.email,
      summary: `Revoked invitation for ${inv.email}`,
      before: { status: inv.status },
      after: { status: "revoked" },
    });
  });
}

async function checkLookupRateLimits(clientIp: string, rawToken: string): Promise<void> {
  const prefix = rawToken.slice(0, 8) || "empty";
  const [ipCheck, pfxCheck] = await Promise.all([
    checkRateLimit(`invite:lookup:ip:${clientIp}`, INVITE_LOOKUP_FAILED_LIMIT, INVITE_LOOKUP_WINDOW_SECONDS),
    checkRateLimit(`invite:lookup:pfx:${prefix}`, INVITE_LOOKUP_FAILED_LIMIT, INVITE_LOOKUP_WINDOW_SECONDS),
  ]);
  if (!ipCheck.allowed || !pfxCheck.allowed) {
    const mins = Math.max(ipCheck.retryAfterMinutes, pfxCheck.retryAfterMinutes);
    throw new TeamError(`Too many attempts. Try again in ${mins} minutes.`, 429);
  }
}

async function recordFailedLookup(clientIp: string, rawToken: string): Promise<void> {
  const prefix = rawToken.slice(0, 8) || "empty";
  await Promise.all([
    incrementRateLimit(`invite:lookup:ip:${clientIp}`, INVITE_LOOKUP_FAILED_LIMIT, INVITE_LOOKUP_WINDOW_SECONDS),
    incrementRateLimit(`invite:lookup:pfx:${prefix}`, INVITE_LOOKUP_FAILED_LIMIT, INVITE_LOOKUP_WINDOW_SECONDS),
  ]);
}

export async function getInvitePreview(
  rawToken: string,
  personUserId: string,
  clientIp: string
): Promise<InvitePreviewResult> {
  const token = rawToken.trim();
  await checkLookupRateLimits(clientIp, token);

  const tokenHash = hashInviteToken(token || "invalid-placeholder");
  const [invRes, personRes] = await Promise.all([
    query<{
      id: string;
      email: string;
      role: "accountant" | "staff" | "cashier";
      status: string;
      expires_at: string;
      owner_name: string | null;
      owner_email: string;
      business_name: string | null;
    }>(
      `SELECT i.id, i.email, i.role, i.status, i.expires_at,
              u.name AS owner_name, u.email AS owner_email, s.business_name
       FROM accounting_business_invites i
       JOIN auth_users u ON u.id = i.business_id AND u.deleted_at IS NULL
       LEFT JOIN accounting_settings s ON s.user_id = i.business_id
       WHERE i.token_hash = $1
       LIMIT 1`,
      [tokenHash]
    ),
    query<{ email: string; email_verified_at: string | null }>(
      `SELECT email, email_verified_at FROM auth_users WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
      [personUserId]
    ),
  ]);

  const inv = invRes.rows[0];
  const person = personRes.rows[0];
  const now = new Date();

  if (!token || !inv || inv.status !== "pending" || isInviteExpired(inv.expires_at, now) || !person) {
    await recordFailedLookup(clientIp, token);
    throw new TeamError(INVALID_INVITE_MESSAGE, 404);
  }

  const businessName = inv.business_name?.trim() || inv.owner_name || inv.owner_email;
  const personEmail = normalizeInviteEmail(person.email);

  return {
    valid: true,
    businessName,
    role: inv.role,
    invitedEmailMasked: maskEmail(inv.email),
    emailMatches: personEmail === normalizeInviteEmail(inv.email),
    emailVerified: Boolean(person.email_verified_at),
  };
}

export async function acceptInvite(
  rawToken: string,
  personUserId: string,
  clientIp: string,
  actorBase: AuditContext | null,
  options: { now?: Date } = {}
): Promise<{ businessId: string; role: "accountant" | "staff" | "cashier"; businessName: string }> {
  const token = rawToken.trim();
  await checkLookupRateLimits(clientIp, token);
  const now = options.now ?? new Date();

  const personRes = await query<{
    id: string;
    email: string;
    name: string | null;
    email_verified_at: string | null;
    deleted_at: string | null;
  }>(
    `SELECT id, email, name, email_verified_at, deleted_at
     FROM auth_users
     WHERE id = $1
     LIMIT 1`,
    [personUserId]
  );
  const person = personRes.rows[0];
  if (!person || person.deleted_at) {
    throw new TeamError("Unauthorized", 401);
  }
  if (!person.email_verified_at) {
    throw new TeamError("Verify your email address first.", 403);
  }

  if (!token) {
    await recordFailedLookup(clientIp, token);
    throw new TeamError(INVALID_INVITE_MESSAGE, 404);
  }

  const tokenHash = hashInviteToken(token);
  const personEmail = normalizeInviteEmail(person.email);

  try {
    return await withTransaction(async (client) => {
      const invRes = await client.query<{
        id: string;
        business_id: string;
        email: string;
        role: "accountant" | "staff" | "cashier";
        status: string;
        expires_at: string;
        invited_by: string | null;
        owner_name: string | null;
        owner_email: string;
        business_name: string | null;
      }>(
        `SELECT i.id, i.business_id, i.email, i.role, i.status, i.expires_at, i.invited_by,
                u.name AS owner_name, u.email AS owner_email, s.business_name
         FROM accounting_business_invites i
         JOIN auth_users u ON u.id = i.business_id AND u.deleted_at IS NULL
         LEFT JOIN accounting_settings s ON s.user_id = i.business_id
         WHERE i.token_hash = $1
         LIMIT 1
         FOR UPDATE OF i`,
        [tokenHash]
      );
      const inv = invRes.rows[0];
      if (!inv || inv.status !== "pending" || isInviteExpired(inv.expires_at, now)) {
        throw new TeamError(INVALID_INVITE_MESSAGE, 404);
      }

      if (normalizeInviteEmail(inv.email) !== personEmail) {
        // Do NOT consume the invite on wrong email
        throw new TeamError(INVALID_INVITE_MESSAGE, 404);
      }

      const existingMem = await client.query<{ id: string }>(
        `SELECT id FROM accounting_business_members
         WHERE business_id = $1 AND member_user_id = $2
         LIMIT 1`,
        [inv.business_id, personUserId]
      );
      if (existingMem.rows[0]) {
        throw new TeamError("This person is already on your team.", 409);
      }

      const memberCountRes = await client.query<{ c: string }>(
        `SELECT COUNT(*)::text AS c
         FROM accounting_business_members
         WHERE business_id = $1 AND role <> 'owner'`,
        [inv.business_id]
      );
      const memberErr = checkMemberLimit(Number(memberCountRes.rows[0]?.c || 0));
      if (memberErr) {
        throw new TeamError(memberErr, 409);
      }

      await client.query(
        `INSERT INTO accounting_business_members (business_id, member_user_id, role, added_by)
         VALUES ($1, $2, $3, $4)`,
        [inv.business_id, personUserId, inv.role, inv.invited_by]
      );

      await client.query(
        `UPDATE accounting_business_invites
         SET status = 'accepted',
             accepted_by = $2,
             accepted_at = $3,
             updated_at = $3
         WHERE id = $1`,
        [inv.id, personUserId, now.toISOString()]
      );

      const personLabel = person.name || person.email;
      const actorCtx: AuditContext = {
        actorUserId: personUserId,
        actorRole: inv.role,
        actorLabel: personLabel,
        requestId: actorBase?.requestId ?? null,
        ip: actorBase?.ip ?? null,
        userAgent: actorBase?.userAgent ?? null,
        source: "web",
      };

      await recordAudit(client, {
        userId: inv.business_id,
        actor: actorCtx,
        action: "team.invite_accepted",
        entityType: "team_invite",
        entityId: inv.id,
        entityLabel: inv.email,
        summary: `${personLabel} accepted invitation as ${inv.role}`,
        after: { invite_id: inv.id, member_user_id: personUserId, role: inv.role },
      });

      await recordAudit(client, {
        userId: inv.business_id,
        actor: actorCtx,
        action: "team.member_added",
        entityType: "team_member",
        entityId: personUserId,
        entityLabel: personLabel,
        summary: `Added ${personLabel} as ${inv.role}`,
        after: { member_user_id: personUserId, role: inv.role, invite_id: inv.id },
      });

      const businessName = inv.business_name?.trim() || inv.owner_name || inv.owner_email;
      return { businessId: inv.business_id, role: inv.role, businessName };
    });
  } catch (err) {
    if (err instanceof TeamError && err.status === 404) {
      await recordFailedLookup(clientIp, token);
    }
    throw err;
  }
}
