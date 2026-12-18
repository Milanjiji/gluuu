import { query, withTransaction } from "@/lib/db";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";
import { getAgingDocuments } from "@/lib/accounting/aging";
import { computeDaysOverdue } from "@/lib/accounting/aging-math";
import { fromPaise } from "@/lib/accounting/money";
import { canSendReminders, type Role } from "@/lib/accounting/permissions";
import { todayInTimezone } from "@/lib/accounting/recurrence";
import { parseValidDate, ReportValidationError } from "@/lib/accounting/reports";
import {
  BATCH_DELAY_MAX_MS,
  BATCH_DELAY_MIN_MS,
  BATCH_MAX_ITEMS,
  DEFAULT_REMINDER_LINE_TEMPLATE,
  DEFAULT_REMINDER_TEMPLATE,
  MAX_MESSAGE_LENGTH,
} from "@/lib/accounting/reminders-config";
import {
  buildWhatsAppLink,
  computeCooldownStatus,
  currentTimeInTimezoneHHMM,
  isDisconnectedWhatsAppError,
  isWithinQuietHours,
  maskPhone,
  normalizeWhatsAppNumber,
  renderReminderText,
  type ReminderInvoiceInput,
} from "@/lib/accounting/reminders-math";
import { signUserToken } from "@/lib/auth/user-token";
import { getServerSecret, getServerUrl } from "@/lib/whatsapp/proxy";

export class ReminderError extends Error {
  status: number;
  details?: Record<string, unknown>;
  constructor(message: string, status = 400, details?: Record<string, unknown>) {
    super(message);
    this.name = "ReminderError";
    this.status = status;
    this.details = details;
  }
}

export interface WhatsAppAccountSummary {
  id: string;
  name: string;
  status: string;
  phone?: string | null;
}

export interface WhatsAppSendParams {
  userId: string;
  accountId?: string;
  toJid: string;
  maskedTo: string;
  text: string;
}

export interface WhatsAppSendResult {
  ok: boolean;
  accountIdUsed: string | null;
  error?: string;
}

export type WhatsAppSender = (
  params: WhatsAppSendParams
) => Promise<WhatsAppSendResult>;

export interface ReminderSettings {
  businessName: string;
  timezone: string;
  reminderTemplate: string;
  reminderLineTemplate: string;
  minDaysOverdue: number;
  cooldownDays: number;
  dailyCap: number;
  quietStart: string;
  quietEnd: string;
}

export async function getReminderSettings(
  userId: string
): Promise<ReminderSettings> {
  const res = await query<{
    business_name: string | null;
    timezone: string | null;
    reminder_template: string | null;
    reminder_line_template: string | null;
    reminder_min_days_overdue: number | null;
    reminder_cooldown_days: number | null;
    reminder_daily_cap: number | null;
    reminder_quiet_start: string | null;
    reminder_quiet_end: string | null;
  }>(
    `SELECT business_name,
            timezone,
            reminder_template,
            reminder_line_template,
            reminder_min_days_overdue,
            reminder_cooldown_days,
            reminder_daily_cap,
            reminder_quiet_start::text AS reminder_quiet_start,
            reminder_quiet_end::text AS reminder_quiet_end
     FROM accounting_settings
     WHERE user_id = $1`,
    [userId]
  );

  const row = res.rows[0];
  return {
    businessName: row?.business_name?.trim() || "Our Business",
    timezone: row?.timezone?.trim() || "Asia/Kolkata",
    reminderTemplate: row?.reminder_template || DEFAULT_REMINDER_TEMPLATE,
    reminderLineTemplate:
      row?.reminder_line_template || DEFAULT_REMINDER_LINE_TEMPLATE,
    minDaysOverdue: row?.reminder_min_days_overdue ?? 1,
    cooldownDays: row?.reminder_cooldown_days ?? 3,
    dailyCap: row?.reminder_daily_cap ?? 20,
    quietStart: (row?.reminder_quiet_start || "21:00").slice(0, 5),
    quietEnd: (row?.reminder_quiet_end || "08:00").slice(0, 5),
  };
}

