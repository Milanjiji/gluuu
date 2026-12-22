import { NextResponse } from "next/server";
import { getGrnDetail } from "@/lib/accounting/grn";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid GRN id");

  const detail = await getGrnDetail(authResult.businessId, id);
  if (!detail) return notFound("GRN");

  return NextResponse.json({ success: true, ...detail });
}
