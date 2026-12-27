import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { ensureDefaultAccounts } from "@/lib/accounting/chart";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { hashMpin } from "@/lib/accounting/mpin";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const setupSchema = z.object({
  ownerName: z.string().trim().min(1, "Your name is required").max(80),
  businessName: z.string().trim().min(1, "Business name is required").max(120),
  phone: z.string().trim().min(6, "Enter a valid phone number").max(30),
  businessState: z.string().trim().max(80).nullable().optional(),
  businessSector: z
    .enum(["general", "apparel", "grocery", "electronics", "hardware", "jewellery", "bookstore", "restaurant", "bakery", "catering", "hotel", "pharmacy", "clinic", "manufacturing", "exim", "garage", "realestate", "logistics", "education", "retail", "wholesale", "services", "food", "healthcare", "other"])
    .default("general"),
  mpin: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "MPIN must be 4 digits")
    .nullable()
    .optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const { businessId, actorId, role } = authResult;
  const [userRes, setRes] = await Promise.all([
    query<{ name: string | null; email: string }>(
      `SELECT name, email FROM auth_users WHERE id = $1 LIMIT 1`,
      [actorId]
    ),
    query<{
      business_name: string | null;
      business_phone: string | null;
      business_state: string | null;
      business_sector: string | null;
      onboarding_completed: boolean;
    }>(
      `SELECT business_name, business_phone, business_state, business_sector, onboarding_completed
       FROM accounting_settings
       WHERE user_id = $1
       LIMIT 1`,
      [businessId]
    ),
  ]);

  const user = userRes.rows[0];
  const s = setRes.rows[0];
  return NextResponse.json({
    success: true,
    isOwner: role === "owner" && businessId === actorId,
    ownerName: user?.name || "",
    email: user?.email || "",
    businessName: s?.business_name || "",
    phone: s?.business_phone || "",
    businessState: s?.business_state || "",
    businessSector: s?.business_sector || "retail",
    onboardingCompleted: Boolean(s?.onboarding_completed),
  });
}

const setupDraftSchema = z.object({
  ownerName: z.string().trim().max(80).optional(),
  businessName: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(30).optional(),
  businessState: z.string().trim().max(80).nullable().optional(),
  businessSector: z
    .enum(["general", "apparel", "grocery", "electronics", "hardware", "jewellery", "bookstore", "restaurant", "bakery", "catering", "hotel", "pharmacy", "clinic", "manufacturing", "exim", "garage", "realestate", "logistics", "education", "retail", "wholesale", "services", "food", "healthcare", "other"])
    .optional(),
});

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = setupDraftSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid draft data");
  }

  const { businessId: userId, actorId } = authResult;
  const d = parsed.data;

  await withTransaction(async (client) => {
    if (d.ownerName !== undefined && d.ownerName.length > 0) {
      await client.query(
        `UPDATE auth_users SET name = $1, updated_at = now() WHERE id = $2`,
        [d.ownerName, actorId]
      );
    }

    await client.query(
      `INSERT INTO accounting_settings (
         user_id, business_name, business_phone, business_state, business_sector, onboarding_completed
       )
       VALUES ($1, $2::text, $3::text, $4::text, COALESCE($5::text, 'general'), false)
       ON CONFLICT (user_id) DO UPDATE SET
         business_name = COALESCE(NULLIF($2::text, ''), accounting_settings.business_name),
         business_phone = COALESCE(NULLIF($3::text, ''), accounting_settings.business_phone),
         business_state = COALESCE($4::text, accounting_settings.business_state),
         business_sector = COALESCE($5::text, accounting_settings.business_sector),
         updated_at = now()`,
      [
        userId,
        d.businessName ?? null,
        d.phone ?? null,
        d.businessState?.trim() || null,
        d.businessSector ?? null,
      ]
    );
  });

  return NextResponse.json({ success: true });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = setupSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid setup data");
  }

  const { businessId: userId, actorId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);
  const d = parsed.data;
  const mpinHash = d.mpin ? hashMpin(d.mpin) : null;

  await withTransaction(async (client) => {
    await ensureDefaultAccounts(userId, client);

    await client.query(
      `UPDATE auth_users SET name = $1, updated_at = now() WHERE id = $2`,
      [d.ownerName, actorId]
    );

    await client.query(
      `INSERT INTO accounting_settings (
         user_id, business_name, business_phone, business_state,
         business_sector, pos_mpin_hash, pos_mpin_updated_at, onboarding_completed
       )
       VALUES ($1, $2, $3, $4, $5, $6::text, CASE WHEN $6::text IS NOT NULL THEN now() ELSE NULL END, true)
       ON CONFLICT (user_id) DO UPDATE SET
         business_name = EXCLUDED.business_name,
         business_phone = EXCLUDED.business_phone,
         business_state = COALESCE(EXCLUDED.business_state, accounting_settings.business_state),
         business_sector = EXCLUDED.business_sector,
         pos_mpin_hash = COALESCE(EXCLUDED.pos_mpin_hash, accounting_settings.pos_mpin_hash),
         pos_mpin_updated_at = CASE
           WHEN EXCLUDED.pos_mpin_hash IS NOT NULL THEN now()
           ELSE accounting_settings.pos_mpin_updated_at
         END,
         onboarding_completed = true,
         updated_at = now()`,
      [
        userId,
        d.businessName,
        d.phone,
        d.businessState?.trim() || null,
        d.businessSector,
        mpinHash,
      ]
    );

    await recordAudit(client, {
      userId,
      actor: auditCtx,
      action: "settings.onboarding_complete",
      entityType: "settings",
      entityId: userId,
      entityLabel: d.businessName,
      summary: `Completed initial setup for ${d.businessName} (${d.businessSector})`,
    });
  });

  return NextResponse.json({ success: true });
}