export async function listUserWhatsAppAccounts(
  userId: string
): Promise<WhatsAppAccountSummary[]> {
  try {
    const baseUrl = getServerUrl();
    const secret = getServerSecret();
    const res = await fetch(`${baseUrl}/whatsapp/instances`, {
      method: "GET",
      headers: {
        "x-server-secret": secret,
        "x-user-token": signUserToken(userId),
      },
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      success?: boolean;
      instances?: Array<{
        id: string;
        name?: string;
        status?: string;
        phone?: string | null;
      }>;
    };
    if (!Array.isArray(data.instances)) return [];
    return data.instances.map((i) => ({
      id: i.id,
      name: i.name || "WhatsApp Account",
      status: i.status || "disconnected",
      phone: i.phone ? maskPhone(i.phone) : null,
    }));
  } catch {
    return [];
  }
}

export const sendViaWhatsAppServer: WhatsAppSender = async ({
  userId,
  accountId,
  toJid,
  text,
}) => {
  try {
    const baseUrl = getServerUrl();
    const secret = getServerSecret();
    let targetAccountId = accountId;

    if (!targetAccountId) {
      const accounts = await listUserWhatsAppAccounts(userId);
      const openAcc =
        accounts.find((a) => a.status === "open") || accounts[0] || null;
      if (!openAcc) {
        return {
          ok: false,
          accountIdUsed: null,
          error: "No linked WhatsApp account found. Link an account or use Open in WhatsApp.",
        };
      }
      targetAccountId = openAcc.id;
    }

    const res = await fetch(
      `${baseUrl}/whatsapp/instances/${encodeURIComponent(targetAccountId)}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-server-secret": secret,
          "x-user-token": signUserToken(userId),
        },
        body: JSON.stringify({
          recipient: toJid,
          text,
          mediaType: "text",
        }),
        cache: "no-store",
      }
    );

    const payload = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      error?: string;
    };

    if (!res.ok || payload.success === false) {
      return {
        ok: false,
        accountIdUsed: targetAccountId,
        error: payload.error || `WhatsApp server returned status ${res.status}`,
      };
    }

    return {
      ok: true,
      accountIdUsed: targetAccountId,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      accountIdUsed: accountId || null,
      error:
        err instanceof Error
          ? err.message
          : "Failed to reach WhatsApp service",
    };
  }
};

export async function getTodayReminderCounts(
  userId: string,
  timezone: string,
  now: Date = new Date()
): Promise<{ sentToday: number; failedToday: number; todayYmd: string }> {
  const todayYmd = todayInTimezone(timezone, now);
  const res = await query<{ sent_cnt: string; fail_cnt: string }>(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'sent')::int::text AS sent_cnt,
       COUNT(*) FILTER (WHERE status = 'failed')::int::text AS fail_cnt
     FROM accounting_reminder_logs
     WHERE user_id = $1
       AND channel = 'whatsapp'
       AND (created_at AT TIME ZONE $2)::date = $3::date`,
    [userId, timezone, todayYmd]
  );

  return {
    sentToday: Number(res.rows[0]?.sent_cnt || 0),
    failedToday: Number(res.rows[0]?.fail_cnt || 0),
    todayYmd,
  };
}

export async function getReminderStatus(
  userId: string,
  options: {
    actorId?: string;
    now?: Date;
    listAccounts?: (userId: string) => Promise<WhatsAppAccountSummary[]>;
  } = {}
) {
  const settings = await getReminderSettings(userId);
  const now = options.now ?? new Date();
  const counts = await getTodayReminderCounts(userId, settings.timezone, now);
  const nowHHMM = currentTimeInTimezoneHHMM(settings.timezone, now);
  const quietHoursActive = isWithinQuietHours(
    nowHHMM,
    settings.quietStart,
    settings.quietEnd
  );
  const accounts = await (options.listAccounts ?? listUserWhatsAppAccounts)(
    options.actorId ?? userId
  );
  const connectedAccount = accounts.find((a) => a.status === "open") || null;

  return {
    timezone: settings.timezone,
    today: counts.todayYmd,
    sentToday: counts.sentToday,
    failedToday: counts.failedToday,
    dailyCap: settings.dailyCap,
    remainingToday: Math.max(0, settings.dailyCap - counts.sentToday),
    quietHoursActive,
    quietStart: settings.quietStart,
    quietEnd: settings.quietEnd,
    nowTime: nowHHMM,
    accounts,
    hasConnectedAccount: Boolean(connectedAccount),
    defaultAccountId: connectedAccount?.id || accounts[0]?.id || null,
  };
}

function validateAsOfDate(raw: string | undefined, timezone: string): string {
  const fallback = todayInTimezone(timezone);
  const target = raw?.trim() || fallback;
  const parsed = parseValidDate(target, "asOf date");
  const tomorrow = todayInTimezone(
    timezone,
    new Date(Date.now() + 24 * 60 * 60 * 1000)
  );
  if (parsed > tomorrow) {
    throw new ReportValidationError("asOf date cannot be later than tomorrow");
  }
  return parsed;
}

export async function renderReminderMessage(
  userId: string,
  contactId: string,
  options: {
    asOf?: string;
    templateOverride?: string;
    lineTemplateOverride?: string;
  } = {}
) {
  const settings = await getReminderSettings(userId);
  const asOf = validateAsOfDate(options.asOf, settings.timezone);

  const contactRes = await query<{
    id: string;
    name: string;
    type: string;
    phone: string | null;
    whatsapp_number: string | null;
    reminders_enabled: boolean;
    is_active: boolean;
  }>(
    `SELECT id, name, type, phone, whatsapp_number, reminders_enabled, is_active
     FROM accounting_contacts
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [contactId, userId]
  );

  const contact = contactRes.rows[0];
  if (!contact) {
    throw new ReminderError("Customer not found", 404);
  }
  if (contact.type !== "customer" && contact.type !== "both") {
    throw new ReminderError("Contact is not a customer", 400);
  }

  // Reuse aging service for single-customer overdue invoice due amounts
  const agingDocs = await getAgingDocuments(userId, {
    side: "receivable",
    contactId,
    asOf,
    basis: "due",
  });

  const overdueDocs: ReminderInvoiceInput[] = agingDocs.documents
    .filter((d) => d.daysOverdue >= settings.minDaysOverdue && d.amountDuePaise > 0)
    .sort((a, b) => b.daysOverdue - a.daysOverdue || a.date.localeCompare(b.date))
    .map((d) => ({
      id: d.id,
      invoiceNumber: d.number,
      issueDate: d.date,
      dueDate: d.dueDate || d.date,
      duePaise: d.amountDuePaise,
      daysOverdue: d.daysOverdue,
    }));

  const totalDuePaise = overdueDocs.reduce((s, i) => s + i.duePaise, 0);
  const oldestDays = overdueDocs.reduce(
    (m, i) => (i.daysOverdue > m ? i.daysOverdue : m),
    0
  );

  const rendered = renderReminderText({
    template: options.templateOverride ?? settings.reminderTemplate,
    lineTemplate: options.lineTemplateOverride ?? settings.reminderLineTemplate,
    customerName: contact.name,
    businessName: settings.businessName,
    asOfDate: asOf,
    invoices: overdueDocs,
  });

  return {
    contact,
    asOf,
    invoices: overdueDocs,
    invoiceIds: rendered.invoiceIds,
    totalDuePaise,
    totalDue: fromPaise(totalDuePaise),
    oldestDays,
    text: rendered.text,
  };
}

export async function getReminderQueue(
  userId: string,
  options: {
    asOf?: string;
    minDaysOverdue?: number;
    page?: number;
    pageSize?: number;
    q?: string;
    role?: Role;
    now?: Date;
  } = {}
) {
  const settings = await getReminderSettings(userId);
  const asOf = validateAsOfDate(options.asOf, settings.timezone);
  const minDays =
    options.minDaysOverdue !== undefined
      ? Math.max(0, Math.min(365, Math.trunc(options.minDaysOverdue)))
      : settings.minDaysOverdue;
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));
  const offset = (page - 1) * pageSize;
  const search = options.q?.trim() ? `%${options.q.trim()}%` : null;
  const now = options.now ?? new Date();
  const todayYmd = todayInTimezone(settings.timezone, now);
  const showFullPhone = options.role ? canSendReminders(options.role) : true;

  // Set-based queue: ONE main SQL statement (plus settings above).
  // Pre-aggregated JOINs replace per-invoice correlated subqueries;
  // a totals CTE replaces the duplicated totals query;
  // DISTINCT ON replaces per-contact last-log subqueries;
  // jsonb_agg returns the page invoices inside the same statement.
  // Due maths mirrors getAgingDocuments receivable due-on-date maths
  // (total - received payments <= asOf - credit-note allocations <= asOf).
  const mainRes = await query<{
    total_customers: number;
    grand_total_due_paise: string;
    contact_id: string | null;
    name: string | null;
    phone: string | null;
    whatsapp_number: string | null;
    total_due_paise: string | null;
    invoice_count: number | null;
    oldest_days: number | null;
    unused_paise: string;
    advance_paise: string;
    last_any_at: string | null;
    last_any_status: string | null;
    last_sent_at: string | null;
    invoices_json: Array<{
      id: string;
      invoice_number: string;
      issue_date: string;
      due_date: string;
      days_overdue: number;
      due_paise: string;
    }> | null;
  }>(
    `WITH paid AS (
       SELECT invoice_id,
              COALESCE(SUM(ROUND(amount * 100)::bigint), 0)::bigint AS paise
       FROM accounting_payments
       WHERE user_id = $1
         AND direction = 'received'
         AND deleted_at IS NULL
         AND payment_date <= $2::date
         AND invoice_id IS NOT NULL
       GROUP BY invoice_id
     ),
     cred AS (
       SELECT invoice_id,
              COALESCE(SUM(ROUND(amount * 100)::bigint), 0)::bigint AS paise
       FROM accounting_credit_note_allocations
       WHERE deleted_at IS NULL
         AND allocation_date <= $2::date
       GROUP BY invoice_id
     ),
     inv_due AS (
       SELECT
         i.id,
         i.contact_id,
         i.invoice_number,
         i.issue_date::text AS issue_date,
         COALESCE(i.due_date, i.issue_date)::text AS due_date,
         ($2::date - COALESCE(i.due_date, i.issue_date))::int AS days_overdue,
         (ROUND(i.total * 100)::bigint
           - COALESCE(p.paise, 0)
           - COALESCE(a.paise, 0)) AS due_paise
       FROM accounting_invoices i
       INNER JOIN accounting_contacts c
         ON c.id = i.contact_id
        AND c.user_id = $1
        AND c.deleted_at IS NULL
        AND c.is_active = TRUE
        AND c.reminders_enabled = TRUE
        AND c.type IN ('customer', 'both')
       LEFT JOIN paid p ON p.invoice_id = i.id
       LEFT JOIN cred a ON a.invoice_id = i.id
       WHERE i.user_id = $1
         AND i.deleted_at IS NULL
         AND i.status IN ('sent', 'partially_paid', 'paid')
         AND i.issue_date <= $2::date
         AND ($2::date - COALESCE(i.due_date, i.issue_date)) >= $3::int
         AND ($4::text IS NULL OR c.name ILIKE $4::text)
     ),
     overdue_by_contact AS (
       SELECT
         contact_id,
         SUM(due_paise)::bigint AS total_due_paise,
         COUNT(*)::int AS invoice_count,
         MAX(days_overdue)::int AS oldest_days
       FROM inv_due
       WHERE due_paise > 0
       GROUP BY contact_id
     ),
     cn_alloc AS (
       SELECT credit_note_id,
              COALESCE(SUM(ROUND(amount * 100)::bigint), 0)::bigint AS paise
       FROM accounting_credit_note_allocations
       WHERE deleted_at IS NULL
         AND allocation_date <= $2::date
       GROUP BY credit_note_id
     ),
     cn_paid AS (
       SELECT credit_note_id,
              COALESCE(SUM(ROUND(amount * 100)::bigint), 0)::bigint AS paise
       FROM accounting_payments
       WHERE direction = 'paid'
         AND deleted_at IS NULL
         AND payment_date <= $2::date
         AND credit_note_id IS NOT NULL
       GROUP BY credit_note_id
     ),
     unused AS (
       SELECT cn.contact_id,
              SUM(GREATEST(0,
                ROUND(cn.total * 100)::bigint
                - COALESCE(a.paise, 0)
                - COALESCE(p.paise, 0)))::bigint AS paise
       FROM accounting_credit_notes cn
       LEFT JOIN cn_alloc a ON a.credit_note_id = cn.id
       LEFT JOIN cn_paid p ON p.credit_note_id = cn.id
       WHERE cn.user_id = $1
         AND cn.deleted_at IS NULL
         AND cn.status IN ('open', 'closed')
         AND cn.credit_note_date <= $2::date
       GROUP BY cn.contact_id
     ),
     adv AS (
       SELECT p.contact_id,
              COALESCE(SUM(ROUND(p.amount * 100)::bigint), 0)::bigint AS paise
       FROM accounting_payments p
       WHERE p.user_id = $1
         AND p.deleted_at IS NULL
         AND p.direction = 'received'
         AND p.invoice_id IS NULL
         AND p.vendor_credit_id IS NULL
         AND p.payment_date <= $2::date
       GROUP BY p.contact_id
     ),
     last_any AS (
       SELECT DISTINCT ON (contact_id) contact_id, created_at::text AS at, status
       FROM accounting_reminder_logs
       WHERE user_id = $1
       ORDER BY contact_id, created_at DESC
     ),
     last_sent AS (
       SELECT DISTINCT ON (contact_id) contact_id, created_at::text AS at
       FROM accounting_reminder_logs
       WHERE user_id = $1 AND status = 'sent' AND channel = 'whatsapp'
       ORDER BY contact_id, created_at DESC
     ),
     totals AS (
       SELECT COUNT(*)::int AS total_customers,
              COALESCE(SUM(total_due_paise), 0)::bigint AS grand_total_due_paise
       FROM overdue_by_contact
     ),
     page AS (
       SELECT o.contact_id, c.name, c.phone, c.whatsapp_number,
              o.total_due_paise, o.invoice_count, o.oldest_days
       FROM overdue_by_contact o
       INNER JOIN accounting_contacts c ON c.id = o.contact_id AND c.user_id = $1
       ORDER BY o.total_due_paise DESC, c.name ASC
       LIMIT $5 OFFSET $6
     )
     SELECT
       t.total_customers,
       t.grand_total_due_paise::text AS grand_total_due_paise,
       p.contact_id,
       p.name,
       p.phone,
       p.whatsapp_number,
       p.total_due_paise::text AS total_due_paise,
       p.invoice_count,
       p.oldest_days,
       COALESCE(u.paise, 0)::bigint::text AS unused_paise,
       COALESCE(av.paise, 0)::bigint::text AS advance_paise,
       la.at AS last_any_at,
       la.status AS last_any_status,
       ls.at AS last_sent_at,
       (SELECT jsonb_agg(
          jsonb_build_object(
            'id', d.id,
            'invoice_number', d.invoice_number,
            'issue_date', d.issue_date,
            'due_date', d.due_date,
            'days_overdue', d.days_overdue,
            'due_paise', d.due_paise::text)
          ORDER BY d.days_overdue DESC, d.issue_date ASC)
        FROM inv_due d
        WHERE d.contact_id = p.contact_id) AS invoices_json
     FROM totals t
     LEFT JOIN page p ON TRUE
     LEFT JOIN unused u ON u.contact_id = p.contact_id
     LEFT JOIN adv av ON av.contact_id = p.contact_id
     LEFT JOIN last_any la ON la.contact_id = p.contact_id
     LEFT JOIN last_sent ls ON ls.contact_id = p.contact_id
     ORDER BY p.total_due_paise DESC NULLS LAST, p.name ASC NULLS LAST`,
    [userId, asOf, minDays, search, pageSize, offset]
  );

  const first = mainRes.rows[0];
  const totalCustomers = Number(first?.total_customers || 0);
  const grandTotalDuePaise = Number(first?.grand_total_due_paise || 0);

  const rows = mainRes.rows
    .filter((c) => c.contact_id)
    .map((c) => {
      const rawPhone = c.whatsapp_number?.trim() || c.phone?.trim() || null;
      const phoneCheck = normalizeWhatsAppNumber(rawPhone);
      const invs: ReminderInvoiceInput[] = (c.invoices_json || []).map((d) => ({
        id: d.id,
        invoiceNumber: d.invoice_number,
        issueDate: d.issue_date.slice(0, 10),
        dueDate: d.due_date.slice(0, 10),
        duePaise: Number(d.due_paise),
        daysOverdue: Number(d.days_overdue),
      }));
      const rendered = renderReminderText({
        template: settings.reminderTemplate,
        lineTemplate: settings.reminderLineTemplate,
        customerName: c.name || "",
        businessName: settings.businessName,
        asOfDate: asOf,
        invoices: invs,
      });

      const cooldown = computeCooldownStatus(
        c.last_sent_at || null,
        settings.cooldownDays,
        todayYmd,
        settings.timezone
      );

      const unusedCreditPaise = Number(c.unused_paise);
      const advancePaise = Number(c.advance_paise);
      const totalDuePaise = Number(c.total_due_paise);

      return {
        contactId: c.contact_id as string,
        contactName: c.name as string,
        phone: showFullPhone ? rawPhone : rawPhone ? maskPhone(rawPhone) : null,
        maskedPhone: rawPhone ? maskPhone(rawPhone) : null,
        hasValidPhone: phoneCheck.ok,
        phoneError: phoneCheck.ok ? null : phoneCheck.error,
        invoiceCount: Number(c.invoice_count),
        totalDuePaise,
        totalDue: fromPaise(totalDuePaise),
        unusedCreditPaise,
        unusedCredit: fromPaise(unusedCreditPaise),
        advancePaise,
        advance: fromPaise(advancePaise),
        hasCreditOrAdvanceNote: unusedCreditPaise > 0 || advancePaise > 0,
        oldestDays: Number(c.oldest_days),
        lastReminderAt: c.last_any_at || null,
        lastReminderStatus: c.last_any_status || null,
        inCooldown: cooldown.inCooldown,
        cooldownEndsOn: cooldown.cooldownEndsOn,
        invoiceIds: rendered.invoiceIds,
        suggestedMessage: rendered.text,
      };
    });

  return {
    asOf,
    minDaysOverdue: minDays,
    page,
    pageSize,
    total: totalCustomers,
    grandTotalDuePaise,
    grandTotalDue: fromPaise(grandTotalDuePaise),
    rows,
  };
}

export async function getReminderPreview(
  userId: string,
  contactId: string,
  options: {
    actorId?: string;
    asOf?: string;
    role?: Role;
    now?: Date;
    listAccounts?: (userId: string) => Promise<WhatsAppAccountSummary[]>;
  } = {}
) {
  const settings = await getReminderSettings(userId);
  const now = options.now ?? new Date();
  const status = await getReminderStatus(userId, {
    actorId: options.actorId,
    now,
    listAccounts: options.listAccounts,
  });
  const rendered = await renderReminderMessage(userId, contactId, {
    asOf: options.asOf,
  });

  const rawPhone =
    rendered.contact.whatsapp_number?.trim() ||
    rendered.contact.phone?.trim() ||
    null;
  const phoneCheck = normalizeWhatsAppNumber(rawPhone);

  const lastSentRes = await query<{ created_at: string }>(
    `SELECT created_at::text AS created_at
     FROM accounting_reminder_logs
     WHERE user_id = $1 AND contact_id = $2 AND status = 'sent' AND channel = 'whatsapp'
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId, contactId]
  );

  const cooldown = computeCooldownStatus(
    lastSentRes.rows[0]?.created_at || null,
    settings.cooldownDays,
    status.today,
    settings.timezone
  );

  const showFullPhone = options.role ? canSendReminders(options.role) : true;

  return {
    contactId,
    contactName: rendered.contact.name,
    remindersEnabled: rendered.contact.reminders_enabled,
    isActive: rendered.contact.is_active,
    asOf: rendered.asOf,
    messageText: rendered.text,
    invoices: rendered.invoices.map((i) => ({
      ...i,
      amountDue: fromPaise(i.duePaise),
    })),
    invoiceIds: rendered.invoiceIds,
    totalDuePaise: rendered.totalDuePaise,
    totalDue: rendered.totalDue,
    oldestDays: rendered.oldestDays,
    phoneOk: phoneCheck.ok,
    phoneError: phoneCheck.ok ? null : phoneCheck.error,
    maskedPhone: rawPhone ? maskPhone(rawPhone) : null,
    phone: showFullPhone ? rawPhone : rawPhone ? maskPhone(rawPhone) : null,
    waMeLink: phoneCheck.ok
      ? buildWhatsAppLink(phoneCheck.digits, rendered.text)
      : null,
    inCooldown: cooldown.inCooldown,
    cooldownEndsOn: cooldown.cooldownEndsOn,
    quietHoursActive: status.quietHoursActive,
    quietStart: status.quietStart,
    quietEnd: status.quietEnd,
    sentToday: status.sentToday,
    dailyCap: status.dailyCap,
    hasConnectedAccount: status.hasConnectedAccount,
    accounts: status.accounts,
  };
}

/**
 * Sends a single manual payment reminder over WhatsApp.
 *
 * WhatsApp account restriction risk:
 * Unsolicited bulk or rapid-fire messaging can lead WhatsApp to flag or restrict
 * the linked account. To mitigate this, we never send automatically, enforce a
 * per-customer cooldown (default 3 days), enforce a hard daily cap (default 20),
 * block quiet hours unless explicitly confirmed, and space out batch sends.
 */
export async function sendReminder(
  userId: string,
  params: {
    contactId: string;
    messageText: string;
    asOf?: string;
    whatsappAccountId?: string;
    force?: boolean;
    confirmQuietHours?: boolean;
    sentBy: string;
    role: Role;
    audit?: AuditContext | null;
    now?: Date;
    sender?: WhatsAppSender;
  }
) {
  // 1. Role check
  if (!canSendReminders(params.role)) {
    throw new ReminderError("You do not have permission to send reminders", 403);
  }

  const settings = await getReminderSettings(userId);
  const asOf = validateAsOfDate(params.asOf, settings.timezone);
  const now = params.now ?? new Date();
  const todayYmd = todayInTimezone(settings.timezone, now);

  // 2. Contact check: customer/both, active, reminders_enabled
  const cRes = await query<{
    id: string;
    name: string;
    type: string;
    phone: string | null;
    whatsapp_number: string | null;
    reminders_enabled: boolean;
    is_active: boolean;
  }>(
    `SELECT id, name, type, phone, whatsapp_number, reminders_enabled, is_active
     FROM accounting_contacts
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [params.contactId, userId]
  );
  const contact = cRes.rows[0];
  if (!contact) {
    throw new ReminderError("Customer not found", 404);
  }
  if (contact.type !== "customer" && contact.type !== "both") {
    throw new ReminderError("Reminders can only be sent to customers", 400);
  }
  if (!contact.is_active) {
    throw new ReminderError("Customer is inactive", 400);
  }
  if (!contact.reminders_enabled) {
    throw new ReminderError("Reminders are disabled for this customer", 400);
  }

  // 3. Phone validation
  const rawPhone =
    contact.whatsapp_number?.trim() || contact.phone?.trim() || null;
  const phoneCheck = normalizeWhatsAppNumber(rawPhone);
  if (!phoneCheck.ok) {
    throw new ReminderError(phoneCheck.error, 400);
  }

  // 4. Quiet hours check
  const nowHHMM = currentTimeInTimezoneHHMM(settings.timezone, now);
  if (
    !params.confirmQuietHours &&
    isWithinQuietHours(nowHHMM, settings.quietStart, settings.quietEnd)
  ) {
    throw new ReminderError(
      `Quiet hours are active (${settings.quietStart} to ${settings.quietEnd}). Confirm quiet hours override to send now.`,
      409
    );
  }

  // 5. Cooldown check (owner or accountant may override with force)
  const lastSentRes = await query<{ created_at: string }>(
    `SELECT created_at::text AS created_at
     FROM accounting_reminder_logs
     WHERE user_id = $1 AND contact_id = $2 AND status = 'sent' AND channel = 'whatsapp'
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId, params.contactId]
  );
  const cooldown = computeCooldownStatus(
    lastSentRes.rows[0]?.created_at || null,
    settings.cooldownDays,
    todayYmd,
    settings.timezone
  );
  if (cooldown.inCooldown && !params.force) {
    throw new ReminderError(
      `Customer is in cooldown until ${cooldown.cooldownEndsOn}. Use force to send anyway.`,
      409
    );
  }

  // 6. Daily cap check (hard limit even with force)
  const counts = await getTodayReminderCounts(userId, settings.timezone, now);
  if (counts.sentToday >= settings.dailyCap) {
    throw new ReminderError("Daily reminder limit reached.", 409);
  }

  // 7. Message validation
  const text = params.messageText.trim();
  if (!text) {
    throw new ReminderError("Message text cannot be empty", 400);
  }
  if (text.length > MAX_MESSAGE_LENGTH) {
    throw new ReminderError(
      `Message text cannot exceed ${MAX_MESSAGE_LENGTH} characters`,
      400
    );
  }

  // 8. Re-check live overdue amount
  const rendered = await renderReminderMessage(userId, params.contactId, { asOf });
  if (rendered.totalDuePaise <= 0 || rendered.invoiceIds.length === 0) {
    throw new ReminderError(
      "Nothing is overdue for this customer any more.",
      409
    );
  }

  // 9. Send through existing WhatsApp path using the SENDING PERSON's account (never log full phone)
  const masked = maskPhone(phoneCheck.digits);
  const sender = params.sender ?? sendViaWhatsAppServer;
  const sendRes = await sender({
    userId: params.sentBy,
    accountId: params.whatsappAccountId,
    toJid: phoneCheck.jid,
    maskedTo: masked,
    text,
  });

  const logStatus = sendRes.ok ? "sent" : "failed";
  const logRes = await withTransaction(async (client) => {
    const ins = await client.query<{ id: string; created_at: string }>(
    `INSERT INTO accounting_reminder_logs (
       user_id, contact_id, channel, status, message_text,
       amount_due_paise, as_of_date, invoice_ids,
       whatsapp_account_id, to_number, error, sent_by
     )
     VALUES ($1, $2, 'whatsapp', $3, $4, $5, $6::date, $7::uuid[], $8, $9, $10, $11)
     RETURNING id, created_at::text AS created_at`,
    [
      userId,
      params.contactId,
      logStatus,
      text,
      rendered.totalDuePaise,
      asOf,
      rendered.invoiceIds,
      sendRes.accountIdUsed,
      phoneCheck.e164,
      sendRes.ok ? null : sendRes.error || "Failed to send WhatsApp message",
      params.sentBy,
    ]
    );
    await recordAudit(client, { userId, actor: params.audit ?? null, action: sendRes.ok ? "reminder.sent" : "reminder.failed", entityType: "reminder_log", entityId: ins.rows[0].id, entityLabel: contact.name, summary: sendRes.ok ? `Reminder sent to ${contact.name}` : `Reminder failed for ${contact.name}`, after: { status: logStatus, contact_id: params.contactId, amount_due_paise: String(rendered.totalDuePaise), as_of_date: asOf, masked_phone: masked }, related: { contact_id: params.contactId, invoice_ids: rendered.invoiceIds } });
    return ins;
  });

  if (!sendRes.ok) {
    return {
      ok: false as const,
      logId: logRes.rows[0].id,
      status: "failed" as const,
      error: sendRes.error || "Failed to send WhatsApp message",
      maskedPhone: masked,
    };
  }

  return {
    ok: true as const,
    logId: logRes.rows[0].id,
    createdAt: logRes.rows[0].created_at,
    status: "sent" as const,
    maskedPhone: masked,
    amountDuePaise: rendered.totalDuePaise,
    invoiceIds: rendered.invoiceIds,
  };
}

