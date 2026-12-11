import { NextResponse } from "next/server";
import { auth, normalizeUserRole } from "@/auth";

export type Role = "owner" | "accountant" | "staff";

export async function getSessionRole(): Promise<Role> {
  try {
    const session = await auth();
    return normalizeUserRole(session?.user?.role);
  } catch {
    return "owner";
  }
}

export async function requireRole(
  allowed: Role[]
): Promise<{ ok: true; role: Role } | { ok: false }> {
  const role = await getSessionRole();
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
