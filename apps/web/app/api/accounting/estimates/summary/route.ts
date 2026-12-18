import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import {
  computeEstimateAcceptanceRate,
  ESTIMATE_STATUSES,
  getLocalTodayIso,
} from "@/lib/accounting/estimates";

export async function GET(request?: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const todayIso = getLocalTodayIso();

  const [statusRes, expiredRes] = await Promise.all([
    query<{ status: string; cnt: string | number; total_sum: string | number }>(
      `SELECT status, COUNT(*)::int AS cnt, COALESCE(SUM(total), 0) AS total_sum
       FROM accounting_estimates
       WHERE user_id = $1 AND deleted_at IS NULL
       GROUP BY status`,
      [userId]
    ),
    query<{ cnt: string | number }>(
      `SELECT COUNT(*)::int AS cnt
       FROM accounting_estimates
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND status IN ('draft','sent')
         AND valid_until IS NOT NULL
         AND valid_until < $2::date`,
      [userId, todayIso]
    ),
  ]);

  const byStatus: Record<string, { count: number; total: string }> = {};
  const countsMap: Record<string, number> = {};
  for (const st of ESTIMATE_STATUSES) {
    byStatus[st] = { count: 0, total: "0.00" };
    countsMap[st] = 0;
  }

  for (const row of statusRes.rows) {
    const count = Number(row.cnt || 0);
    const totalPaise = toPaise(row.total_sum ?? 0);
    byStatus[row.status] = { count, total: fromPaise(totalPaise) };
    countsMap[row.status] = count;
  }

  const acceptanceRate = computeEstimateAcceptanceRate({
    sent: countsMap.sent || 0,
    accepted: countsMap.accepted || 0,
    declined: countsMap.declined || 0,
    invoiced: countsMap.invoiced || 0,
  });

  return NextResponse.json({
    success: true,
    summary: {
      by_status: byStatus,
      open_sent_total: byStatus.sent.total,
      expired_count: Number(expiredRes.rows[0]?.cnt || 0),
      acceptance_rate: acceptanceRate,
    },
  });
}
