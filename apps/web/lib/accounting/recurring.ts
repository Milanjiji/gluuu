import type { PoolClient } from "pg";
import { recordAudit, recurringAuditContext, type AuditContext } from "@/lib/accounting/audit";
import { getPool, query, withTransaction } from "@/lib/db";
import { createInvoiceInTx } from "@/lib/accounting/invoices";
import { createExpenseInTx } from "@/lib/accounting/expenses";
import { addCalendarDays } from "@/lib/accounting/estimates";
import {
  computeNextFailureState,
  type ExpenseRecurringPayload,
  type FrequencyUnit,
  type InvoiceRecurringPayload,
  listDueDates,
  nextRunAfter,
  todayInTimezone,
  validateRecurringPayload,
} from "@/lib/accounting/recurrence";

interface ProfileRow {
  id: string;
  user_id: string;
  kind: "invoice" | "expense";
  name: string;
  status: "active" | "paused" | "completed";
  frequency_unit: FrequencyUnit;
  frequency_interval: number;
  start_date: string;
  end_date: string | null;
  max_occurrences: number | null;
  occurrences_created: number;
  anchor_day: number | null;
  next_run_date: string | null;
  consecutive_failures: number;
  payload: unknown;
  timezone: string;
}

export interface RunDueProfilesResult {
  processed: number;
  created: number;
  failed: number;
  remaining: number;
}

/**
 * Processes due active recurring profiles.
 * Uses pg_try_advisory_lock per profile across its occurrence loop and
 * FOR UPDATE SKIP LOCKED inside each occurrence transaction so overlapping
 * runners never double-process a profile.
 */
