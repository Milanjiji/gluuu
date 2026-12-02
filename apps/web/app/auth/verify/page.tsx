import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { ResendVerifyForm } from "@/components/auth/resend-verify-form";
import { hashToken } from "@/lib/auth/tokens";
import { withTransaction } from "@/lib/db";

async function VerifyEmailContent({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const rawToken = params.token?.trim() || "";

  let verified = false;
  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    verified = await withTransaction(async (client) => {
      const res = await client.query<{
        id: string;
        user_id: string;
        used_at: string | null;
        deleted_at: string | null;
      }>(
        `SELECT t.id, t.user_id, t.used_at, u.deleted_at
         FROM auth_tokens t
         JOIN auth_users u ON u.id = t.user_id
         WHERE t.token_hash = $1
           AND t.type = 'verify_email'
           AND t.expires_at > NOW()
         LIMIT 1
         FOR UPDATE`,
        [tokenHash]
      );

      const row = res.rows[0];
      if (!row || row.used_at || row.deleted_at) {
        return false;
      }

      await client.query(
        `UPDATE auth_users
         SET email_verified_at = COALESCE(email_verified_at, NOW()),
             updated_at = NOW()
         WHERE id = $1`,
        [row.user_id]
      );

      await client.query(
        `UPDATE auth_tokens
         SET used_at = NOW()
         WHERE id = $1`,
        [row.id]
      );

      return true;
    });
  }

  if (verified) {
    redirect("/login?verified=1");
  }

  return (
    <>
      <p className="text-xs text-[var(--text-muted)] leading-relaxed">
        This verification link has expired or has already been used. Enter your email to request a new link.
      </p>
      <ResendVerifyForm />
      <div className="pt-2 border-t border-[var(--border-subtle)] text-center">
        <Link href="/login" className="text-xs text-[#6B5B7B] hover:text-[#8E7D9F] transition-colors">
          Back to sign in
        </Link>
      </div>
    </>
  );
}

export default function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  return (
    <AuthCard title="Email confirmation">
      <Suspense fallback={<p className="text-xs text-[var(--text-muted)]">Verifying...</p>}>
        <VerifyEmailContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
