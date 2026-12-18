import { NextResponse } from "next/server";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { z } from "zod";
import { withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  formatPlainDate,
  requireAuthUser,
  uuidSchema } from "@/lib/accounting/helpers";
import {
  canTransitionRecurringStatus,
  findFirstOccurrenceOnOrAfter,
  type FrequencyUnit,
  nextRunAfter,
  type RecurringStatus,
  todayInTimezone,
} from "@/lib/accounting/recurrence";

const statusSchema = z.object({
  status: z.enum(["active", "paused"]),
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
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid profile id");

  const url = new URL(request.url);
  const backfill = url.searchParams.get("backfill") === "true";

  const body = await request.json().catch(() => null);
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid status");
  }
  const nextStatus = parsed.data.status;

  const txResult = await withTransaction(async (client) => {
    const curRes = await client.query<{
      id: string;
      status: RecurringStatus;
      frequency_unit: FrequencyUnit;
      frequency_interval: number;
      start_date: string;
      end_date: string | null;
      max_occurrences: number | null;
      occurrences_created: number;
      anchor_day: number | null;
      next_run_date: string | null;
      timezone: string;
    }>(
      `SELECT p.id, p.status, p.frequency_unit, p.frequency_interval,
              p.start_date::text AS start_date,
              p.end_date::text AS end_date,
              p.max_occurrences, p.occurrences_created, p.anchor_day,
              p.next_run_date::text AS next_run_date,
              COALESCE(s.timezone, 'Asia/Kolkata') AS timezone
       FROM accounting_recurring_profiles p
       LEFT JOIN accounting_settings s ON s.user_id = p.user_id
       WHERE p.id = $1 AND p.user_id = $2 AND p.deleted_at IS NULL
       FOR UPDATE OF p`,
      [id, userId]
    );
    const cur = curRes.rows[0];
    if (!cur) return { error: "Recurring profile not found", status: 404 as const };

    if (cur.status === nextStatus) {
      return { profile: { ...cur, next_run_date: formatPlainDate(cur.next_run_date) } };
    }

    if (!canTransitionRecurringStatus(cur.status, nextStatus)) {
      return {
        error: `Cannot change status from ${cur.status} to ${nextStatus}`,
        status: 400 as const,
      };
    }

    let finalStatus: RecurringStatus = nextStatus;
    let nextRunDate = cur.next_run_date ? cur.next_run_date.slice(0, 10) : null;
    let nextOccurrences = cur.occurrences_created;

    if (nextStatus === "active") {
      const shape = {
        start_date: cur.start_date.slice(0, 10),
        frequency_unit: cur.frequency_unit,
        frequency_interval: cur.frequency_interval,
        anchor_day: cur.anchor_day,
        end_date: cur.end_date ? cur.end_date.slice(0, 10) : null,
        max_occurrences: cur.max_occurrences,
        occurrences_created: cur.occurrences_created,
      };

      if (backfill) {
        nextRunDate = nextRunAfter(shape);
      } else {
        const today = todayInTimezone(cur.timezone);
        const found = findFirstOccurrenceOnOrAfter(shape, today);
        nextRunDate = found.nextDate;
        nextOccurrences = found.nextIndex;
      }
      if (nextRunDate === null) {
        finalStatus = "completed";
      }
    }

    const upRes = await client.query<{ [key: string]: unknown }>(
      `UPDATE accounting_recurring_profiles
       SET status = $3,
           next_run_date = $4::date,
           occurrences_created = $5,
           consecutive_failures = CASE WHEN $3 = 'active' THEN 0 ELSE consecutive_failures END,
           last_error = CASE WHEN $3 = 'active' THEN NULL ELSE last_error END,
           updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       RETURNING *`,
      [id, userId, finalStatus, nextRunDate, nextOccurrences]
    );

    const row = upRes.rows[0];
    await recordAudit(client, { userId, actor: await buildAuditContext(request), action: nextStatus === "paused" ? "recurring.pause" : "recurring.resume", entityType: "recurring_profile", entityId: id, before: { status: cur.status }, after: { status: finalStatus }, summary: `Status changed from ${cur.status} to ${finalStatus}` });
    return {
      profile: {
        ...row,
        start_date: formatPlainDate(row.start_date),
        end_date: formatPlainDate(row.end_date),
        next_run_date: formatPlainDate(row.next_run_date),
      },
    };
  });

  if ("error" in txResult) {
    return NextResponse.json(
      { success: false, error: txResult.error },
      { status: txResult.status }
    );
  }

  return NextResponse.json({ success: true, profile: txResult.profile });
}
