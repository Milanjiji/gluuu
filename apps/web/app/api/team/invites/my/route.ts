import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { getPool, query } from "@/lib/db";
import { badRequest } from "@/lib/accounting/helpers";

export async function GET() {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const res = await query<{
    id: string;
    business_id: string;
    business_name: string;
    role: string;
    custom_role_name: string | null;
    expires_at: string;
    created_at: string;
  }>(
    `SELECT
       i.id,
       i.business_id,
       COALESCE(NULLIF(TRIM(u.name), ''), u.email, 'Business') AS business_name,
       i.role,
       cr.name AS custom_role_name,
       i.expires_at,
       i.created_at
     FROM accounting_business_invites i
     JOIN auth_users u ON u.id = i.business_id AND u.deleted_at IS NULL
     LEFT JOIN accounting_custom_roles cr ON cr.id = i.custom_role_id
     WHERE LOWER(i.email) = $1
       AND i.status = 'pending'
       AND i.expires_at > NOW()
     ORDER BY i.created_at DESC`,
    [email]
  );

  return NextResponse.json({ success: true, invites: res.rows });
}

const actionSchema = z.object({
  inviteId: z.string().uuid(),
  action: z.enum(["accept", "decline"]).default("decline"),
});

export async function POST(request: Request) {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Invalid invite action");
  }

  if (parsed.data.action === "decline") {
    await query(
      `UPDATE accounting_business_invites
       SET status = 'revoked', revoked_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND LOWER(email) = $2 AND status = 'pending'`,
      [parsed.data.inviteId, email]
    );
    return NextResponse.json({ success: true });
  }

  // Accept in-app
  const userRes = await query<{ id: string }>(
    `SELECT id FROM auth_users WHERE LOWER(email) = $1 AND deleted_at IS NULL LIMIT 1`,
    [email]
  );
  const userId = userRes.rows[0]?.id;
  if (!userId) {
    return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
  }

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const invRes = await client.query<{
      id: string;
      business_id: string;
      role: string;
      custom_role_id: string | null;
      invited_by: string | null;
    }>(
      `SELECT id, business_id, role, custom_role_id, invited_by
       FROM accounting_business_invites
       WHERE id = $1
         AND LOWER(email) = $2
         AND status = 'pending'
         AND expires_at > NOW()
       FOR UPDATE`,
      [parsed.data.inviteId, email]
    );

    const inv = invRes.rows[0];
    if (!inv) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { success: false, error: "Invitation not found or expired" },
        { status: 404 }
      );
    }

    await client.query(
      `INSERT INTO accounting_business_members (
         business_id, member_user_id, role, custom_role_id, added_by
       )
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (business_id, member_user_id)
       DO UPDATE SET
         role = EXCLUDED.role,
         custom_role_id = COALESCE(EXCLUDED.custom_role_id, accounting_business_members.custom_role_id)`,
      [inv.business_id, userId, inv.role, inv.custom_role_id, inv.invited_by]
    );

    await client.query(
      `UPDATE accounting_business_invites
       SET status = 'accepted', accepted_by = $2, accepted_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [inv.id, userId]
    );

    await client.query("COMMIT");
    return NextResponse.json({ success: true, businessId: inv.business_id });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("[team/invites/my] accept error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to accept invitation" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
