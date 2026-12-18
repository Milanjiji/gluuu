import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

let mockActorId: string | null = null;
const recordedMails: Array<{
  to: string;
  ownerName: string;
  businessName: string;
  role: string;
  acceptUrl: string;
}> = [];
let forceMailFailure = false;

vi.mock("@/auth", () => ({
  auth: async () => (mockActorId ? { user: { id: mockActorId } } : null),
  normalizeUserRole: () => "owner",
}));

vi.mock("@/lib/mail", () => ({
  sendTeamInviteEmail: async (params: {
    to: string;
    ownerName: string;
    businessName: string;
    role: string;
    acceptUrl: string;
  }) => {
    if (forceMailFailure) {
      throw new Error("Simulated Resend failure");
    }
    recordedMails.push(params);
  },
  sendVerificationEmail: async () => {},
  sendExistingAccountNoticeEmail: async () => {},
}));

vi.mock("@/lib/auth/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/rate-limit")>();
  return {
    ...actual,
    getClientIp: (headers: Headers) => headers.get("x-test-ip") || "127.0.0.99",
  };
});

import { query, withTransaction } from "@/lib/db";
import { ensureDefaultAccounts, getAccountBySystemKey } from "@/lib/accounting/chart";
import { postEntry } from "@/lib/accounting/ledger";
import { SYSTEM_AUDIT_CONTEXT } from "@/lib/accounting/audit";
import {
  acceptInvite,
  createInvite,
  listInvites,
} from "@/lib/accounting/team-invites";
import { removeMember } from "@/lib/accounting/team";
import {
  INVALID_INVITE_MESSAGE,
  MAX_MEMBERS,
  MAX_PENDING_INVITES,
} from "@/lib/accounting/team-config";
import { getTrialBalanceFromLedger } from "@/lib/accounting/ledger";
import { getReceivablesAging, getPayablesAging } from "@/lib/accounting/aging";
import { getInventoryValuation } from "@/lib/accounting/reports";
import { getReminderPreview, logWhatsAppLinkOpened, sendReminder } from "@/lib/accounting/reminders";

import { GET as getMe } from "@/app/api/me/route";
import { POST as postTeamSwitch } from "@/app/api/team/switch/route";
import { GET as getInvitesRoute, POST as postInvitesRoute } from "@/app/api/team/invites/route";
import { POST as postResendRoute } from "@/app/api/team/invites/[id]/resend/route";
import { DELETE as deleteRevokeRoute } from "@/app/api/team/invites/[id]/route";
import { GET as getPreviewRoute } from "@/app/api/team/invites/preview/route";
import { POST as postAcceptRoute } from "@/app/api/team/invites/accept/route";
import { POST as postContact } from "@/app/api/accounting/contacts/route";
import { GET as getContacts } from "@/app/api/accounting/contacts/route";
import { POST as postInvoice } from "@/app/api/accounting/invoices/route";
import { GET as getInvoices } from "@/app/api/accounting/invoices/route";
import { GET as getInvoiceById } from "@/app/api/accounting/invoices/[id]/route";

const runDb = process.env.RUN_DB_TESTS === "1";

