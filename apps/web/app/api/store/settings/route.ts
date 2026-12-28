import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext } from "@/lib/accounting/audit";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  getStoreSettings,
  StoreError,
  upsertStoreSettings,
} from "@/lib/store/store";

const settingsSchema = z.object({
  store_name: z.string().trim().min(1, "Store name is required").max(80),
  slug: z.string().trim().min(3, "Page name must be at least 3 characters").max(40),
  is_published: z.boolean().default(false),
  hero_image_url: z.string().trim().max(500).nullable().optional(),
  hero_title: z.string().trim().min(1, "Hero title is required").max(120),
  hero_subtitle: z.string().trim().max(240).nullable().optional(),
  primary_button_label: z.string().trim().min(1, "Primary button label is required").max(40),
  secondary_button_label: z.string().trim().min(1, "Secondary button label is required").max(40),
  whatsapp_number: z.string().trim().max(25).nullable().optional(),
  products_heading: z.string().trim().min(1, "Products heading is required").max(80),
  orders_enabled: z.boolean().optional(),
  cod_enabled: z.boolean().optional(),
  upi_enabled: z.boolean().optional(),
  upi_id: z.string().trim().max(120).nullable().optional(),
  payment_instructions: z.string().trim().max(500).nullable().optional(),
  min_order_paise: z.number().int().min(0).max(100_000_000).optional(),
  order_note: z.string().trim().max(500).nullable().optional(),
  announcement_text: z.string().trim().max(200).nullable().optional(),
  announcement_enabled: z.boolean().optional(),
  seo_title: z.string().trim().max(120).nullable().optional(),
  seo_description: z.string().trim().max(300).nullable().optional(),
  meta_pixel_id: z.string().trim().max(40).nullable().optional(),
  ga_measurement_id: z.string().trim().max(40).nullable().optional(),
  instagram_url: z.string().trim().max(240).nullable().optional(),
  facebook_url: z.string().trim().max(240).nullable().optional(),
  lead_capture_enabled: z.boolean().optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const settings = await getStoreSettings(authResult.businessId);
  return NextResponse.json({ success: true, settings });
}

export async function PUT(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid store settings");
  }

  try {
    const audit = await buildAuditContext(request, "web", authResult);
    const settings = await upsertStoreSettings(authResult.businessId, audit, parsed.data);
    return NextResponse.json({ success: true, settings });
  } catch (err) {
    if (err instanceof StoreError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error("[store/settings] PUT error:", err);
    return NextResponse.json({ success: false, error: "Failed to save store settings" }, { status: 500 });
  }
}
