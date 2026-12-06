import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { query } from "@/lib/db";
import { proxyToService } from "@/lib/whatsapp/proxy";

const deleteSchema = z.object({
  confirmation: z.literal("DELETE", {
    error: "Type DELETE to confirm account deletion",
  }),
  password: z.string().optional(),
});

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const roleCheck = await requireRole(["owner"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Type DELETE to confirm" },
      { status: 400 }
    );
  }

  const userRes = await query<{ id: string; password_hash: string | null; deleted_at: string | null }>(
    `SELECT id, password_hash, deleted_at
     FROM auth_users
     WHERE id = $1
     LIMIT 1`,
    [session.user.id]
  );

  const user = userRes.rows[0];
  if (!user || user.deleted_at) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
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

  await query(`DELETE FROM auth_users WHERE id = $1`, [user.id]);

  return NextResponse.json({ success: true });
}
