import { NextResponse } from "next/server";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  formatPlainDate,
  parsePagination,
  requireAuthUser } from "@/lib/accounting/helpers";
import {
  describeRecurrence,
  type ExpenseRecurringPayload,
  type FrequencyUnit,
  type InvoiceRecurringPayload,
  nextRunAfter,
  previewNextDates,
  validateRecurringPayload,
} from "@/lib/accounting/recurrence";

const createProfileSchema = z.object({
  kind: z.enum(["invoice", "expense"]),
  name: z.string().trim().min(1, "Profile name is required").max(200),
  frequency_unit: z.enum(["day", "week", "month", "year"]),
  frequency_interval: z.number().int().min(1).max(366),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "start_date must be YYYY-MM-DD"),
  end_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "end_date must be YYYY-MM-DD")
    .nullable()
    .optional()
    .default(null),
  max_occurrences: z.number().int().min(1).nullable().optional().default(null),
  payload: z.unknown(),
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

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);
  const kind = url.searchParams.get("kind")?.trim() || "";
  const status = url.searchParams.get("status")?.trim() || "";
  const q = url.searchParams.get("q")?.trim() || "";

  const conditions = ["p.user_id = $1", "p.deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (kind === "invoice" || kind === "expense") {
    params.push(kind);
    conditions.push(`p.kind = $${params.length}`);
  }
  if (status === "active" || status === "paused" || status === "completed") {
    params.push(status);
    conditions.push(`p.status = $${params.length}`);
  }
  if (q) {
    params.push(`%${q}%`);
    const idx = params.length;
    conditions.push(`(p.name ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx})`);
  }

  const where = conditions.join(" AND ");
  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total
       FROM accounting_recurring_profiles p
       LEFT JOIN accounting_contacts c ON c.id = p.contact_id
       WHERE ${where}`,
      params
    ),
    query(
      `SELECT p.*, c.name AS contact_name
       FROM accounting_recurring_profiles p
       LEFT JOIN accounting_contacts c ON c.id = p.contact_id
       WHERE ${where}
       ORDER BY p.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);
  return NextResponse.json({
    success: true,
    profiles: listRes.rows.map(serializeProfile),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createProfileSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid recurring profile");
  }

  const d = parsed.data;
  if (d.end_date && d.end_date < d.start_date) {
    return badRequest("end_date must be on or after start_date");
  }

  const payloadCheck = validateRecurringPayload(d.kind, d.payload);
  if (!payloadCheck.ok) {
    return badRequest(payloadCheck.error);
  }

  const anchorDay = Number(d.start_date.slice(8, 10));
  const nextRunDate = nextRunAfter({
    start_date: d.start_date,
    frequency_unit: d.frequency_unit,
    frequency_interval: d.frequency_interval,
    anchor_day: anchorDay,
    end_date: d.end_date,
    max_occurrences: d.max_occurrences,
    occurrences_created: 0,
  });

  const txResult = await withTransaction(async (client) => {
    let contactId: string | null = null;
    let contactName: string | null = null;

    if (d.kind === "invoice") {
      const tpl = payloadCheck.data as InvoiceRecurringPayload;
      contactId = tpl.contact_id;
      const cRes = await client.query<{ id: string; name: string; is_active: boolean }>(
        `SELECT id, name, is_active FROM accounting_contacts
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1`,
        [contactId, userId]
      );
      if (!cRes.rows[0]) return { error: "Customer not found", status: 404 as const };
      if (!cRes.rows[0].is_active) {
        return { error: "Selected customer is inactive", status: 400 as const };
      }
      contactName = cRes.rows[0].name;

      const itemIds = Array.from(
        new Set(tpl.lines.map((l) => l.item_id).filter(Boolean) as string[])
      );
      if (itemIds.length > 0) {
        const itRes = await client.query<{ id: string; is_active: boolean }>(
          `SELECT id, is_active FROM accounting_items
           WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
          [itemIds, userId]
        );
        if (itRes.rows.length !== itemIds.length) {
          return { error: "One or more referenced items not found", status: 400 as const };
        }
        if (itRes.rows.some((r) => !r.is_active)) {
          return { error: "One or more referenced items are inactive", status: 400 as const };
        }
      }
    } else {
      const tpl = payloadCheck.data as ExpenseRecurringPayload;
      const accRes = await client.query<{ id: string; type: string; is_active: boolean }>(
        `SELECT id, type, is_active FROM accounting_accounts
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1`,
        [tpl.expense_account_id, userId]
      );
      if (!accRes.rows[0]) return { error: "Expense account not found", status: 404 as const };
      if (accRes.rows[0].type !== "expense") {
        return { error: "Chosen account must be of type expense", status: 400 as const };
      }
      if (!accRes.rows[0].is_active) {
        return { error: "Expense account is inactive", status: 400 as const };
      }
      if (tpl.vendor_id) {
        contactId = tpl.vendor_id;
        const vRes = await client.query<{ id: string; name: string; is_active: boolean }>(
          `SELECT id, name, is_active FROM accounting_contacts
           WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1`,
          [contactId, userId]
        );
        if (!vRes.rows[0]) return { error: "Vendor not found", status: 404 as const };
        if (!vRes.rows[0].is_active) {
          return { error: "Selected vendor is inactive", status: 400 as const };
        }
        contactName = vRes.rows[0].name;
      }
    }

    const insRes = await client.query<{ [key: string]: unknown }>(
      `INSERT INTO accounting_recurring_profiles (
         user_id, kind, name, status, frequency_unit, frequency_interval,
         start_date, end_date, max_occurrences, anchor_day, next_run_date,
         payload, contact_id
       )
       VALUES ($1, $2, $3, 'active', $4, $5, $6::date, $7::date, $8, $9, $10::date, $11::jsonb, $12)
       RETURNING *`,
      [
        userId,
        d.kind,
        d.name,
        d.frequency_unit,
        d.frequency_interval,
        d.start_date,
        d.end_date,
        d.max_occurrences,
        anchorDay,
        nextRunDate,
        JSON.stringify(payloadCheck.data),
        contactId,
      ]
    );

    await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "recurring.create", entityType: "recurring_profile", entityId: String(insRes.rows[0].id), entityLabel: d.name, summary: `Recurring profile ${d.name} created`, after: { ...insRes.rows[0] }, related: { contact_id: contactId } });
    return {
      profile: serializeProfile({ ...insRes.rows[0], contact_name: contactName }),
    };
  });

  if ("error" in txResult) {
    return NextResponse.json(
      { success: false, error: txResult.error },
      { status: txResult.status }
    );
  }

  return NextResponse.json(
    { success: true, profile: txResult.profile },
    { status: 201 }
  );
}
