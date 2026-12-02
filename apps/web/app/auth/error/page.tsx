import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";

const ERROR_MESSAGES: Record<string, string> = {
  AccessDenied: "Access was denied. Please make sure your email is verified and try again.",
  Configuration: "Authentication is not configured correctly.",
  Verification: "The verification link has expired or has already been used.",
  Default: "An authentication error occurred. Please try again.",
};

async function AuthErrorContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const code = params.error || "Default";
  const message = ERROR_MESSAGES[code] || ERROR_MESSAGES.Default;

  return (
    <>
      <p className="text-xs text-[var(--text-muted)] leading-relaxed">{message}</p>
      <Link
        href="/login"
        className="block w-full text-center py-2.5 px-4 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium text-xs transition-colors"
      >
        Back to sign in
      </Link>
    </>
  );
}

export default function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <AuthCard title="Authentication error">
      <Suspense fallback={<p className="text-xs text-[var(--text-muted)]">Loading...</p>}>
        <AuthErrorContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
