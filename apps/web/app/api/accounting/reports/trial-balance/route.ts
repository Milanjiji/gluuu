import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  getTrialBalance,
  ReportValidationError,
} from "@/lib/accounting/reports";

const querySchema = z.object({
  asOf: z.string().trim().optional(),
  from: z.string().trim().optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    asOf: url.searchParams.get("asOf") || undefined,
    from: url.searchParams.get("from") || undefined,
  });
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid query parameters");
  }

  try {
    const data = await getTrialBalance(userId, parsed.data);
    return NextResponse.json({
      success: true,
      ...data,
    });
  } catch (err: unknown) {
    if (err instanceof ReportValidationError) {
      return badRequest(err.message);
    }
    throw err;
  }
}
