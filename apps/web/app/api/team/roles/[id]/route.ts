import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, notFound, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  deleteCustomRole,
  normalizePermissions,
  updateCustomRole,
} from "@/lib/accounting/custom-roles";

const updateSchema = z.object({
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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid role payload");
  }

  try {
    const updated = await updateCustomRole(
      authResult.businessId,
      id,
      parsed.data.name,
      normalizePermissions(parsed.data.permissions)
    );
    if (!updated) return notFound("Custom role not found");
    return NextResponse.json({ success: true, role: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update role";
    if (message.includes("unique") || message.includes("duplicate")) {
      return badRequest("A custom role with this name already exists");
    }
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  const deleted = await deleteCustomRole(authResult.businessId, id);
  if (!deleted) return notFound("Custom role not found");

  return NextResponse.json({ success: true });
}