export async function runDueProfiles(options: {
  now?: Date;
  userId?: string;
  profileId?: string;
  batchLimit?: number;
  capPerProfile?: number;
  timeBudgetMs?: number;
  afterWriteHook?: (client: PoolClient, documentId: string) => Promise<void>;
  audit?: AuditContext | null;
} = {}): Promise<RunDueProfilesResult> {
  const {
    now = new Date(),
    userId,
    profileId,
    batchLimit = 200,
    capPerProfile = 12,
    timeBudgetMs,
    afterWriteHook,
  } = options;
  const startedAt = Date.now();

  const conditions = [
    "p.deleted_at IS NULL",
    "p.status = 'active'",
    "p.next_run_date IS NOT NULL",
  ];
  const params: unknown[] = [];
  if (userId) {
    params.push(userId);
    conditions.push(`p.user_id = $${params.length}`);
  }
  if (profileId) {
    params.push(profileId);
    conditions.push(`p.id = $${params.length}`);
  }

  params.push(batchLimit + 1);
  const candidatesRes = await query<ProfileRow>(
    `SELECT p.id, p.user_id, p.kind, p.name, p.status,
            p.frequency_unit, p.frequency_interval,
            p.start_date::text AS start_date,
            p.end_date::text AS end_date,
            p.max_occurrences, p.occurrences_created, p.anchor_day,
            p.next_run_date::text AS next_run_date,
            p.consecutive_failures, p.payload,
            COALESCE(s.timezone, 'Asia/Kolkata') AS timezone
     FROM accounting_recurring_profiles p
     LEFT JOIN accounting_settings s ON s.user_id = p.user_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY p.next_run_date ASC, p.created_at ASC
     LIMIT $${params.length}`,
    params
  );

  const dueProfiles = candidatesRes.rows.filter((p) => {
    const today = todayInTimezone(p.timezone, now);
    return Boolean(p.next_run_date && p.next_run_date.slice(0, 10) <= today);
  });

  const hasMore = dueProfiles.length > batchLimit;
  const batch = dueProfiles.slice(0, batchLimit);

  let processed = 0;
  let created = 0;
  let failed = 0;

  const pool = getPool();
  const lockClient = await pool.connect();

  let timedOut = false;
  try {
    for (const candidate of batch) {
      if (timeBudgetMs && Date.now() - startedAt >= timeBudgetMs) {
        timedOut = true;
        break;
      }
      const lockRes = await lockClient.query<{ locked: boolean }>(
        `SELECT pg_try_advisory_lock(hashtext($1)) AS locked`,
        [candidate.id]
      );
      if (!lockRes.rows[0]?.locked) {
        continue;
      }

      try {
        processed += 1;
        // Re-read fresh profile state under lock
        const freshRes = await query<ProfileRow>(
          `SELECT p.id, p.user_id, p.kind, p.name, p.status,
                  p.frequency_unit, p.frequency_interval,
                  p.start_date::text AS start_date,
                  p.end_date::text AS end_date,
                  p.max_occurrences, p.occurrences_created, p.anchor_day,
                  p.next_run_date::text AS next_run_date,
                  p.consecutive_failures, p.payload,
                  COALESCE(s.timezone, 'Asia/Kolkata') AS timezone
           FROM accounting_recurring_profiles p
           LEFT JOIN accounting_settings s ON s.user_id = p.user_id
           WHERE p.id = $1 AND p.deleted_at IS NULL
           LIMIT 1`,
          [candidate.id]
        );
        const profile = freshRes.rows[0];
        if (!profile || profile.status !== "active" || !profile.next_run_date) {
          continue;
        }

        const today = todayInTimezone(profile.timezone, now);
        const dueDates = listDueDates(
          {
            start_date: profile.start_date.slice(0, 10),
            frequency_unit: profile.frequency_unit,
            frequency_interval: profile.frequency_interval,
            anchor_day: profile.anchor_day,
            end_date: profile.end_date ? profile.end_date.slice(0, 10) : null,
            max_occurrences: profile.max_occurrences,
            occurrences_created: profile.occurrences_created,
          },
          today,
          capPerProfile
        );

        let curOccurrences = profile.occurrences_created;
        let curFailures = profile.consecutive_failures;

        for (const scheduledDate of dueDates) {
          try {
            const occResult = await withTransaction(async (client) => {
              const pLock = await client.query<{ status: string }>(
                `SELECT status FROM accounting_recurring_profiles
                 WHERE id = $1 AND deleted_at IS NULL
                 FOR UPDATE SKIP LOCKED`,
                [profile.id]
              );
              if (!pLock.rows[0] || pLock.rows[0].status !== "active") {
                return { skipped: true as const };
              }

              // Skip if already succeeded for this scheduledDate
              const existingSuccess = await client.query<{ id: string }>(
                `SELECT id FROM accounting_recurring_runs
                 WHERE profile_id = $1 AND scheduled_date = $2::date AND status = 'success'
                 LIMIT 1`,
                [profile.id, scheduledDate]
              );
              if (existingSuccess.rows[0]) {
                return { skipped: true as const };
              }

              const validated = validateRecurringPayload(profile.kind, profile.payload);
              if (!validated.ok) {
                throw new Error(validated.error);
              }

              let docId = "";
              let warningNote: string | null = null;

              if (profile.kind === "invoice") {
                const tpl = validated.data as InvoiceRecurringPayload;
                const dueDate = addCalendarDays(scheduledDate, tpl.due_days ?? 15);
                const invRes = await createInvoiceInTx(client, {
                  userId: profile.user_id,
                  recurringProfileId: profile.id,
                  audit: options.audit ?? recurringAuditContext(profile.id),
                  afterWriteHook,
                  data: {
                    contact_id: tpl.contact_id,
                    status: tpl.create_status,
                    issue_date: scheduledDate,
                    due_date: dueDate,
                    discount: tpl.discount,
                    discount_type: tpl.discount_type,
                    is_inter_state: tpl.is_inter_state,
                    place_of_supply: tpl.place_of_supply,
                    notes: tpl.notes,
                    terms: tpl.terms,
                    items: tpl.lines,
                  },
                });
                if ("error" in invRes) {
                  throw new Error(invRes.error);
                }
                docId = invRes.invoice.id;
                if (invRes.warnings.length > 0) {
                  warningNote = invRes.warnings.map((w) => w.message).join("; ");
                }
              } else {
                const tpl = validated.data as ExpenseRecurringPayload;
                const expRes = await createExpenseInTx(client, {
                  userId: profile.user_id,
                  recurringProfileId: profile.id,
                  audit: recurringAuditContext(profile.id),
                  data: {
                    expense_account_id: tpl.expense_account_id,
                    vendor_id: tpl.vendor_id,
                    amount: tpl.amount,
                    gst_amount: tpl.gst_amount,
                    is_inter_state: tpl.is_inter_state,
                    expense_date: scheduledDate,
                    payment_method: tpl.payment_method,
                    bank_account_id: tpl.bank_account_id ?? null,
                    notes: tpl.notes,
                  },
                });
                if ("error" in expRes) {
                  throw new Error(expRes.error);
                }
                docId = expRes.expense.id;
                if (afterWriteHook) {
                  await afterWriteHook(client, docId);
                }
              }

              await client.query(
                `INSERT INTO accounting_recurring_runs (
                   user_id, profile_id, scheduled_date, status, document_type, document_id, error
                 )
                 VALUES ($1, $2, $3::date, 'success', $4, $5, $6)`,
                [
                  profile.user_id,
                  profile.id,
                  scheduledDate,
                  profile.kind,
                  docId,
                  warningNote,
                ]
              );

              const nextCount = curOccurrences + 1;
              const nextDate = nextRunAfter({
                start_date: profile.start_date.slice(0, 10),
                frequency_unit: profile.frequency_unit,
                frequency_interval: profile.frequency_interval,
                anchor_day: profile.anchor_day,
                end_date: profile.end_date ? profile.end_date.slice(0, 10) : null,
                max_occurrences: profile.max_occurrences,
                occurrences_created: nextCount,
              });
              const nextStatus = nextDate === null ? "completed" : "active";

              await client.query(
                `UPDATE accounting_recurring_profiles
                 SET occurrences_created = $2,
                     next_run_date = $3::date,
                     status = $4,
                     last_run_at = NOW(),
                     last_error = NULL,
                     consecutive_failures = 0,
                     updated_at = NOW()
                 WHERE id = $1`,
                [profile.id, nextCount, nextDate, nextStatus]
              );

              await recordAudit(client, { userId: profile.user_id, actor: recurringAuditContext(profile.id), action: "recurring.generated", entityType: "recurring_profile", entityId: profile.id, entityLabel: profile.name, summary: `Generated ${profile.kind} for ${scheduledDate}`, after: { document_id: docId, scheduled_date: scheduledDate }, related: { document_id: docId, document_type: profile.kind } });
              return { skipped: false as const, nextCount };
            });

            if (!occResult.skipped) {
              curOccurrences = occResult.nextCount;
              curFailures = 0;
              created += 1;
            }
          } catch (err: unknown) {
            const message =
              err instanceof Error ? err.message : "Failed to generate recurring document";
            const { nextFailures, nextStatus } = computeNextFailureState(curFailures);

            await withTransaction(async (errClient) => {
              await recordAudit(errClient, { userId: profile.user_id, actor: recurringAuditContext(profile.id), action: "recurring.failed", entityType: "recurring_profile", entityId: profile.id, entityLabel: profile.name, summary: `Generation failed for ${scheduledDate}`, after: { scheduled_date: scheduledDate, error: message } });
              await errClient.query(
                `INSERT INTO accounting_recurring_runs (
                   user_id, profile_id, scheduled_date, status, document_type, document_id, error
                 )
                 VALUES ($1, $2, $3::date, 'failed', NULL, NULL, $4)`,
                [profile.user_id, profile.id, scheduledDate, message]
              );
              await errClient.query(
                `UPDATE accounting_recurring_profiles
                 SET last_run_at = NOW(),
                     last_error = $2,
                     consecutive_failures = $3,
                     status = $4,
                     updated_at = NOW()
                 WHERE id = $1`,
                [profile.id, message, nextFailures, nextStatus]
              );
            });

            failed += 1;
            // Stop processing this profile for this run on failure
            break;
          }
        }
      } finally {
        await lockClient.query(`SELECT pg_advisory_unlock(hashtext($1))`, [
          candidate.id,
        ]);
      }
    }
  } finally {
    lockClient.release();
  }

  const remaining = hasMore
    ? Math.max(1, dueProfiles.length - processed)
    : timedOut
      ? Math.max(0, batch.length - processed)
      : 0;

  return {
    processed,
    created,
    failed,
    remaining,
  };
}
