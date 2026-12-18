import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  getPartyBalances,
  ReportValidationError,
} from "@/lib/accounting/reports";

const querySchema = z.object({
  side: z.enum(["receivable", "payable"], {
    message: "side must be 'receivable' or 'payable'",
  }),
  asOf: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    side: url.searchParams.get("side") || "receivable",
    asOf: url.searchParams.get("asOf") || undefined,
    limit: url.searchParams.get("limit") || undefined,
  });
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid query parameters");
  }

  try {
    const data = await getPartyBalances(userId, parsed.data);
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