function defaultBatchDelayMs(): number {
  return (
    BATCH_DELAY_MIN_MS +
    Math.floor(Math.random() * (BATCH_DELAY_MAX_MS - BATCH_DELAY_MIN_MS + 1))
  );
}

export async function sendRemindersBatch(
  userId: string,
  params: {
    items: Array<{
      contactId: string;
      messageText: string;
      expectedAmountDuePaise?: number;
    }>;
    asOf?: string;
    whatsappAccountId?: string;
    force?: boolean;
    confirmQuietHours?: boolean;
    sentBy: string;
    role: Role;
    audit?: AuditContext | null;
    now?: Date;
    sender?: WhatsAppSender;
    delayFn?: (ms: number) => Promise<void>;
  }
) {
  if (!canSendReminders(params.role)) {
    throw new ReminderError("You do not have permission to send reminders", 403);
  }
  if (params.items.length === 0) {
    throw new ReminderError("Select at least one customer", 400);
  }
  if (params.items.length > BATCH_MAX_ITEMS) {
    throw new ReminderError(
      `At most ${BATCH_MAX_ITEMS} reminders can be sent in one batch`,
      400
    );
  }

  const settings = await getReminderSettings(userId);
  const asOf = validateAsOfDate(params.asOf, settings.timezone);
  const sleep =
    params.delayFn ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));

  const results: Array<{
    contactId: string;
    status: "sent" | "skipped" | "failed";
    reason?: string;
    error?: string;
    httpStatus?: number;
    newMessageText?: string;
    newAmountDuePaise?: number;
    logId?: string;
  }> = [];

  let stoppedReason: string | null = null;

  for (let i = 0; i < params.items.length; i += 1) {
    const item = params.items[i];

    if (stoppedReason) {
      results.push({
        contactId: item.contactId,
        status: "skipped",
        reason: stoppedReason,
      });
      continue;
    }

    if (i > 0) {
      const waitMs = defaultBatchDelayMs();
      await sleep(waitMs);
    }

    // Verify customer still exists and check if amount changed since preview
    try {
      const latest = await renderReminderMessage(userId, item.contactId, { asOf });
      if (latest.totalDuePaise <= 0) {
        results.push({
          contactId: item.contactId,
          status: "skipped",
          httpStatus: 409,
          reason: "Nothing is overdue for this customer any more.",
        });
        continue;
      }
      if (
        item.expectedAmountDuePaise !== undefined &&
        latest.totalDuePaise !== item.expectedAmountDuePaise
      ) {
        results.push({
          contactId: item.contactId,
          status: "skipped",
          httpStatus: 409,
          reason: "Changed since preview",
          newMessageText: latest.text,
          newAmountDuePaise: latest.totalDuePaise,
        });
        continue;
      }

      const sendOut = await sendReminder(userId, {
        contactId: item.contactId,
        messageText: item.messageText,
        asOf,
        whatsappAccountId: params.whatsappAccountId,
        force: params.force,
        confirmQuietHours: params.confirmQuietHours,
        sentBy: params.sentBy,
        role: params.role,
        audit: params.audit ?? null,
        now: params.now,
        sender: params.sender,
      });

      if (!sendOut.ok) {
        results.push({
          contactId: item.contactId,
          status: "failed",
          error: sendOut.error,
          logId: sendOut.logId,
        });
        if (isDisconnectedWhatsAppError(sendOut.error)) {
          stoppedReason = "Stopped: WhatsApp account disconnected";
        }
      } else {
        results.push({
          contactId: item.contactId,
          status: "sent",
          logId: sendOut.logId,
        });
      }
    } catch (err: unknown) {
      if (err instanceof ReminderError) {
        if (err.status === 404) {
          results.push({
            contactId: item.contactId,
            status: "skipped",
            httpStatus: 404,
            reason: err.message,
          });
        } else {
          results.push({
            contactId: item.contactId,
            status: "skipped",
            httpStatus: err.status,
            reason: err.message,
          });
        }
      } else {
        results.push({
          contactId: item.contactId,
          status: "failed",
          error: err instanceof Error ? err.message : "Failed to send",
        });
      }
    }
  }

  const sentCount = results.filter((r) => r.status === "sent").length;
  const failedCount = results.filter((r) => r.status === "failed").length;
  await withTransaction(async (client) => {
    await recordAudit(client, { userId, actor: params.audit ?? null, action: "reminder.batch_sent", entityType: "reminder_batch", entityId: null, summary: `Batch reminders: ${sentCount} sent, ${failedCount} failed`, after: { sent_count: sentCount, failed_count: failedCount, total: params.items.length, stopped: Boolean(stoppedReason) }, related: { contact_ids: params.items.map((i) => i.contactId) } });
  });
  return {
    stopped: Boolean(stoppedReason),
    stoppedReason,
    results,
  };
}

