import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { VOUCHER_TYPES } from "@/lib/accounting/ledger";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  getCurrentFinancialYearRange,
  getVoucherRegister,
  ReportValidationError,
} from "@/lib/accounting/reports";
import { query } from "@/lib/db";

const querySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  voucherType: z.enum(VOUCHER_TYPES).optional(),
  q: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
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
    voucherType: url.searchParams.get("voucherType") || undefined,
    q: url.searchParams.get("q") || undefined,
    page: url.searchParams.get("page") || 1,
    pageSize: url.searchParams.get("pageSize") || 50,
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

    const data = await getVoucherRegister(userId, {
      from,
      to,
      voucherType: parsed.data.voucherType,
      q: parsed.data.q,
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
