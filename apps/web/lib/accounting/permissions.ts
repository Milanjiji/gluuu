import { NextResponse } from "next/server";
import type { UserRole } from "@/auth";
import { resolveBusinessContext } from "@/lib/accounting/business-context";

export type Role = UserRole;

export async function getSessionRole(request?: Request | null): Promise<Role> {
  const ctx = await resolveBusinessContext(request);
  return ctx?.role ?? "staff";
}

export async function requireRole(
  allowed: Role[],
  contextOrRole?: Role | { role: Role } | Request | null
): Promise<{ ok: true; role: Role } | { ok: false }> {
  let role: Role;
  if (typeof contextOrRole === "string") {
    role = contextOrRole;
  } else if (contextOrRole && typeof contextOrRole === "object" && "role" in contextOrRole) {
    role = contextOrRole.role;
  } else {
    const ctx = await resolveBusinessContext(contextOrRole ?? null);
    if (!ctx) return { ok: false };
    role = ctx.role;
  }
  if (allowed.includes(role)) {
    return { ok: true, role };
  }
  return { ok: false };
}

export function canSendReminders(role: Role): boolean {
  return role === "owner" || role === "accountant";
}

export function forbiddenResponse() {
  return NextResponse.json(
    { success: false, error: "Forbidden: insufficient role" },
    { status: 403 }
  );
}
