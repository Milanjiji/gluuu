import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { ACTIVE_BUSINESS_COOKIE } from "@/lib/accounting/business-context";
import { recordAudit } from "@/lib/accounting/audit";
import { query, withTransaction } from "@/lib/db";
import { proxyToService } from "@/lib/whatsapp/proxy";

const deleteSchema = z.object({
  confirmation: z.string().trim().min(1, "Confirmation is required"),
  password: z.string().optional(),
});

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const actorId = session.user.id;
  const body = await request.json().catch(() => null);
  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Confirmation is required" },
      { status: 400 }
    );
  }

  const userRes = await query<{
    id: string;
    email: string;
    name: string | null;
    password_hash: string | null;
    deleted_at: string | null;
  }>(
    `SELECT id, email, name, password_hash, deleted_at
     FROM auth_users
     WHERE id = $1
     LIMIT 1`,
    [actorId]
  );

  const user = userRes.rows[0];
  if (!user || user.deleted_at) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const ownerRes = await query<{ id: string }>(
    `SELECT id FROM accounting_business_members
     WHERE business_id = $1 AND member_user_id = $1 AND role = 'owner'
     LIMIT 1`,
    [actorId]
  );
  const ownsBusiness = Boolean(ownerRes.rows[0]);

  if (ownsBusiness) {
    if (parsed.data.confirmation.trim().toLowerCase() !== user.email.trim().toLowerCase()) {
      return NextResponse.json(
        { success: false, error: "Type your email address to confirm account and business deletion" },
        { status: 400 }
      );
    }
  } else {
    const conf = parsed.data.confirmation.trim().toLowerCase();
    if (conf !== "delete" && conf !== user.email.trim().toLowerCase()) {
      return NextResponse.json(
        { success: false, error: "Type your email address or DELETE to confirm account deletion" },
        { status: 400 }
      );
    }
  }

  if (user.password_hash) {
    const password = parsed.data.password || "";
    if (!password || !(await bcrypt.compare(password, user.password_hash))) {
      return NextResponse.json({ success: false, error: "Incorrect password" }, { status: 400 });
    }
  }

  // Unlink all WhatsApp accounts owned by this user on the server first (safe teardown order)
  const purgeRes = await proxyToService("/purge", undefined, { method: "POST" });
  if (!purgeRes.ok) {
    return NextResponse.json(
      {
        success: false,
        error: "Could not unlink your WhatsApp sessions from the server. Please try again.",
      },
      { status: 503 }
    );
  }

  // Single transaction:
  // - If user owns a business: purge the whole business (with app.tenant_purge = 'on')
  //   which cascades all business data + memberships of that business, AND removes any
  //   memberships this user held in other businesses (while leaving other businesses'
  //   documents, ledger lines, and audit rows untouched).
  // - If user does NOT own a business: delete only their memberships and personal auth/WA rows;
  //   non-tenant actor FKs on other businesses become NULL and audit actor_label snapshots stay.
  await withTransaction(async (client) => {
    await client.query(`SET LOCAL app.tenant_purge = 'on'`);
    if (ownsBusiness) {
      await recordAudit(client, {
        userId: user.id,
        actor: {
          actorUserId: actorId,
          actorRole: "owner",
          actorLabel: user.name || user.email || null,
          requestId: request.headers.get("x-request-id"),
          ip: null,
          userAgent: null,
          source: "web",
        },
        action: "account.deleted",
        entityType: "account",
        entityId: user.id,
        entityLabel: user.name || user.email || "Account",
        summary: "Account deleted; tenant data purged",
      });
      await client.query(`DELETE FROM accounting_audit_log WHERE user_id = $1`, [user.id]);
      await client.query(`DELETE FROM accounting_payments WHERE user_id = $1`, [user.id]);
      await client.query(`DELETE FROM accounting_credit_notes WHERE user_id = $1`, [user.id]);
      await client.query(`DELETE FROM accounting_vendor_credits WHERE user_id = $1`, [user.id]);
      await client.query(`DELETE FROM accounting_invoices WHERE user_id = $1`, [user.id]);
      await client.query(`DELETE FROM accounting_bills WHERE user_id = $1`, [user.id]);
      await client.query(`DELETE FROM accounting_estimates WHERE user_id = $1`, [user.id]);
      await client.query(`DELETE FROM accounting_sales_orders WHERE user_id = $1`, [user.id]);
      await client.query(`DELETE FROM accounting_purchase_orders WHERE user_id = $1`, [user.id]);
      await client.query(`DELETE FROM accounting_ledger_entries WHERE user_id = $1`, [user.id]);
    }
    await client.query(
      `DELETE FROM accounting_business_members WHERE member_user_id = $1 AND business_id <> $1`,
      [user.id]
    );
    await client.query(`DELETE FROM auth_users WHERE id = $1`, [user.id]);
  });

  const res = NextResponse.json({ success: true });
  res.cookies.delete(ACTIVE_BUSINESS_COOKIE);
  return res;
}
