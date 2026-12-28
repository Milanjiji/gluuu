import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { badRequest, notFound } from "@/lib/accounting/helpers";
import { validateStoreSlug } from "@/lib/store/store-math";

const publicLeadSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(160),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().email("Enter a valid email").max(160).nullable().optional().or(z.literal("")),
  message: z.string().trim().max(500).nullable().optional(),
  utm_source: z.string().trim().max(80).nullable().optional(),
  utm_campaign: z.string().trim().max(120).nullable().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug: rawSlug } = await context.params;
  const check = validateStoreSlug(rawSlug);
  if (!check.ok) return notFound("Store not found");

  const storeRes = await query<{ user_id: string; is_published: boolean; lead_capture_enabled: boolean }>(
    `SELECT user_id, is_published, lead_capture_enabled
     FROM store_settings
     WHERE slug = $1
     LIMIT 1`,
    [check.slug]
  );
  const store = storeRes.rows[0];
  if (!store || !store.is_published) return notFound("Store not found");
  if (!store.lead_capture_enabled) {
    return badRequest("Lead capture is disabled on this store");
  }

  const body = await request.json().catch(() => null);
  const parsed = publicLeadSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid inquiry details");
  }

  const d = parsed.data;
  if (!d.phone?.trim() && !d.email?.trim()) {
    return badRequest("Please enter a phone number or email");
  }

  const ins = await query(
    `INSERT INTO store_leads
       (user_id, store_slug, name, phone, email, message, utm_source, utm_campaign, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'new')
     RETURNING id, created_at`,
    [
      store.user_id,
      check.slug,
      d.name,
      d.phone?.trim() || null,
      d.email?.trim() || null,
      d.message?.trim() || null,
      d.utm_source?.trim() || "website",
      d.utm_campaign?.trim() || null,
    ]
  );

  return NextResponse.json({ success: true, leadId: ins.rows[0].id }, { status: 201 });
}
