import crypto from "crypto";
import { NextResponse } from "next/server";
import { withTransaction } from "@/lib/db";

// TODO: DELETE /api/masterdelete AND /masterdelete BEFORE PRODUCTION DEPLOYMENT!
const MASTER_DELETE_PASSWORD = process.env.MASTER_DELETE_PASSWORD || "7012881003";

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { success: false, error: "Not available in production" },
      { status: 404 }
    );
  }

  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  const input = typeof body?.password === "string" ? body.password.trim() : "";

  const a = Buffer.from(input, "utf8");
  const b = Buffer.from(MASTER_DELETE_PASSWORD, "utf8");
  const match = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!match) {
    return NextResponse.json(
      { success: false, error: "Invalid password" },
      { status: 403 }
    );
  }

  const wipedCount = await withTransaction(async (client) => {
    const tablesRes = await client.query<{ tablename: string }>(
      `SELECT tablename
       FROM pg_tables
       WHERE schemaname = 'public'
         AND tablename NOT LIKE '%migration%'
       ORDER BY tablename ASC`
    );

    const names = tablesRes.rows.map(
      (r) => `"${r.tablename.replace(/"/g, '""')}"`
    );
    if (names.length > 0) {
      for (const tbl of names) {
        await client.query(`ALTER TABLE ${tbl} DISABLE TRIGGER USER`);
      }
      await client.query(`TRUNCATE TABLE ${names.join(", ")} RESTART IDENTITY CASCADE`);
      for (const tbl of names) {
        await client.query(`ALTER TABLE ${tbl} ENABLE TRIGGER USER`);
      }
    }
    return names.length;
  });

  const res = NextResponse.json({
    success: true,
    wipedTables: wipedCount,
  });

  for (const cookieName of [
    "authjs.session-token",
    "__Secure-authjs.session-token",
    "next-auth.session-token",
    "__Secure-next-auth.session-token",
    "active_business",
  ]) {
    res.cookies.set(cookieName, "", { path: "/", maxAge: 0 });
  }

  return res;
}
