import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  getCurrentFinancialYearRange,
  getDayBook,
  ReportValidationError,
} from "@/lib/accounting/reports";
import { query } from "@/lib/db";

const querySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(60).default(15),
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
    page: url.searchParams.get("page") || 1,
    pageSize: url.searchParams.get("pageSize") || 15,
  });
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid query parameters");
  }

  try {
    let from = parsed.data.from;
    let to = parsed.data.to;
    if (!from || !to) {
      const settingsRes = await query<{ financial_year_start_month: number | null }>(
        `SELECT financial_year_start_month FROM accounting_settings WHERE user_id = $1`,
        [userId]
      );
      const fy = getCurrentFinancialYearRange(
        Number(settingsRes.rows[0]?.financial_year_start_month ?? 4)
      );
      from = from || fy.from;
      to = to || fy.to;
    }

    const data = await getDayBook(userId, {
      from,
      to,
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    });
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
