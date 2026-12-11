import bcrypt from "bcryptjs";
import NextAuth, { CredentialsSignin, type DefaultSession, type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { isGoogleAuthConfigured, validateWebEnv } from "./lib/auth/constants";
import {
  checkRateLimit,
  clearRateLimit,
  getClientIp,
  incrementRateLimit,
} from "./lib/auth/rate-limit";
import { query, withTransaction } from "./lib/db";
import { buildAuditContext, recordAudit } from "./lib/accounting/audit";

/** Best-effort sign-in audit; never blocks authentication. */
async function recordSignInAudit(userId: string, provider: string, request: Request | undefined) {
  try {
    const ctx = await buildAuditContext(request ?? null, "auth");
    await withTransaction(async (client) => {
      await recordAudit(client, {
        userId,
        actor: { ...ctx, actorUserId: userId },
        source: "auth",
        action: "auth.sign_in",
        entityType: "auth_user",
        entityId: userId,
        entityLabel: "Signed in",
        summary: provider === "google" ? "Signed in with Google" : "Signed in with email",
        related: { provider },
      });
    });
  } catch (err) {
    console.error("[auth] sign-in audit failed (non-blocking):", err);
  }
}

export type UserRole = "owner" | "accountant" | "staff";

export function normalizeUserRole(val: unknown): UserRole {
  return val === "accountant" || val === "staff" || val === "owner"
    ? val
    : "owner";
}

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: UserRole;
    } & DefaultSession["user"];
  }
}

class EmailNotVerifiedError extends CredentialsSignin {
  code = "email_not_verified";
}

class RateLimitedError extends CredentialsSignin {
  constructor(minutes: number) {
    super();
    this.code = `rate_limited:${minutes}`;
  }
}

const loginSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(200),
});

interface AuthUserRow {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  password_hash: string | null;
  email_verified_at: string | null;
  password_changed_at: string | null;
  deleted_at: string | null;
}

const providers: NextAuthConfig["providers"] = [
  Credentials({
    name: "Email and Password",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials, request) {
      validateWebEnv();

      const parsed = loginSchema.safeParse(credentials);
      if (!parsed.success) {
        return null;
      }

      const email = parsed.data.email.toLowerCase();
      const password = parsed.data.password;
      const ip = getClientIp(request.headers);

      const emailKey = `login:email:${email}`;
      const ipKey = `login:ip:${ip}`;
      const windowSec = 15 * 60;

      const [emailLimit, ipLimit] = await Promise.all([
        checkRateLimit(emailKey, 5, windowSec),
        checkRateLimit(ipKey, 20, windowSec),
      ]);

      if (!emailLimit.allowed) {
        throw new RateLimitedError(emailLimit.retryAfterMinutes);
      }
      if (!ipLimit.allowed) {
        throw new RateLimitedError(ipLimit.retryAfterMinutes);
      }

      const res = await query<AuthUserRow>(
        `SELECT id, email, name, image, password_hash, email_verified_at, deleted_at
         FROM auth_users
         WHERE lower(email) = $1
         LIMIT 1`,
        [email]
      );
      const user = res.rows[0];

      if (!user || user.deleted_at || !user.password_hash) {
        await Promise.all([
          incrementRateLimit(emailKey, 5, windowSec),
          incrementRateLimit(ipKey, 20, windowSec),
        ]);
        return null;
      }

      const passwordOk = await bcrypt.compare(password, user.password_hash);
      if (!passwordOk) {
        await Promise.all([
          incrementRateLimit(emailKey, 5, windowSec),
          incrementRateLimit(ipKey, 20, windowSec),
        ]);
        return null;
      }

      if (!user.email_verified_at) {
        throw new EmailNotVerifiedError();
      }

      await clearRateLimit(emailKey, windowSec);

      return {
        id: user.id,
        email: user.email,
        name: user.name ?? undefined,
        image: user.image ?? undefined,
      };
    },
  }),
];

