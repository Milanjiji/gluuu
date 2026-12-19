import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { checkSlugAvailability } from "@/lib/store/store";

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const rawSlug = url.searchParams.get("slug") || "";
  const result = await checkSlugAvailability(authResult.businessId, rawSlug);
  return NextResponse.json({ success: true, ...result });
}
