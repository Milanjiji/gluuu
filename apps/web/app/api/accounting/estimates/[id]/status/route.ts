import { NextResponse } from "next/server";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { z } from "zod";
import { withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import {
  canTransitionEstimateStatus,
  ESTIMATE_STATUSES,
  type EstimateStatus,
  getLocalTodayIso,
  serializeEstimate } from "@/lib/accounting/estimates";

const statusSchema = z.object({
  status: z.enum(ESTIMATE_STATUSES),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid estimate id");

  const body = await request.json().catch(() => null);
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid status");
  }

  const nextStatus = parsed.data.status;
  const todayIso = getLocalTodayIso();

  const txResult = await withTransaction(async (client) => {
    const estRes = await client.query<{
      id: string;
      status: EstimateStatus;
    }>(
      `SELECT id, status
       FROM accounting_estimates
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [id, userId]
    );
    const est = estRes.rows[0];
    if (!est) return { error: "Estimate not found", status: 404 as const };

    if (est.status === "invoiced") {
      return {
        error: "This estimate has been converted to an invoice.",
        status: 400 as const,
      };
    }

    if (nextStatus === "invoiced") {
      return {
        error: "Status 'invoiced' can only be set by converting the estimate to an invoice.",
        status: 400 as const,
      };
    }

    if (est.status === nextStatus) {
      const cur = await client.query(
        `SELECT * FROM accounting_estimates WHERE id = $1 LIMIT 1`,
        [id]
      );
      return { estimate: serializeEstimate(cur.rows[0], todayIso) };
    }

    if (!canTransitionEstimateStatus(est.status, nextStatus)) {
      return {
        error: `Cannot change estimate status from ${est.status} to ${nextStatus}`,
        status: 400 as const,
      };
    }

    // Setting accepted stores accepted_at; declined stores declined_at; leaving them clears them.
    const updatedRes = await client.query(
      `UPDATE accounting_estimates
       SET status = $3,
           accepted_at = CASE WHEN $3 = 'accepted' THEN NOW() ELSE NULL END,
           declined_at = CASE WHEN $3 = 'declined' THEN NOW() ELSE NULL END,
           updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       RETURNING *`,
      [id, userId, nextStatus]
    );

    await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "estimate.status_change", entityType: "estimate", entityId: id, before: { status: est.status }, after: { status: nextStatus }, summary: `Status changed from ${est.status} to ${nextStatus}` });
    return { estimate: serializeEstimate(updatedRes.rows[0], todayIso) };
  });

  if ("error" in txResult) {
    return NextResponse.json(
      { success: false, error: txResult.error },
      { status: txResult.status }
    );
  }

  return NextResponse.json({
    success: true,
    estimate: txResult.estimate,
  });
}