if (isGoogleAuthConfigured()) {
  providers.push(
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!.trim(),
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
    })
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers,
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account, profile }) {
      validateWebEnv();

      if (account?.provider === "google") {
        const googleVerified = (profile as { email_verified?: boolean } | undefined)?.email_verified;
        const rawEmail = profile?.email || user.email;
        if (googleVerified !== true || !rawEmail) {
          return false;
        }

        const email = rawEmail.trim().toLowerCase();
        const providerAccountId = account.providerAccountId;

        const dbUserId = await withTransaction(async (client) => {
          const existingRes = await client.query<AuthUserRow>(
            `SELECT id, email, name, image, email_verified_at, deleted_at
             FROM auth_users
             WHERE lower(email) = $1
             LIMIT 1`,
            [email]
          );

          let targetUserId: string;
          const existing = existingRes.rows[0];

          if (existing) {
            if (existing.deleted_at) {
              return null;
            }
            targetUserId = existing.id;
            if (!existing.email_verified_at) {
              await client.query(
                `UPDATE auth_users
                 SET email_verified_at = NOW(),
                     name = COALESCE(name, $2),
                     image = COALESCE(image, $3),
                     updated_at = NOW()
                 WHERE id = $1`,
                [targetUserId, user.name || null, user.image || null]
              );
            }
          } else {
            const inserted = await client.query<{ id: string }>(
              `INSERT INTO auth_users (email, email_verified_at, name, image)
               VALUES ($1, NOW(), $2, $3)
               RETURNING id`,
              [email, user.name || null, user.image || null]
            );
            targetUserId = inserted.rows[0].id;
          }

          await client.query(
            `INSERT INTO auth_oauth_accounts (user_id, provider, provider_account_id)
             VALUES ($1, 'google', $2)
             ON CONFLICT (provider, provider_account_id) DO NOTHING`,
            [targetUserId, providerAccountId]
          );

          return targetUserId;
        });

        if (!dbUserId) {
          return false;
        }

        user.id = dbUserId;
        await recordSignInAudit(dbUserId, "google", undefined);
        return true;
      }

      if (account?.provider === "credentials" && user.id) {
        const res = await query<{ deleted_at: string | null }>(
          `SELECT deleted_at FROM auth_users WHERE id = $1 LIMIT 1`,
          [user.id]
        );
        if (!res.rows[0] || res.rows[0].deleted_at) {
          return false;
        }
        await recordSignInAudit(user.id, "credentials", undefined);
      }

      return true;
    },
    async jwt({ token, user }) {
      if (user?.id) {
        token.userId = user.id;
        token.issuedAt = Date.now();
        try {
          const roleRes = await query<{ role: string | null }>(
            `SELECT role FROM auth_users WHERE id = $1 LIMIT 1`,
            [user.id]
          );
          token.role = normalizeUserRole(roleRes.rows[0]?.role);
        } catch {
          token.role = "owner";
        }
        return token;
      }

      if (token.userId) {
        const res = await query<{
          deleted_at: string | null;
          password_changed_at: string | null;
          name: string | null;
          image: string | null;
          role?: string | null;
        }>(
          `SELECT deleted_at, password_changed_at, name, image, role
           FROM auth_users
           WHERE id = $1
           LIMIT 1`,
          [String(token.userId)]
        ).catch(() =>
          query<{
            deleted_at: string | null;
            password_changed_at: string | null;
            name: string | null;
            image: string | null;
          }>(
            `SELECT deleted_at, password_changed_at, name, image
             FROM auth_users
             WHERE id = $1
             LIMIT 1`,
            [String(token.userId)]
          )
        );

        const row = res.rows[0];
        if (!row || row.deleted_at) {
          return null;
        }

        if (row.password_changed_at) {
          const changedAtMs = new Date(row.password_changed_at).getTime();
          const issuedAtMs = typeof token.issuedAt === "number" ? token.issuedAt : 0;
          if (issuedAtMs < changedAtMs) {
            return null;
          }
        }

        token.name = row.name ?? token.name;
        token.picture = row.image ?? token.picture;
        token.role = normalizeUserRole((row as { role?: string | null }).role);
      }

      return token;
    },
    async session({ session, token }) {
      if (!token?.userId) {
        return session;
      }
      if (session.user) {
        session.user.id = String(token.userId);
        session.user.role = normalizeUserRole(token.role);
        if (token.name) session.user.name = String(token.name);
        if (token.picture) session.user.image = String(token.picture);
      }
      return session;
    },
  },
});
