import { NextResponse } from "next/server";
import { getGstReconciliation } from "@/lib/accounting/gst-reports";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { ReportValidationError } from "@/lib/accounting/reports";

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const from = url.searchParams.get("from")?.trim() || undefined;
  const to = url.searchParams.get("to")?.trim() || undefined;

  try {
    const data = await getGstReconciliation(userId, { from, to });
    return NextResponse.json({ success: true, ...data });
  } catch (err: unknown) {
    if (err instanceof ReportValidationError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
    throw err;
  }
}
