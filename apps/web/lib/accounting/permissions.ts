import { NextResponse } from "next/server";
import type { UserRole } from "@/auth";
import { resolveBusinessContext } from "@/lib/accounting/business-context";
import type { FeatureKey, PermissionMap } from "@/lib/accounting/custom-roles";

export type Role = UserRole;
export type PermissionAction = "read" | "write" | "delete";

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

export function hasFeaturePermission(
  role: Role,
  feature: FeatureKey,
  action: PermissionAction,
  customPermissions?: PermissionMap | null
): boolean {
  if (role === "owner") return true;
  if (customPermissions) {
    return Boolean(customPermissions[feature]?.[action]);
  }
  if (role === "accountant") {
    return feature !== "team" && feature !== "settings";
  }
  if (role === "cashier") {
    return (feature === "pos" || feature === "invoices" || feature === "customers") && action !== "delete";
  }
  return action === "read";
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
