import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { isGoogleAuthConfigured } from "@/lib/auth/constants";
import { sanitizeCallbackUrl } from "@/lib/auth/redirect";

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; verified?: string; error?: string; mode?: string }>;
}) {
  const params = await searchParams;
  const callbackUrl = sanitizeCallbackUrl(params.callbackUrl, "/dashboard");
  const googleEnabled = isGoogleAuthConfigured();
  const initialVerified = params.verified === "1";
  const initialMode = params.mode === "signup" ? "signup" : "login";
  const initialError = params.error ? "Unable to sign in. Please try again." : undefined;

  return (
    <LoginForm
      googleEnabled={googleEnabled}
      callbackUrl={callbackUrl}
      initialVerified={initialVerified}
      initialMode={initialMode}
      initialError={initialError}
    />
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; verified?: string; error?: string; mode?: string }>;
}) {
  return (
    <AuthCard
      title="Welcome to Gluuu"
      subtitle="Sign in to manage your WhatsApp accounts or create a new account."
    >
      <Suspense fallback={<p className="text-xs text-[var(--text-muted)]">Loading...</p>}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
