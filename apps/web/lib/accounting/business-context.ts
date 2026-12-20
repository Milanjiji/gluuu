import { cookies } from "next/headers";
import { auth, type UserRole } from "@/auth";
import { query } from "@/lib/db";

export const ACTIVE_BUSINESS_COOKIE = "active_business";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface BusinessContext {
  actorId: string;
  businessId: string;
  role: UserRole;
  actorLabel: string | null;
  businessOwnerLabel: string | null;
  shouldClearCookie: boolean;
}

const requestContextCache = new WeakMap<object, Promise<BusinessContext | null>>();

function parseCookieHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      const val = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(val);
      } catch {
        return val;
      }
    }
  }
  return null;
}

async function readActiveBusinessCookie(request?: Request | null): Promise<string | null> {
  if (request) {
    const fromHeader = parseCookieHeader(request.headers.get("cookie"), ACTIVE_BUSINESS_COOKIE);
    if (fromHeader !== null) return fromHeader;
  }
  try {
    const jar = await cookies();
    return jar.get(ACTIVE_BUSINESS_COOKIE)?.value ?? null;
  } catch {
    // Outside Next.js request async storage (e.g. unit/route tests with new Request)
    return null;
  }
}

async function clearActiveBusinessCookieBestEffort(): Promise<void> {
  try {
    const jar = await cookies();
    jar.delete(ACTIVE_BUSINESS_COOKIE);
  } catch {
    // Outside Next.js request async storage
  }
}

interface MembershipQueryRow {
  business_id: string;
  role: string;
  actor_name: string | null;
  actor_email: string;
  owner_name: string | null;
  owner_email: string;
}

function normalizeRoleStrict(val: string): UserRole {
  if (val === "owner" || val === "accountant" || val === "staff" || val === "cashier") {
    return val;
  }
  return "staff";
}

async function lookupMembership(
  actorId: string,
  businessId: string
): Promise<MembershipQueryRow | null> {
  const res = await query<MembershipQueryRow>(
    `SELECT m.business_id,
            m.role,
            actor.name AS actor_name,
            actor.email AS actor_email,
            owner.name AS owner_name,
            owner.email AS owner_email
     FROM accounting_business_members m
     JOIN auth_users actor ON actor.id = $1 AND actor.deleted_at IS NULL
     JOIN auth_users owner ON owner.id = m.business_id AND owner.deleted_at IS NULL
     WHERE m.member_user_id = $1
       AND m.business_id = $2
     LIMIT 1`,
    [actorId, businessId]
  );
  return res.rows[0] ?? null;
}

async function resolveBusinessContextUncached(
  request?: Request | null
): Promise<BusinessContext | null> {
  const session = await auth();
  const actorId = session?.user?.id;
  if (!actorId || !UUID_RE.test(actorId)) {
    return null;
  }

  const rawCookie = await readActiveBusinessCookie(request);
  let targetBusinessId = actorId;
  let shouldClearCookie = false;

  if (rawCookie && rawCookie.trim() !== "") {
    if (UUID_RE.test(rawCookie.trim())) {
      targetBusinessId = rawCookie.trim();
    } else {
      shouldClearCookie = true;
    }
  }

  let row = await lookupMembership(actorId, targetBusinessId);

  if (!row && targetBusinessId !== actorId) {
    // Cookie pointed to a business the actor is not a member of (or deleted).
    shouldClearCookie = true;
    targetBusinessId = actorId;
    row = await lookupMembership(actorId, actorId);
  }

  if (!row) {
    // Safety net: ensure own-business owner membership row exists if user is valid and active.
    const userRes = await query<{ id: string; name: string | null; email: string }>(
      `SELECT id, name, email FROM auth_users WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
      [actorId]
    );
    const u = userRes.rows[0];
    if (!u) {
      return null;
    }
    await query(
      `INSERT INTO accounting_business_members (business_id, member_user_id, role, added_by)
       VALUES ($1, $1, 'owner', $1)
       ON CONFLICT (business_id, member_user_id) DO NOTHING`,
      [actorId]
    );
    console.warn(`[auth] Safety net created missing own-business owner row for user ${actorId}`);
    if (shouldClearCookie) {
      await clearActiveBusinessCookieBestEffort();
    }
    const label = u.name || u.email || null;
    return {
      actorId,
      businessId: actorId,
      role: "owner",
      actorLabel: label,
      businessOwnerLabel: label,
      shouldClearCookie,
    };
  }

  if (shouldClearCookie) {
    await clearActiveBusinessCookieBestEffort();
  }

  return {
    actorId,
    businessId: row.business_id,
    role: normalizeRoleStrict(row.role),
    actorLabel: row.actor_name || row.actor_email || null,
    businessOwnerLabel: row.owner_name || row.owner_email || null,
    shouldClearCookie,
  };
}

/**
 * Resolves the signed-in person (actorId), active business (businessId), and
 * their membership role from accounting_business_members on every request.
 * Cached per Request instance only (never in JWT or long-lived cache).
 */
export async function resolveBusinessContext(
  request?: Request | null
): Promise<BusinessContext | null> {
  if (request && typeof request === "object") {
    const cached = requestContextCache.get(request);
    if (cached) return cached;
    const promise = resolveBusinessContextUncached(request);
    requestContextCache.set(request, promise);
    return promise;
  }
  return resolveBusinessContextUncached(request);
}
