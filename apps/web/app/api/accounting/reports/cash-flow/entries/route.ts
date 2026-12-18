import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { ReportValidationError } from "@/lib/accounting/reports";
import {
  CASH_FLOW_CATEGORIES,
  getCashFlowCategoryEntries,
  type CashFlowCategoryKey,
} from "@/lib/accounting/statements";

const categoryKeys = CASH_FLOW_CATEGORIES.map((c) => c.key) as [
  CashFlowCategoryKey,
  ...CashFlowCategoryKey[],
];

const querySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  category: z.enum(categoryKeys),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(200).optional().default(25),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    from: url.searchParams.get("from") || undefined,
    to: url.searchParams.get("to") || undefined,
    category: url.searchParams.get("category") || undefined,
    page: url.searchParams.get("page") || undefined,
    pageSize: url.searchParams.get("pageSize") || undefined,
  });
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid query parameters");
  }

  try {
    const data = await getCashFlowCategoryEntries(userId, parsed.data);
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
