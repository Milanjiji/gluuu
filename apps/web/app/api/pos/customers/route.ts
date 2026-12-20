import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { normalizeWhatsAppNumber } from "@/lib/accounting/reminders-math";
import { query, withTransaction } from "@/lib/db";

const quickCustomerSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required").max(120),
  phone: z.string().trim().min(7, "Phone number is required").max(25),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim();
  const params: unknown[] = [authResult.businessId];
  let filter = "";
  if (q) {
    params.push(`%${q}%`);
    filter = `AND (name ILIKE $2 OR phone ILIKE $2)`;
  }

  // Strictly return ONLY id, name, phone, is_walk_in (never balances, ledger totals, or GSTIN)
  const res = await query<{
    id: string;
    name: string;
    phone: string | null;
    is_walk_in: boolean;
  }>(
    `SELECT id, name, phone, is_walk_in
     FROM accounting_contacts
     WHERE user_id = $1 AND deleted_at IS NULL AND is_active = true
       AND type IN ('customer', 'both')
       ${filter}
     ORDER BY is_walk_in DESC, name ASC
     LIMIT 20`,
    params
  );

  return NextResponse.json({ success: true, customers: res.rows });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = quickCustomerSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid customer details");
  }

  const phoneChk = normalizeWhatsAppNumber(parsed.data.phone);
  if (!phoneChk.ok) {
    return badRequest(phoneChk.error);
  }

  const audit = await buildAuditContext(request, "web", authResult);
  const customer = await withTransaction(async (client) => {
    const ins = await client.query<{
      id: string;
      name: string;
      phone: string | null;
      is_walk_in: boolean;
    }>(
      `INSERT INTO accounting_contacts (
         user_id, type, name, phone, whatsapp_number, reminders_enabled, is_active
       )
       VALUES ($1, 'customer', $2, $3, $3, true, true)
       RETURNING id, name, phone, is_walk_in`,
      [authResult.businessId, parsed.data.name, phoneChk.e164]
    );
    const row = ins.rows[0];

    await recordAudit(client, {
      userId: authResult.businessId,
      actor: audit,
      action: "contact.create",
      entityType: "contact",
      entityId: row.id,
      entityLabel: row.name,
      summary: `Created customer ${row.name} from POS`,
      after: { type: "customer", name: row.name, phone: row.phone },
    });

    return row;
  });

  return NextResponse.json({ success: true, customer }, { status: 201 });
}
