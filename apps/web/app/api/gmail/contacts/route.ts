import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  listGmailConnections,
  listGmailContacts,
  syncGmailContacts,
} from "@/lib/gmail/gmail";

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(
    ["owner", "accountant", "cashier", "staff"],
    authResult
  );
  if (!roleCheck.ok) return forbiddenResponse();

  const sourceGmail = new URL(request.url).searchParams.get("sourceGmail");
  const [accounts, contacts] = await Promise.all([
    listGmailConnections(authResult.businessId),
    listGmailContacts(authResult.businessId, sourceGmail),
  ]);

  return NextResponse.json({
    success: true,
    accounts: accounts.map((a) => ({ id: a.id, email: a.email })),
    contacts,
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = (await request.json().catch(() => ({}))) as {
    accountEmail?: string | null;
  };

  try {
    if (body.accountEmail) {
      const result = await syncGmailContacts(authResult.businessId, body.accountEmail);
      return NextResponse.json({ success: true, results: [result] });
    }
    const accounts = await listGmailConnections(authResult.businessId);
    if (accounts.length === 0) {
      return NextResponse.json(
        { success: false, error: "No Gmail account connected." },
        { status: 400 }
      );
    }
    const results = [];
    for (const acc of accounts) {
      results.push(await syncGmailContacts(authResult.businessId, acc.email));
    }
    return NextResponse.json({ success: true, results });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to sync contacts";
    return NextResponse.json({ success: false, error: msg }, { status: 400 });
  }
}