export async function logWhatsAppLinkOpened(
  userId: string,
  params: {
    contactId: string;
    messageText: string;
    asOf?: string;
    sentBy: string;
    role: Role;
    audit?: AuditContext | null;
  }
) {
  if (!canSendReminders(params.role)) {
    throw new ReminderError("You do not have permission to send reminders", 403);
  }
  const settings = await getReminderSettings(userId);
  const asOf = validateAsOfDate(params.asOf, settings.timezone);
  const rendered = await renderReminderMessage(userId, params.contactId, { asOf });

  const rawPhone =
    rendered.contact.whatsapp_number?.trim() ||
    rendered.contact.phone?.trim() ||
    null;
  const phoneCheck = normalizeWhatsAppNumber(rawPhone);
  if (!phoneCheck.ok) {
    throw new ReminderError(phoneCheck.error, 400);
  }

  const text = params.messageText.trim();
  if (!text || text.length > MAX_MESSAGE_LENGTH) {
    throw new ReminderError("Invalid message text", 400);
  }

  const res = await withTransaction(async (client) => {
    const ins = await client.query<{ id: string; created_at: string }>(
    `INSERT INTO accounting_reminder_logs (
       user_id, contact_id, channel, status, message_text,
       amount_due_paise, as_of_date, invoice_ids,
       whatsapp_account_id, to_number, error, sent_by
     )
     VALUES ($1, $2, 'whatsapp_link', 'opened', $3, $4, $5::date, $6::uuid[], NULL, $7, NULL, $8)
     RETURNING id, created_at::text AS created_at`,
    [
      userId,
      params.contactId,
      text,
      rendered.totalDuePaise,
      asOf,
      rendered.invoiceIds,
      phoneCheck.e164,
      params.sentBy,
    ]
    );
    await recordAudit(client, { userId, actor: params.audit ?? null, action: "reminder.link_opened", entityType: "reminder_log", entityId: ins.rows[0].id, entityLabel: rendered.contact.name, summary: `WhatsApp link opened for ${rendered.contact.name}`, after: { status: "opened", contact_id: params.contactId, amount_due_paise: String(rendered.totalDuePaise), as_of_date: asOf }, related: { contact_id: params.contactId, invoice_ids: rendered.invoiceIds } });
    return ins;
  });

  return {
    id: res.rows[0].id,
    createdAt: res.rows[0].created_at,
    waMeLink: buildWhatsAppLink(phoneCheck.digits, text),
  };
}

