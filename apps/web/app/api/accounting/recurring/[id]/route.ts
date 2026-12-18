import { NextResponse } from "next/server";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  formatPlainDate,
  notFound,
  requireAuthUser,
  uuidSchema } from "@/lib/accounting/helpers";
import {
  describeRecurrence,
  type ExpenseRecurringPayload,
  type FrequencyUnit,
  type InvoiceRecurringPayload,
  nextRunAfter,
  previewNextDates,
  validateRecurringPayload,
} from "@/lib/accounting/recurrence";

const updateProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    frequency_unit: z.enum(["day", "week", "month", "year"]).optional(),
    frequency_interval: z.number().int().min(1).max(366).optional(),
    start_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "start_date must be YYYY-MM-DD")
      .optional(),
    end_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "end_date must be YYYY-MM-DD")
      .nullable()
      .optional(),
    max_occurrences: z.number().int().min(1).nullable().optional(),
    payload: z.unknown().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field is required to update",
  });

function serializeProfile(row: Record<string, unknown>) {
  const startDate = formatPlainDate(row.start_date) ?? String(row.start_date ?? "");
  const endDate = formatPlainDate(row.end_date);
  const nextRunDate = formatPlainDate(row.next_run_date);
  const unit = row.frequency_unit as FrequencyUnit;
  const interval = Number(row.frequency_interval || 1);
  const anchorDay = row.anchor_day !== null && row.anchor_day !== undefined ? Number(row.anchor_day) : null;
  const maxOcc =
    row.max_occurrences !== null && row.max_occurrences !== undefined
      ? Number(row.max_occurrences)
      : null;
  const occCreated = Number(row.occurrences_created || 0);
  const preview =
    row.status === "completed"
      ? []
      : previewNextDates(
          {
            start_date: startDate,
            frequency_unit: unit,
            frequency_interval: interval,
            anchor_day: anchorDay,
            end_date: endDate,
            max_occurrences: maxOcc,
            occurrences_created: occCreated,
          },
          3
        );

  return {
    ...row,
    start_date: startDate,
    end_date: endDate,
    next_run_date: nextRunDate,
    frequency_interval: interval,
    max_occurrences: maxOcc,
    occurrences_created: occCreated,
    consecutive_failures: Number(row.consecutive_failures || 0),
    frequency_label: describeRecurrence(unit, interval),
    next_dates_preview: preview,
  };
}

export async function GET(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid profile id");

  const res = await query(
    `SELECT p.*, c.name AS contact_name
     FROM accounting_recurring_profiles p
     LEFT JOIN accounting_contacts c ON c.id = p.contact_id
     WHERE p.id = $1 AND p.user_id = $2 AND p.deleted_at IS NULL
     LIMIT 1`,
    [id, userId]
  );
  if (!res.rows[0]) return notFound("Recurring profile not found");

  return NextResponse.json({
    success: true,
    profile: serializeProfile(res.rows[0]),
  });
}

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

  const body = await request.json().catch(() => null);
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid update payload");
  }

  const d = parsed.data;
  const txResult = await withTransaction(async (client) => {
    const curRes = await client.query<{
      id: string;
      kind: "invoice" | "expense";
      status: "active" | "paused" | "completed";
      frequency_unit: FrequencyUnit;
      frequency_interval: number;
      start_date: string;
      end_date: string | null;
      max_occurrences: number | null;
      occurrences_created: number;
      anchor_day: number | null;
      contact_id: string | null;
      payload: unknown;
    }>(
      `SELECT id, kind, status, frequency_unit, frequency_interval,
              start_date::text AS start_date,
              end_date::text AS end_date,
              max_occurrences, occurrences_created, anchor_day, contact_id, payload
       FROM accounting_recurring_profiles
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [id, userId]
    );
    const cur = curRes.rows[0];
    if (!cur) return { error: "Recurring profile not found", status: 404 as const };

    const nextUnit = d.frequency_unit ?? cur.frequency_unit;
    const nextInterval = d.frequency_interval ?? cur.frequency_interval;
    const nextStart = d.start_date ?? cur.start_date.slice(0, 10);
    const nextEnd =
      d.end_date !== undefined ? d.end_date : cur.end_date ? cur.end_date.slice(0, 10) : null;
    const nextMax = d.max_occurrences !== undefined ? d.max_occurrences : cur.max_occurrences;
    const nextAnchor = d.start_date ? Number(nextStart.slice(8, 10)) : cur.anchor_day;

    if (nextEnd && nextEnd < nextStart) {
      return { error: "end_date must be on or after start_date", status: 400 as const };
    }

    let nextPayload = cur.payload;
    let nextContactId = cur.contact_id;
    let contactName: string | null = null;

    if (d.payload !== undefined) {
      const check = validateRecurringPayload(cur.kind, d.payload);
      if (!check.ok) return { error: check.error, status: 400 as const };
      nextPayload = check.data;
      if (cur.kind === "invoice") {
        nextContactId = (check.data as InvoiceRecurringPayload).contact_id;
      } else {
        nextContactId = (check.data as ExpenseRecurringPayload).vendor_id ?? null;
      }
    }

    if (nextContactId) {
      const cRes = await client.query<{ name: string }>(
        `SELECT name FROM accounting_contacts WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [nextContactId, userId]
      );
      contactName = cRes.rows[0]?.name ?? null;
    }

    const recomputedNext = nextRunAfter({
      start_date: nextStart,
      frequency_unit: nextUnit,
      frequency_interval: nextInterval,
      anchor_day: nextAnchor,
      end_date: nextEnd,
      max_occurrences: nextMax,
      occurrences_created: cur.occurrences_created,
    });
    const nextStatus = recomputedNext === null ? "completed" : cur.status === "completed" ? "active" : cur.status;

    const upRes = await client.query<{ [key: string]: unknown }>(
      `UPDATE accounting_recurring_profiles
       SET name = COALESCE($3, name),
           frequency_unit = $4,
           frequency_interval = $5,
           start_date = $6::date,
           end_date = $7::date,
           max_occurrences = $8,
           anchor_day = $9,
           next_run_date = $10::date,
           status = $11,
           payload = $12::jsonb,
           contact_id = $13,
           updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       RETURNING *`,
      [
        id,
        userId,
        d.name ?? null,
        nextUnit,
        nextInterval,
        nextStart,
        nextEnd,
        nextMax,
        nextAnchor,
        recomputedNext,
        nextStatus,
        JSON.stringify(nextPayload),
        nextContactId,
      ]
    );

    await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "recurring.update", entityType: "recurring_profile", entityId: id, entityLabel: String(upRes.rows[0]?.name ?? id), before: { ...cur }, after: { ...upRes.rows[0] } });
    return {
      profile: serializeProfile({ ...upRes.rows[0], contact_name: contactName }),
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

export async function DELETE(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid profile id");

  const res = await withTransaction(async (client) => {
    const beforeRes = await client.query<Record<string, unknown>>(`SELECT * FROM accounting_recurring_profiles WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL FOR UPDATE`, [id, userId]);
    const before = beforeRes.rows[0];
    if (!before) return null;
    const upd = await client.query<{ id: string }>(
      `UPDATE accounting_recurring_profiles
       SET deleted_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       RETURNING id`,
      [id, userId]
    );
    await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "recurring.delete", entityType: "recurring_profile", entityId: id, entityLabel: String(before.name ?? id), before: { ...before }, summary: `Recurring profile ${String(before.name ?? id)} deleted` });
    return upd.rows[0];
  });
  if (!res) return notFound("Recurring profile not found");

  return NextResponse.json({ success: true });
}
