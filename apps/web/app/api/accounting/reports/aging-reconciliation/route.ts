import { NextResponse } from "next/server";
import { z } from "zod";
import { getAgingReconciliation } from "@/lib/accounting/aging";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { ReportValidationError } from "@/lib/accounting/reports";

const sideSchema = z.enum(["receivable", "payable"]);

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const sideParsed = sideSchema.safeParse(url.searchParams.get("side")?.trim() || "receivable");
  if (!sideParsed.success) {
    return badRequest("side must be 'receivable' or 'payable'");
  }
  const asOf = url.searchParams.get("asOf")?.trim() || undefined;

  try {
    const data = await getAgingReconciliation(userId, {
      side: sideParsed.data,
      asOf,
    });
    return NextResponse.json({ success: true, ...data });
  } catch (err: unknown) {
    if (err instanceof ReportValidationError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
    throw err;
  }
}
