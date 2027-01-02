import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  ensureGmailTables,
  getGoogleOAuthCredentials,
  listGmailConnections,
} from "@/lib/gmail/gmail";

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(
    ["owner", "accountant", "cashier", "staff"],
    authResult
  );
  if (!roleCheck.ok) return forbiddenResponse();

  const { configured } = getGoogleOAuthCredentials();
  const conns = await listGmailConnections(authResult.businessId);

  return NextResponse.json({
    success: true,
    configured,
    connected: conns.length > 0,
    email: conns[0]?.email ?? null,
    accounts: conns.map((c) => ({ id: c.id, email: c.email })),
  });
}

export async function DELETE(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  await ensureGmailTables();
  const email = new URL(request.url).searchParams.get("email")?.trim();

  if (email) {
    await query(
      `DELETE FROM gmail_connections WHERE user_id = $1 AND email = $2`,
      [authResult.businessId, email]
    );
  } else {
    await query(`DELETE FROM gmail_connections WHERE user_id = $1`, [
      authResult.businessId,
    ]);
  }

  return NextResponse.json({ success: true });
}
