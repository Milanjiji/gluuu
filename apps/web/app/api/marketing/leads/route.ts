import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createLeadSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(160),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().max(160).nullable().optional(),
  message: z.string().trim().max(500).nullable().optional(),
  utm_source: z.string().trim().max(80).default("manual"),
  utm_campaign: z.string().trim().max(120).nullable().optional(),
});

const patchLeadSchema = z.object({
  id: uuidSchema,
  status: z.enum(["new", "contacted", "quoted", "won", "lost"]),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const [leadsRes, storeRes] = await Promise.all([
    query(
      `SELECT * FROM store_leads
       WHERE user_id = $1
       ORDER BY CASE status WHEN 'new' THEN 0 WHEN 'contacted' THEN 1 WHEN 'quoted' THEN 2 WHEN 'won' THEN 3 ELSE 4 END,
                created_at DESC
       LIMIT 200`,
      [authResult.businessId]
    ),
    query<{
      slug: string;
      store_name: string;
      is_published: boolean;
      meta_pixel_id: string | null;
      ga_measurement_id: string | null;
      instagram_url: string | null;
      facebook_url: string | null;
      announcement_enabled: boolean;
      lead_capture_enabled: boolean;
    }>(
      `SELECT slug, store_name, is_published, meta_pixel_id, ga_measurement_id, instagram_url, facebook_url, announcement_enabled, lead_capture_enabled
       FROM store_settings
       WHERE user_id = $1
       LIMIT 1`,
      [authResult.businessId]
    ),
  ]);

  return NextResponse.json({
    success: true,
    leads: leadsRes.rows,
    store: storeRes.rows[0] ?? null,
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createLeadSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid lead payload");
  }

  const d = parsed.data;
  const ins = await query(
    `INSERT INTO store_leads
       (user_id, store_slug, name, phone, email, message, utm_source, utm_campaign, status)
     VALUES ($1, 'direct', $2, $3, $4, $5, $6, $7, 'new')
     RETURNING *`,
    [
      authResult.businessId,
      d.name,
      d.phone ?? null,
      d.email ?? null,
      d.message ?? null,
      d.utm_source,
      d.utm_campaign ?? null,
    ]
  );

  return NextResponse.json({ success: true, lead: ins.rows[0] }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchLeadSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid lead status");
  }

  const res = await query(
    `UPDATE store_leads
     SET status = $1, updated_at = NOW()
     WHERE id = $2 AND user_id = $3
     RETURNING *`,
    [parsed.data.status, parsed.data.id, authResult.businessId]
  );
  if (res.rows.length === 0) return notFound("Lead not found");
  return NextResponse.json({ success: true, lead: res.rows[0] });
}
