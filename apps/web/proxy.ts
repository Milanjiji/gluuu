import NextAuth from "next-auth";
import { NextResponse, type NextRequest } from "next/server";
import { authConfig } from "@/auth.config";
import { sanitizeCallbackUrl } from "@/lib/auth/redirect";

const { auth } = NextAuth(authConfig);

const PUBLIC_PATHS = ["/", "/design-template", "/masterdelete", "/login", "/forgot-password", "/reset-password"];
const PROTECTED_PREFIXES = ["/dashboard", "/whatsapp", "/accounting", "/settings", "/store", "/setup"];
const STORE_SLUG_PATH_RE = /^\/[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.includes(pathname)) return true;
  if (pathname.startsWith("/auth/")) return true;
  if (pathname.startsWith("/invite/")) return true;
  if (
    STORE_SLUG_PATH_RE.test(pathname) &&
    !PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  ) {
    return true;
  }
  return false;
}

export const proxy = auth((req) => {
  const { pathname, search } = req.nextUrl;

  // Exclude internal cron endpoint from session middleware (protected by CRON_SECRET only)
  if (pathname === "/api/internal/recurring/run") {
    return NextResponse.next();
  }

  // Let API routes handle their own JSON 401/auth checks
  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  const isLoggedIn = Boolean(req.auth?.user?.id);

  if (pathname === "/login" && isLoggedIn) {
    const target = sanitizeCallbackUrl(
      req.nextUrl.searchParams.get("callbackUrl"),
      "/dashboard"
    );
    return NextResponse.redirect(new URL(target, req.url));
  }

  if (!isPublicPath(pathname) && !isLoggedIn) {
    const loginUrl = new URL("/login", req.url);
    if (pathname !== "/") {
      const callbackUrl = sanitizeCallbackUrl(`${pathname}${search}`, "/dashboard");
      loginUrl.searchParams.set("callbackUrl", callbackUrl);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}) as (request: NextRequest) => Promise<Response>;

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
