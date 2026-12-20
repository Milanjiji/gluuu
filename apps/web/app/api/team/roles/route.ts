import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  createCustomRole,
  listCustomRoles,
  normalizePermissions,
} from "@/lib/accounting/custom-roles";

const roleSchema = z.object({
  name: z.string().trim().min(2, "Role name must be at least 2 characters").max(50),
  permissions: z.record(
    z.string(),
    z.object({
      read: z.boolean().optional(),
      write: z.boolean().optional(),
      delete: z.boolean().optional(),
    })
  ),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roles = await listCustomRoles(authResult.businessId);
  return NextResponse.json({ success: true, roles });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = roleSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid role payload");
  }

  try {
    const role = await createCustomRole(
      authResult.businessId,
      parsed.data.name,
      normalizePermissions(parsed.data.permissions)
    );
    return NextResponse.json({ success: true, role }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create role";
    if (message.includes("unique") || message.includes("duplicate")) {
      return badRequest("A custom role with this name already exists");
    }
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