function formatTimestampInTz(iso: string, tz: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: tz,
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export async function getReminderHistory(
  userId: string,
  options: {
    contactId?: string;
    invoiceId?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
    maskPhones?: boolean;
  } = {}
) {
  const settings = await getReminderSettings(userId);
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));
  const offset = (page - 1) * pageSize;

  const fromDate = options.from?.trim()
    ? parseValidDate(options.from.trim(), "from date")
    : null;
  const toDate = options.to?.trim()
    ? parseValidDate(options.to.trim(), "to date")
    : null;
  if (fromDate && toDate && fromDate > toDate) {
    throw new ReportValidationError("from date must be on or before to date");
  }

  const [countRes, rowsRes] = await Promise.all([
    query<{ total: string }>(
      `SELECT COUNT(*)::int::text AS total
       FROM accounting_reminder_logs l
       WHERE l.user_id = $1
         AND ($2::uuid IS NULL OR l.contact_id = $2::uuid)
         AND ($3::uuid IS NULL OR $3::uuid = ANY(l.invoice_ids))
         AND ($4::date IS NULL OR (l.created_at AT TIME ZONE $6)::date >= $4::date)
         AND ($5::date IS NULL OR (l.created_at AT TIME ZONE $6)::date <= $5::date)`,
      [
        userId,
        options.contactId || null,
        options.invoiceId || null,
        fromDate,
        toDate,
        settings.timezone,
      ]
    ),
    query<{
      id: string;
      contact_id: string;
      contact_name: string;
      channel: string;
      status: string;
      message_text: string;
      amount_due_paise: string;
      as_of_date: string;
      invoice_ids: string[];
      whatsapp_account_id: string | null;
      to_number: string;
      error: string | null;
      created_at: string;
    }>(
      `SELECT
         l.id,
         l.contact_id,
         c.name AS contact_name,
         l.channel,
         l.status,
         l.message_text,
         l.amount_due_paise::text AS amount_due_paise,
         l.as_of_date::text AS as_of_date,
         l.invoice_ids,
         l.whatsapp_account_id,
         l.to_number,
         l.error,
         l.created_at::text AS created_at
       FROM accounting_reminder_logs l
       INNER JOIN accounting_contacts c ON c.id = l.contact_id
       WHERE l.user_id = $1
         AND ($2::uuid IS NULL OR l.contact_id = $2::uuid)
         AND ($3::uuid IS NULL OR $3::uuid = ANY(l.invoice_ids))
         AND ($4::date IS NULL OR (l.created_at AT TIME ZONE $6)::date >= $4::date)
         AND ($5::date IS NULL OR (l.created_at AT TIME ZONE $6)::date <= $5::date)
       ORDER BY l.created_at DESC
       LIMIT $7 OFFSET $8`,
      [
        userId,
        options.contactId || null,
        options.invoiceId || null,
        fromDate,
        toDate,
        settings.timezone,
        pageSize,
        offset,
      ]
    ),
  ]);

  return {
    timezone: settings.timezone,
    page,
    pageSize,
    total: Number(countRes.rows[0]?.total || 0),
    rows: rowsRes.rows.map((r) => ({
      id: r.id,
      contactId: r.contact_id,
      contactName: r.contact_name,
      channel: r.channel,
      status: r.status,
      messageText: r.message_text,
      amountDuePaise: Number(r.amount_due_paise),
      amountDue: fromPaise(Number(r.amount_due_paise)),
      asOfDate: r.as_of_date.slice(0, 10),
      invoiceIds: r.invoice_ids || [],
      whatsappAccountId: r.whatsapp_account_id,
      toNumber: options.maskPhones ? maskPhone(r.to_number) : r.to_number,
      maskedToNumber: maskPhone(r.to_number),
      error: r.error,
      createdAt: r.created_at,
      createdAtLocal: formatTimestampInTz(r.created_at, settings.timezone),
    })),
  };
}

export { computeDaysOverdue };
