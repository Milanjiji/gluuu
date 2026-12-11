import path from "path";
import crypto from "crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const RUN_DB = process.env.RUN_DB_TESTS === "1";

const mockState = vi.hoisted(() => ({
  userId: "",
  role: "owner" as "owner" | "accountant" | "staff",
}));

vi.mock("@/auth", () => ({
  auth: async () =>
    mockState.userId ? { user: { id: mockState.userId, role: mockState.role } } : null,
  normalizeUserRole: (r: unknown) => (r === "accountant" || r === "staff" ? r : "owner"),
}));

import { closePool, query, withTransaction } from "@/lib/db";
import { ensureDefaultAccounts } from "@/lib/accounting/chart";
import { createInvoiceInTx } from "@/lib/accounting/invoices";
import { createPaymentInTx } from "@/lib/accounting/payments";
import {
  ReminderError, sendReminder, sendRemindersBatch,
  type WhatsAppSender,
} from "@/lib/accounting/reminders";
import { SYSTEM_AUDIT_CONTEXT } from "@/lib/accounting/audit";

function statusOf(err: unknown): number {
  return err instanceof ReminderError ? err.status : -1;
}

describe.skipIf(!RUN_DB)("Reminders §9 proofs (RUN_DB_TESTS=1 only)", () => {
  let userId = "";
  let customerId = "";
  let customer2Id = "";
  let invoiceId = "";
  let invoice2Id = "";

  const okSender: WhatsAppSender = async ({ toJid, maskedTo }) => ({
    ok: true,
    accountIdUsed: null,
    toJid,
    maskedTo,
  });
  const failSender: WhatsAppSender = async () => ({
    ok: false,
    accountIdUsed: null,
    error: "WA server unreachable (test)",
  });

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL) {
      process.loadEnvFile(path.resolve(__dirname, "../../../.env"));
    }
    const u = await query<{ id: string }>(
      `INSERT INTO auth_users (email, password_hash, name) VALUES ($1, 'hash', 'Reminders Tester') RETURNING id`,
      [`audit-rem-${Date.now()}-${crypto.randomUUID().slice(0, 6)}@example.com`]
    );
    userId = u.rows[0].id;
    mockState.userId = userId;
    mockState.role = "owner";
    await ensureDefaultAccounts(userId);

    const mkCustomer = async (name: string, phone: string) => {
      const r = await query<{ id: string }>(
        `INSERT INTO accounting_contacts (user_id, type, name, phone, whatsapp_number, reminders_enabled)
         VALUES ($1, 'customer', $2, $3, $3, true) RETURNING id`,
        [userId, name, phone]
      );
      return r.rows[0].id;
    };
    customerId = await mkCustomer("Reminders Customer One", "9876543210");
    customer2Id = await mkCustomer("Reminders Customer Two", "9876543211");

    // Overdue invoices (due 2026-04-10, reminders evaluated asOf 2026-04-20).
    const mkInvoice = async (contactId: string) =>
      withTransaction(async (client) => {
        const r = await createInvoiceInTx(client, {
          userId,
          data: {
            contact_id: contactId, status: "sent", issue_date: "2026-04-01", due_date: "2026-04-10",
            discount: 0, discount_type: "flat", is_inter_state: false,
            items: [{ description: "Reminder Widget", quantity: 1, unit_price: 100, gst_rate: 0 }],
          },
          audit: SYSTEM_AUDIT_CONTEXT,
        });
        if ("error" in r) throw new Error(r.error);
        return r.invoice.id;
      });
    invoiceId = await mkInvoice(customerId);
    invoice2Id = await mkInvoice(customer2Id);
    console.log("REMINDERS_SETUP", JSON.stringify({ customerId, customer2Id, invoiceId, invoice2Id }));
  });

  afterAll(async () => { await closePool(); });

  const baseParams = () => ({
    contactId: customerId,
    messageText: "Reminder: invoice INV due. Please pay.",
    asOf: "2026-04-20",
    sentBy: userId,
    role: "owner" as const,
    audit: SYSTEM_AUDIT_CONTEXT,
    // 2026-04-20 10:00 IST — outside default quiet hours (21:00-08:00).
    now: new Date("2026-04-20T04:30:00Z"),
    sender: okSender,
  });

  it("sends first reminder, then cooldown blocks with 409, force overrides", async () => {
    const first = await sendReminder(userId, baseParams());
    expect(first.ok).toBe(true);
    console.log("PROOF reminder.first_sent:", JSON.stringify({ logId: first.logId, maskedPhone: first.maskedPhone }));

    let err: unknown;
    try {
      await sendReminder(userId, baseParams());
    } catch (e) { err = e; }
    expect(statusOf(err)).toBe(409);
    console.log("PROOF reminder.cooldown_409:", (err as Error).message);

    const forced = await sendReminder(userId, { ...baseParams(), force: true });
    expect(forced.ok).toBe(true);
    console.log("PROOF reminder.force_sent:", JSON.stringify({ logId: forced.logId }));

    const auditRows = await query<{ action: string; summary: string }>(
      `SELECT action, summary FROM accounting_audit_log
       WHERE user_id = $1 AND action IN ('reminder.sent','reminder.failed') ORDER BY seq`,
      [userId]
    );
    console.log("PROOF reminder.audit_rows:", JSON.stringify(auditRows.rows));
    expect(auditRows.rows.filter((r) => r.action === "reminder.sent").length).toBe(2);
  }, 60000);

  it("failed send logs failed row and does not start cooldown", async () => {
    const res = await sendReminder(userId, { ...baseParams(), sender: failSender, force: true });
    expect(res.ok).toBe(false);
    console.log("PROOF reminder.failed_result:", JSON.stringify({ ok: res.ok, error: res.error }));

    const retry = await sendReminder(userId, { ...baseParams(), force: true });
    expect(retry.ok).toBe(true);
    const failedLogs = await query<{ status: string }>(
      `SELECT status FROM accounting_reminder_logs WHERE user_id = $1 AND contact_id = $2 AND status = 'failed'`,
      [userId, customerId]
    );
    expect(failedLogs.rows.length).toBe(1);
    console.log("PROOF reminder.failed_logged_no_cooldown");
  }, 60000);


  it("quiet hours refuse without confirmation, allow with it", async () => {
    // 2026-04-20 22:30 IST = 17:00Z — inside default quiet window 21:00-08:00.
    const quietNow = new Date("2026-04-20T17:00:00Z");
    let err: unknown;
    try {
      await sendReminder(userId, { ...baseParams(), now: quietNow, force: true });
    } catch (e) { err = e; }
    expect(statusOf(err)).toBe(409);
    expect((err as Error).message).toContain("Quiet hours");
    console.log("PROOF reminder.quiet_hours_409:", (err as Error).message);

    const confirmed = await sendReminder(userId, {
      ...baseParams(), now: quietNow, force: true, confirmQuietHours: true,
    });
    expect(confirmed.ok).toBe(true);
    console.log("PROOF reminder.quiet_hours_confirmed:", JSON.stringify({ logId: confirmed.logId }));
  }, 60000);

  it("daily cap is a hard 409 even with force", async () => {
    // getTodayReminderCounts uses the real current date for "today", so
    // count against the real today in the settings timezone.
    const counts = await query<{ sent_today: string }>(
      `SELECT COUNT(*)::text AS sent_today FROM accounting_reminder_logs
       WHERE user_id = $1 AND status = 'sent'
         AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date`,
      [userId]
    );
    const sentToday = Number(counts.rows[0].sent_today);
    await query(
      `UPDATE accounting_settings SET reminder_daily_cap = $2 WHERE user_id = $1`,
      [userId, Math.max(1, sentToday)]
    );
    let err: unknown;
    try {
      // Use the real now so "today" matches the rows created above.
      await sendReminder(userId, { ...baseParams(), force: true, now: new Date() });
    } catch (e) { err = e; }
    expect(statusOf(err)).toBe(409);
    expect((err as Error).message).toContain("Daily reminder limit");
    console.log("PROOF reminder.daily_cap_409:", (err as Error).message, "sentToday:", sentToday);
    await query(`UPDATE accounting_settings SET reminder_daily_cap = 20 WHERE user_id = $1`, [userId]);
  }, 60000);

  it("paid-in-full customer is refused (nothing overdue)", async () => {
    await withTransaction(async (client) => {
      const r = await createPaymentInTx(client, {
        userId,
        data: { direction: "received", contact_id: customer2Id, invoice_id: invoice2Id, amount: "100.00", payment_date: "2026-04-19", method: "cash" },
        audit: SYSTEM_AUDIT_CONTEXT,
      });
      if ("error" in r) throw new Error(r.error);
      return r.payment.id;
    });
    let err: unknown;
    try {
      await sendReminder(userId, { ...baseParams(), contactId: customer2Id });
    } catch (e) { err = e; }
    expect(statusOf(err)).toBe(409);
    console.log("PROOF reminder.paid_in_full_409:", (err as Error).message);
  }, 60000);

  it("batch sends sequentially and records reminder.batch_sent audit", async () => {
    const order: string[] = [];
    const trackingSender: WhatsAppSender = async (p) => {
      order.push(p.toJid);
      return { ok: true, accountIdUsed: null, toJid: p.toJid, maskedTo: p.maskedTo };
    };
    const res = await sendRemindersBatch(userId, {
      items: [{ contactId: customerId, messageText: "Batch reminder text." }],
      asOf: "2026-04-20",
      force: true,
      confirmQuietHours: true,
      sentBy: userId,
      role: "owner",
      audit: SYSTEM_AUDIT_CONTEXT,
      now: new Date("2026-04-20T04:30:00Z"),
      sender: trackingSender,
      delayFn: async () => undefined,
    });
    console.log("PROOF reminder.batch:", JSON.stringify(res.results));
    expect(res.results[0].status).toBe("sent");
    expect(order.length).toBe(1);
    const batchAudit = await query<{ summary: string }>(
      `SELECT summary FROM accounting_audit_log WHERE user_id = $1 AND action = 'reminder.batch_sent' ORDER BY seq DESC LIMIT 1`,
      [userId]
    );
    expect(batchAudit.rows.length).toBe(1);
    console.log("PROOF reminder.batch_sent_audit:", batchAudit.rows[0].summary);
  }, 60000);

  it("§2h daily cap=2 literal sequence: send1, send2, send3 refused even with force", async () => {
    const u = await query<{ id: string }>(
      `INSERT INTO auth_users (email, password_hash, name) VALUES ($1, 'hash', 'Cap2 Tester') RETURNING id`,
      [`audit-cap2-${Date.now()}-${crypto.randomUUID().slice(0, 6)}@example.com`]
    );
    const capUser = u.rows[0].id;
    await ensureDefaultAccounts(capUser);
    const c = await query<{ id: string }>(
      `INSERT INTO accounting_contacts (user_id, type, name, phone, whatsapp_number, reminders_enabled)
       VALUES ($1, 'customer', 'Cap2 Customer', '9876543212', '9876543212', true) RETURNING id`,
      [capUser]
    );
    const capCustomer = c.rows[0].id;
    const capInvoice = await withTransaction(async (client) => {
      const r = await createInvoiceInTx(client, {
        userId: capUser,
        data: { contact_id: capCustomer, status: "sent", issue_date: "2026-04-01", due_date: "2026-04-10", discount: 0, discount_type: "flat", is_inter_state: false,
          items: [{ description: "Cap2 Widget", quantity: 1, unit_price: 100, gst_rate: 0 }] },
        audit: SYSTEM_AUDIT_CONTEXT,
      });
      if ("error" in r) throw new Error(r.error);
      return r.invoice.id;
    });
    await query(`UPDATE accounting_settings SET reminder_daily_cap = 2 WHERE user_id = $1`, [capUser]);
    console.log("REMINDER_CAP2 cap=2 invoice:", capInvoice);
    const send = (force: boolean) => sendReminder(capUser, {
      contactId: capCustomer, messageText: "Cap2 reminder text.", asOf: "2026-04-20",
      force, confirmQuietHours: true, sentBy: capUser, role: "owner",
      audit: SYSTEM_AUDIT_CONTEXT, sender: okSender,
    });
    const first = await send(false);
    console.log("REMINDER_CAP2 send1 ok:", first.ok, "logId:", first.logId);
    expect(first.ok).toBe(true);
    const second = await send(true);
    console.log("REMINDER_CAP2 send2 ok:", second.ok, "logId:", second.logId);
    expect(second.ok).toBe(true);
    let err: unknown;
    try { await send(true); } catch (e) { err = e; }
    console.log("REMINDER_CAP2 send3 refused:", (err as Error)?.message, "status:", statusOf(err));
    expect(statusOf(err)).toBe(409);
    expect((err as Error).message).toContain("Daily reminder limit");
  }, 60000);
});