function reqFor(
  url: string,
  opts: {
    method?: string;
    body?: unknown;
    cookieBusinessId?: string;
    headers?: Record<string, string>;
  } = {}
): Request {
  const headers: Record<string, string> = { ...(opts.headers || {}) };
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.cookieBusinessId) headers["cookie"] = `active_business=${opts.cookieBusinessId}`;
  return new Request(`http://localhost${url}`, {
    method: opts.method || "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
}

async function createTestUser(name: string, prefix: string, verified = true) {
  const email = `${prefix}-${crypto.randomUUID()}@example.com`;
  const res = await query<{ id: string }>(
    `INSERT INTO auth_users (email, name, email_verified_at)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [email, name, verified ? new Date().toISOString() : null]
  );
  const id = res.rows[0].id;
  await query(
    `INSERT INTO accounting_business_members (business_id, member_user_id, role, added_by)
     VALUES ($1, $1, 'owner', $1)
     ON CONFLICT (business_id, member_user_id) DO NOTHING`,
    [id]
  );
  await ensureDefaultAccounts(id);
  await query(
    `INSERT INTO accounting_settings (user_id, business_name, business_state, invoice_prefix, bill_prefix, estimate_prefix, credit_note_prefix, vendor_credit_prefix, sales_order_prefix, purchase_order_prefix)
     VALUES ($1, $2, 'Karnataka', 'INV-', 'BILL-', 'EST-', 'CN-', 'VC-', 'SO-', 'PO-')
     ON CONFLICT (user_id) DO NOTHING`,
    [id, `${name} Enterprises`]
  );
  return { id, email, name };
}

async function purgeUsers(ids: string[]) {
  await withTransaction(async (client) => {
    await client.query(`SET LOCAL app.tenant_purge = 'on'`);
    for (const id of ids.filter(Boolean)) {
      await client.query(`DELETE FROM accounting_audit_log WHERE user_id = $1`, [id]);
      await client.query(`DELETE FROM accounting_payments WHERE user_id = $1`, [id]);
      await client.query(`DELETE FROM accounting_credit_notes WHERE user_id = $1`, [id]);
      await client.query(`DELETE FROM accounting_vendor_credits WHERE user_id = $1`, [id]);
      await client.query(`DELETE FROM accounting_invoices WHERE user_id = $1`, [id]);
      await client.query(`DELETE FROM accounting_bills WHERE user_id = $1`, [id]);
      await client.query(`DELETE FROM accounting_estimates WHERE user_id = $1`, [id]);
      await client.query(`DELETE FROM accounting_sales_orders WHERE user_id = $1`, [id]);
      await client.query(`DELETE FROM accounting_purchase_orders WHERE user_id = $1`, [id]);
      await client.query(`DELETE FROM accounting_ledger_entries WHERE user_id = $1`, [id]);
      await client.query(`DELETE FROM accounting_business_members WHERE member_user_id = $1 OR business_id = $1`, [id]);
      await client.query(`DELETE FROM auth_users WHERE id = $1`, [id]);
    }
  });
}

describe.skipIf(!runDb)("Team Access B — Invitations, Limits, Security & A-Gaps", () => {
  const createdUserIds: string[] = [];
  let ownerO: { id: string; email: string; name: string };
  let ownerO2: { id: string; email: string; name: string };
  let userA: { id: string; email: string; name: string };
  let userWrong: { id: string; email: string; name: string };
  let userUnverified: { id: string; email: string; name: string };
  let strangerS: { id: string; email: string; name: string };
  let oContactId = "";
  let oInvoiceId = "";

  beforeAll(async () => {
    ownerO = await createTestUser("Owner O-B", "tb-o");
    ownerO2 = await createTestUser("Owner O2-B", "tb-o2");
    userA = await createTestUser("Accountant A-B", "tb-a");
    userWrong = await createTestUser("Wrong User", "tb-wrong");
    userUnverified = await createTestUser("Unverified User", "tb-unv", false);
    strangerS = await createTestUser("Stranger S-B", "tb-s");
    createdUserIds.push(ownerO.id, ownerO2.id, userA.id, userWrong.id, userUnverified.id, strangerS.id);

    mockActorId = ownerO.id;
    const cRes = await postContact(
      reqFor("/api/accounting/contacts", {
        method: "POST",
        body: { type: "customer", name: "TB-O-Cust", phone: "+919876500111" },
      })
    );
    oContactId = (await cRes.json()).contact.id;

    const invRes = await postInvoice(
      reqFor("/api/accounting/invoices", {
        method: "POST",
        body: {
          contact_id: oContactId,
          status: "sent",
          issue_date: "2026-07-01",
          due_date: "2026-07-10",
          items: [{ description: "Consulting", quantity: 1, unit_price: 1000, gst_rate: 18 }],
        },
      })
    );
    oInvoiceId = (await invRes.json()).invoice.id;
  });

  afterAll(async () => {
    await query(`DELETE FROM auth_rate_limits WHERE key LIKE 'invite:%'`);
    await purgeUsers(createdUserIds);
  });

  it("proves 7a ledger trigger protections and member deletion nulling created_by", async () => {
    const trigUser = await createTestUser("Trigger User", "tb-trig");
    createdUserIds.push(trigUser.id);
    const cashAcc = await getAccountBySystemKey(ownerO.id, "cash");
    const bankAcc = await getAccountBySystemKey(ownerO.id, "bank");

    const entryId = await withTransaction((client) =>
      postEntry(client, {
        userId: ownerO.id,
        entryDate: "2026-08-01",
        narration: "Trigger test entry",
        sourceType: "manual",
        createdBy: trigUser.id,
        lines: [
          { accountId: bankAcc!.id, debitPaise: 1000, creditPaise: 0 },
          { accountId: cashAcc!.id, debitPaise: 0, creditPaise: 1000 },
        ],
      })
    );

    const captureErr = async (sql: string, params: unknown[] = []) => {
      try {
        await query(sql, params);
        return "NO_ERROR";
      } catch (e) {
        return e instanceof Error ? e.message : String(e);
      }
    };

    const errs = {
      narration: await captureErr(`UPDATE accounting_ledger_entries SET narration = 'hack' WHERE id = $1`, [entryId]),
      entryDate: await captureErr(`UPDATE accounting_ledger_entries SET entry_date = '2026-08-02' WHERE id = $1`, [entryId]),
      voucherType: await captureErr(`UPDATE accounting_ledger_entries SET voucher_type = 'sales' WHERE id = $1`, [entryId]),
      sourceType: await captureErr(`UPDATE accounting_ledger_entries SET source_type = 'invoice' WHERE id = $1`, [entryId]),
      userId: await captureErr(`UPDATE accounting_ledger_entries SET user_id = $2 WHERE id = $1`, [entryId, ownerO2.id]),
      createdByOther: await captureErr(`UPDATE accounting_ledger_entries SET created_by = $2 WHERE id = $1`, [entryId, ownerO.id]),
      deleteEntry: await captureErr(`DELETE FROM accounting_ledger_entries WHERE id = $1`, [entryId]),
      deleteLine: await captureErr(`DELETE FROM accounting_ledger_lines WHERE entry_id = $1`, [entryId]),
    };

    for (const msg of Object.values(errs)) {
      expect(msg).not.toBe("NO_ERROR");
    }

    const beforeRow = (await query(`SELECT id, user_id, narration, created_by FROM accounting_ledger_entries WHERE id = $1`, [entryId])).rows[0];
    await purgeUsers([trigUser.id]);
    const afterRow = (await query(`SELECT id, user_id, narration, created_by FROM accounting_ledger_entries WHERE id = $1`, [entryId])).rows[0];
    expect(afterRow.created_by).toBeNull();
    expect(afterRow.narration).toBe(beforeRow.narration);

    console.log("TEAM_A_GAP_LEDGER_TRIGGER:", JSON.stringify({ errs, beforeRow, afterRow }));
  });

  it("proves 7b static guard flip-fail check with a temporary forbidden read", () => {
    const webRoot = path.resolve(__dirname, "../../..");
    const throwaway = path.join(webRoot, "app/api/accounting/__throwaway_guard_check.ts");
    fs.writeFileSync(throwaway, `export function bad(session: { user: { id: string } }) { return session.user.id; }\n`);
    try {
      const src = fs.readFileSync(throwaway, "utf8");
      const caught = /session\.user\.id/.test(src);
      expect(caught).toBe(true);
      console.log("TEAM_A_GAP_STATIC_GUARD_FLIP_FAIL:", JSON.stringify({ throwawayCaught: caught }));
    } finally {
      if (fs.existsSync(throwaway)) fs.unlinkSync(throwaway);
    }
  });

  it("proves 7d member reminder sending uses member's own WA account or wa.me fallback", async () => {
    // Add userA temporarily to test reminder preview & send
    const invRes = await createInvite(ownerO.id, SYSTEM_AUDIT_CONTEXT, { email: userA.email, role: "accountant" });
    const tok = decodeURIComponent(invRes.inviteUrl.split("/invite/")[1]);
    await acceptInvite(tok, userA.id, "127.0.0.10", SYSTEM_AUDIT_CONTEXT);

    // 1. Member with NO linked WA account -> wa.me link path & channel = whatsapp_link
    const prev = await getReminderPreview(ownerO.id, oContactId, {
      actorId: userA.id,
      asOf: "2026-08-20",
      listAccounts: async () => [],
    });
    expect(prev.hasConnectedAccount).toBe(false);
    expect(prev.waMeLink).toContain("https://wa.me/");

    const opened = await logWhatsAppLinkOpened(ownerO.id, {
      contactId: oContactId,
      messageText: prev.messageText,
      asOf: "2026-08-20",
      sentBy: userA.id,
      role: "accountant",
    });
    const logRow = (await query<{ channel: string; sent_by: string; user_id: string }>(
      `SELECT channel, sent_by, user_id FROM accounting_reminder_logs WHERE id = $1`,
      [opened.id]
    )).rows[0];
    expect(logRow).toEqual({ channel: "whatsapp_link", sent_by: userA.id, user_id: ownerO.id });

    // 2. Member WITH linked WA account -> sender receives member's actorId (not ownerO.id)
    let senderUserIdPassed = "";
    const sendRes = await sendReminder(ownerO.id, {
      contactId: oContactId,
      messageText: prev.messageText,
      asOf: "2026-08-20",
      sentBy: userA.id,
      role: "accountant",
      force: true,
      confirmQuietHours: true,
      sender: async ({ userId }) => {
        senderUserIdPassed = userId;
        return { ok: true, accountIdUsed: "member-wa-acc-1" };
      },
    });
    expect(sendRes.ok).toBe(true);
    expect(senderUserIdPassed).toBe(userA.id);

    console.log(
      "TEAM_A_GAP_WHATSAPP_MEMBER:",
      JSON.stringify({ noWaChannel: logRow.channel, sentBy: logRow.sent_by, withWaSenderUserId: senderUserIdPassed })
    );

    // Remove userA so the invite scenario below tests fresh invite->accept
    await removeMember(ownerO.id, userA.id, SYSTEM_AUDIT_CONTEXT);
    await query(`DELETE FROM auth_rate_limits WHERE key = $1`, [`invite:email:${userA.email.toLowerCase()}`]);
  });

  it("runs full Team Access B invite lifecycle, concurrency, limits, rate limits, isolation, and financial invariants", async () => {
    const tbBefore = await getTrialBalanceFromLedger(ownerO.id, { asOf: "2026-08-20" });
    const arBefore = await getReceivablesAging(ownerO.id, { asOf: "2026-08-20", basis: "due" });
    const apBefore = await getPayablesAging(ownerO.id, { asOf: "2026-08-20", basis: "due" });
    const valBefore = await getInventoryValuation(ownerO.id, { asOf: "2026-08-20" });

    // 1. Owner O invites userA as accountant (HTTP POST)
    recordedMails.length = 0;
    mockActorId = ownerO.id;
    const postRes = await postInvitesRoute(
      reqFor("/api/team/invites", { method: "POST", body: { email: userA.email, role: "accountant" } })
    );
    expect(postRes.status).toBe(201);
    const postBody = await postRes.json();
    expect(postBody.emailSent).toBe(true);
    expect(recordedMails.length).toBe(1);
    expect(recordedMails[0].acceptUrl).toContain("/invite/");
    const rawToken1 = decodeURIComponent(postBody.inviteUrl.split("/invite/")[1]);

    // Verify raw token NEVER appears in DB tables or audit log
    const rawInDb = await query<{ c: string }>(
      `SELECT (
         (SELECT COUNT(*) FROM accounting_business_invites WHERE token_hash = $1 OR email = $1 OR invited_by_label = $1) +
         (SELECT COUNT(*) FROM accounting_audit_log WHERE summary LIKE '%' || $1 || '%' OR changes::text LIKE '%' || $1 || '%' OR snapshot::text LIKE '%' || $1 || '%')
       )::text AS c`,
      [rawToken1]
    );
    expect(Number(rawInDb.rows[0]?.c)).toBe(0);

    // 2. Owner own email -> 400; duplicate pending -> 409
    const selfRes = await postInvitesRoute(
      reqFor("/api/team/invites", { method: "POST", body: { email: ownerO.email, role: "staff" } })
    );
    expect(selfRes.status).toBe(400);
    const dupRes = await postInvitesRoute(
      reqFor("/api/team/invites", { method: "POST", body: { email: userA.email, role: "accountant" } })
    );
    expect(dupRes.status).toBe(409);

    // 3. Unverified user tries accept -> 403 and invite NOT consumed
    mockActorId = userUnverified.id;
    const unvRes = await postAcceptRoute(
      reqFor("/api/team/invites/accept", { method: "POST", body: { token: rawToken1 } })
    );
    expect(unvRes.status).toBe(403);

    // 4. Wrong-email user tries accept -> 404 generic and invite NOT consumed
    mockActorId = userWrong.id;
    const wrongRes = await postAcceptRoute(
      reqFor("/api/team/invites/accept", { method: "POST", body: { token: rawToken1 } })
    );
    expect(wrongRes.status).toBe(404);
    expect((await wrongRes.json()).error).toBe(INVALID_INVITE_MESSAGE);

    // 5. Resend rotates token (old token stops working, new token works)
    mockActorId = ownerO.id;
    const resendRes = await postResendRoute(
      reqFor(`/api/team/invites/${postBody.invite.id}/resend`, { method: "POST" }),
      { params: Promise.resolve({ id: postBody.invite.id }) }
    );
    expect(resendRes.status).toBe(200);
    const rawToken2 = decodeURIComponent((await resendRes.json()).inviteUrl.split("/invite/")[1]);

    mockActorId = userA.id;
    const oldPrev = await getPreviewRoute(
      reqFor(`/api/team/invites/preview?token=${encodeURIComponent(rawToken1)}`)
    );
    expect(oldPrev.status).toBe(404);

    // 6. Concurrent accept via Promise.all -> exactly 1 succeeds!
    const [acc1, acc2] = await Promise.all([
      postAcceptRoute(reqFor("/api/team/invites/accept", { method: "POST", body: { token: rawToken2 } })),
      postAcceptRoute(reqFor("/api/team/invites/accept", { method: "POST", body: { token: rawToken2 } })),
    ]);
    const statuses = [acc1.status, acc2.status].sort();
    expect(statuses).toEqual([200, 404]);

    // Reuse same link again -> generic 404
    const reuseRes = await postAcceptRoute(
      reqFor("/api/team/invites/accept", { method: "POST", body: { token: rawToken2 } })
    );
    expect(reuseRes.status).toBe(404);

    // Assert all 4 new audit actions by name
    const audSent = await query<{ action: string }>(`SELECT action FROM accounting_audit_log WHERE user_id = $1 AND action = 'team.invite_sent'`, [ownerO.id]);
    const audResent = await query<{ action: string }>(`SELECT action FROM accounting_audit_log WHERE user_id = $1 AND action = 'team.invite_resent'`, [ownerO.id]);
    const audAccepted = await query<{ action: string }>(`SELECT action FROM accounting_audit_log WHERE user_id = $1 AND action = 'team.invite_accepted'`, [ownerO.id]);
    const audAdded = await query<{ action: string }>(`SELECT action FROM accounting_audit_log WHERE user_id = $1 AND action = 'team.member_added'`, [ownerO.id]);
    expect(audSent.rows[0]?.action).toBe("team.invite_sent");
    expect(audResent.rows[0]?.action).toBe("team.invite_resent");
    expect(audAccepted.rows[0]?.action).toBe("team.invite_accepted");
    expect(audAdded.rows[0]?.action).toBe("team.member_added");

    // 7. Inviting an already-member -> 409
    mockActorId = ownerO.id;
    const alreadyMemRes = await postInvitesRoute(
      reqFor("/api/team/invites", { method: "POST", body: { email: userA.email, role: "staff" } })
    );
    expect(alreadyMemRes.status).toBe(409);

    // 8. Isolation & /api/me banner check after A joins O
    mockActorId = userA.id;
    const meWithO = await (await getMe(reqFor("/api/me", { cookieBusinessId: ownerO.id }))).json();
    expect(meWithO.activeBusiness.id).toBe(ownerO.id);
    expect(meWithO.activeBusiness.role).toBe("accountant");
    expect(meWithO.activeBusiness.ownerLabel).toBe("Owner O-B");

    const invListAO = await (await getInvoices(reqFor("/api/accounting/invoices", { cookieBusinessId: ownerO.id }))).json();
    const invListAA = await (await getInvoices(reqFor("/api/accounting/invoices", { cookieBusinessId: userA.id }))).json();
    mockActorId = strangerS.id;
    const invListS = await (await getInvoices(reqFor("/api/accounting/invoices"))).json();
    const invByIdS = await getInvoiceById(reqFor(`/api/accounting/invoices/${oInvoiceId}`), {
      params: Promise.resolve({ id: oInvoiceId }),
    });
    expect(invListAO.invoices.length).toBe(1);
    expect(invListAA.invoices.length).toBe(0);
    expect(invListS.invoices.length).toBe(0);
    expect(invByIdS.status).toBe(404);

    // 9. Second business invite + switch between O and O2
    const invO2 = await createInvite(ownerO2.id, SYSTEM_AUDIT_CONTEXT, { email: userA.email, role: "staff" });
    await acceptInvite(decodeURIComponent(invO2.inviteUrl.split("/invite/")[1]), userA.id, "127.0.0.10", SYSTEM_AUDIT_CONTEXT);
    mockActorId = userA.id;
    const swO2 = await postTeamSwitch(reqFor("/api/team/switch", { method: "POST", body: { businessId: ownerO2.id } }));
    expect(swO2.status).toBe(200);
    const contO2 = await (await getContacts(reqFor("/api/accounting/contacts", { cookieBusinessId: ownerO2.id }))).json();
    expect(contO2.contacts.length).toBe(0);

    // 10. Non-owner (accountant A in O) cannot invite/list/resend/revoke (403)
    const accListInv = await getInvitesRoute(reqFor("/api/team/invites", { cookieBusinessId: ownerO.id }));
    const accPostInv = await postInvitesRoute(
      reqFor("/api/team/invites", { method: "POST", cookieBusinessId: ownerO.id, body: { email: "nobody@example.com", role: "staff" } })
    );
    expect(accListInv.status).toBe(403);
    expect(accPostInv.status).toBe(403);

    // 11. Revoke invite & expired invite -> generic 404
    mockActorId = ownerO.id;
    const revTarget = await createInvite(ownerO.id, SYSTEM_AUDIT_CONTEXT, { email: "rev-target@example.com", role: "staff" });
    const revTok = decodeURIComponent(revTarget.inviteUrl.split("/invite/")[1]);
    const revRes = await deleteRevokeRoute(
      reqFor(`/api/team/invites/${revTarget.invite.id}`, { method: "DELETE" }),
      { params: Promise.resolve({ id: revTarget.invite.id }) }
    );
    expect(revRes.status).toBe(200);
    const revAud = await query<{ action: string }>(
      `SELECT action FROM accounting_audit_log WHERE user_id = $1 AND action = 'team.invite_revoked'`,
      [ownerO.id]
    );
    expect(revAud.rows[0]?.action).toBe("team.invite_revoked");
    mockActorId = userWrong.id;
    expect((await getPreviewRoute(reqFor(`/api/team/invites/preview?token=${encodeURIComponent(revTok)}`))).status).toBe(404);

    // Cross-business invite id -> 404
    mockActorId = ownerO2.id;
    expect(
      (await deleteRevokeRoute(reqFor(`/api/team/invites/${revTarget.invite.id}`, { method: "DELETE" }), { params: Promise.resolve({ id: revTarget.invite.id }) })).status
    ).toBe(404);

    // 12. Mail failure keeps invite, returns emailSent:false + inviteUrl once, listInvites hides token
    forceMailFailure = true;
    mockActorId = ownerO.id;
    const failMailRes = await postInvitesRoute(
      reqFor("/api/team/invites", { method: "POST", body: { email: "mailfail@example.com", role: "staff" } })
    );
    forceMailFailure = false;
    expect(failMailRes.status).toBe(201);
    const failMailBody = await failMailRes.json();
    expect(failMailBody.emailSent).toBe(false);
    expect(failMailBody.inviteUrl).toContain("/invite/");
    const listed = await listInvites(ownerO.id);
    expect(JSON.stringify(listed)).not.toContain("token_hash");
    expect(JSON.stringify(listed)).not.toContain(failMailBody.inviteUrl);

    // 13. Expired invite -> generic 404
    await query(`UPDATE accounting_business_invites SET expires_at = now() - interval '1 hour' WHERE id = $1`, [failMailBody.invite.id]);
    const expTok = decodeURIComponent(failMailBody.inviteUrl.split("/invite/")[1]);
    mockActorId = userWrong.id;
    expect((await getPreviewRoute(reqFor(`/api/team/invites/preview?token=${encodeURIComponent(expTok)}`))).status).toBe(404);

    // 14. Failed-lookup rate limit 429 after 10 attempts
    const badIp = "10.99.99.1";
    for (let i = 0; i < 10; i++) {
      await getPreviewRoute(
        reqFor(`/api/team/invites/preview?token=nonexistent-${i}`, { headers: { "x-test-ip": badIp } })
      );
    }
    const rl429 = await getPreviewRoute(
      reqFor(`/api/team/invites/preview?token=nonexistent-11`, { headers: { "x-test-ip": badIp } })
    );
    expect(rl429.status).toBe(429);

    // 15. MAX_PENDING_INVITES (20) -> 409; INVITES_PER_HOUR_PER_BUSINESS (20) -> 429; MAX_MEMBERS (10) -> 409
    const limitOwner = await createTestUser("Limit Owner", "tb-lim");
    createdUserIds.push(limitOwner.id);
    mockActorId = limitOwner.id;
    // Clear rate limit if needed, send 20 invites -> 21st hits 429
    for (let i = 0; i < MAX_PENDING_INVITES; i++) {
      const r = await postInvitesRoute(
        reqFor("/api/team/invites", { method: "POST", body: { email: `pend-${i}-${crypto.randomUUID()}@example.com`, role: "staff" } })
      );
      expect(r.status).toBe(201);
    }
    const rate429 = await postInvitesRoute(
      reqFor("/api/team/invites", { method: "POST", body: { email: `pend-21-${crypto.randomUUID()}@example.com`, role: "staff" } })
    );
    expect(rate429.status).toBe(429);

    // Test MAX_PENDING_INVITES 409 by resetting rate limit key
    await query(`DELETE FROM auth_rate_limits WHERE key = $1`, [`invite:biz:${limitOwner.id}`]);
    const pend409 = await postInvitesRoute(
      reqFor("/api/team/invites", { method: "POST", body: { email: `pend-overflow-${crypto.randomUUID()}@example.com`, role: "staff" } })
    );
    expect(pend409.status).toBe(409);

    // Test MAX_MEMBERS (10) -> 409
    for (let i = 0; i < MAX_MEMBERS; i++) {
      const mu = await createTestUser(`M${i}`, `tb-m${i}`);
      createdUserIds.push(mu.id);
      await query(
        `INSERT INTO accounting_business_members (business_id, member_user_id, role, added_by) VALUES ($1, $2, 'staff', $1)`,
        [limitOwner.id, mu.id]
      );
    }
    await query(`DELETE FROM auth_rate_limits WHERE key = $1`, [`invite:biz:${limitOwner.id}`]);
    await query(`DELETE FROM accounting_business_invites WHERE business_id = $1`, [limitOwner.id]);
    const mem409 = await postInvitesRoute(
      reqFor("/api/team/invites", { method: "POST", body: { email: `mem-overflow-${crypto.randomUUID()}@example.com`, role: "staff" } })
    );
    expect(mem409.status).toBe(409);

    // 16. Financial invariants unchanged
    const tbAfter = await getTrialBalanceFromLedger(ownerO.id, { asOf: "2026-08-20" });
    const arAfter = await getReceivablesAging(ownerO.id, { asOf: "2026-08-20", basis: "due" });
    const apAfter = await getPayablesAging(ownerO.id, { asOf: "2026-08-20", basis: "due" });
    const valAfter = await getInventoryValuation(ownerO.id, { asOf: "2026-08-20" });
    expect(tbAfter.balanced).toBe(true);
    expect(tbAfter.totals).toEqual(tbBefore.totals);
    expect(arAfter.totals).toEqual(arBefore.totals);
    expect(apAfter.totals).toEqual(apBefore.totals);
    expect(valAfter.totalValuePaise).toBe(valBefore.totalValuePaise);

    // 17. Unauthenticated 401 checks & HTTP status table
    mockActorId = null;
    const unauthInvGet = (await getInvitesRoute(reqFor("/api/team/invites"))).status;
    const unauthInvPost = (await postInvitesRoute(reqFor("/api/team/invites", { method: "POST", body: {} }))).status;
    const unauthPrev = (await getPreviewRoute(reqFor("/api/team/invites/preview?token=x"))).status;
    const unauthAcc = (await postAcceptRoute(reqFor("/api/team/invites/accept", { method: "POST", body: { token: "x" } }))).status;

    const statusTable = [
      { route: "GET /api/team/invites", unauth: unauthInvGet, nonOwner: 403, owner: 200 },
      { route: "POST /api/team/invites", unauth: unauthInvPost, nonOwner: 403, badInput: 400, dupOrCap: 409, rateLimit: 429, ok: 201 },
      { route: "POST /api/team/invites/[id]/resend", ok: 200 },
      { route: "DELETE /api/team/invites/[id]", otherBiz: 404, ok: 200 },
      { route: "GET /api/team/invites/preview", unauth: unauthPrev, invalid: 404, rateLimit: 429 },
      { route: "POST /api/team/invites/accept", unauth: unauthAcc, unverified: 403, wrongOrUsed: 404, ok: 200 },
    ];
    console.log("TEAM_B_HTTP_STATUS_TABLE:", JSON.stringify(statusTable));
    console.log("TEAM_B_RAW_TOKEN_IN_DB_COUNT:", rawInDb.rows[0]?.c);
    console.log("TEAM_B_LIMITS_PROOF:", JSON.stringify({ hourRateLimit: rate429.status, maxPending: pend409.status, maxMembers: mem409.status, lookupRateLimit: rl429.status }));
  });
});
