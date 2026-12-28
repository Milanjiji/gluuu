import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { query, withTransaction } from "@/lib/db";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";
import {
  computeLowStockStatus,
  filterAndMapPublicProducts,
  isAllowedSupabaseImageUrl,
  normalizeSlug,
  validateStoreSlug,
  validateWhatsAppNumber,
  type PublicStoreProduct,
  type RawStoreItemRow,
} from "@/lib/store/store-math";
import { isValidUpiId } from "@/lib/store/store-orders-math";

export class StoreError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export interface StoreSettingsRecord {
  id: string;
  user_id: string;
  store_name: string;
  slug: string;
  is_published: boolean;
  hero_image_url: string | null;
  hero_title: string;
  hero_subtitle: string | null;
  primary_button_label: string;
  secondary_button_label: string;
  whatsapp_number: string | null;
  products_heading: string;
  orders_enabled: boolean;
  cod_enabled: boolean;
  upi_enabled: boolean;
  upi_id: string | null;
  payment_instructions: string | null;
  min_order_paise: number;
  order_note: string | null;
  order_next_number: number;
  announcement_text?: string | null;
  announcement_enabled?: boolean;
  seo_title?: string | null;
  seo_description?: string | null;
  meta_pixel_id?: string | null;
  ga_measurement_id?: string | null;
  instagram_url?: string | null;
  facebook_url?: string | null;
  lead_capture_enabled?: boolean;
  created_at: string;
  updated_at: string;
}

export interface PublicStoreData {
  storeName: string;
  slug: string;
  isPublished: boolean;
  heroImageUrl: string | null;
  heroTitle: string;
  heroSubtitle: string | null;
  primaryButtonLabel: string;
  secondaryButtonLabel: string;
  whatsappNumber: string | null;
  productsHeading: string;
  ordersEnabled: boolean;
  codEnabled: boolean;
  upiEnabled: boolean;
  upiId: string | null;
  paymentInstructions: string | null;
  minOrderPaise: number;
  orderNote: string | null;
  announcementText: string | null;
  announcementEnabled: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  metaPixelId: string | null;
  gaMeasurementId: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  leadCaptureEnabled: boolean;
  products: PublicStoreProduct[];
}

export interface StoreProductRow {
  id: string;
  name: string;
  type: "product" | "service";
  sale_price: number;
  purchase_price: number | null;
  wholesale_price: number | null;
  gst_rate: number;
  hsn_code: string | null;
  barcode: string | null;
  unit: string;
  track_stock: boolean;
  stock_qty: number;
  reorder_level: number | null;
  latest_intake_qty: number | null;
  is_low_stock: boolean;
  low_stock_threshold: number | null;
  is_auto_ten_percent: boolean;
  is_active: boolean;
  image_url: string | null;
  image_urls: string[];
  shop_description: string | null;
  show_in_store: boolean;
  store_sort: number;
}

function safeRevalidate(slug: string | null | undefined) {
  if (!slug) return;
  try {
    revalidateTag(`store:${slug}`, "max");
    revalidatePath(`/${slug}`);
  } catch {
    // Outside Next.js request/cache context (e.g. Vitest)
  }
}

export async function getStoreSettings(
  businessId: string
): Promise<StoreSettingsRecord | null> {
  const res = await query<StoreSettingsRecord>(
    `SELECT *
     FROM store_settings
     WHERE user_id = $1
     LIMIT 1`,
    [businessId]
  );
  return res.rows[0] ?? null;
}

export async function checkSlugAvailability(
  businessId: string,
  rawSlug: string
): Promise<{ valid: boolean; available: boolean; slug: string; error?: string }> {
  const check = validateStoreSlug(rawSlug);
  if (!check.ok) {
    return {
      valid: false,
      available: false,
      slug: normalizeSlug(rawSlug),
      error: check.error,
    };
  }
  const existing = await query<{ user_id: string }>(
    `SELECT user_id FROM store_settings WHERE slug = $1 LIMIT 1`,
    [check.slug]
  );
  const takenByOther = Boolean(existing.rows[0] && existing.rows[0].user_id !== businessId);
  return {
    valid: true,
    available: !takenByOther,
    slug: check.slug,
    error: takenByOther ? "This page name is already taken." : undefined,
  };
}

export interface UpsertStoreSettingsInput {
  store_name: string;
  slug: string;
  is_published: boolean;
  hero_image_url?: string | null;
  hero_title: string;
  hero_subtitle?: string | null;
  primary_button_label: string;
  secondary_button_label: string;
  whatsapp_number?: string | null;
  products_heading: string;
  orders_enabled?: boolean;
  cod_enabled?: boolean;
  upi_enabled?: boolean;
  upi_id?: string | null;
  payment_instructions?: string | null;
  min_order_paise?: number;
  order_note?: string | null;
  announcement_text?: string | null;
  announcement_enabled?: boolean;
  seo_title?: string | null;
  seo_description?: string | null;
  meta_pixel_id?: string | null;
  ga_measurement_id?: string | null;
  instagram_url?: string | null;
  facebook_url?: string | null;
  lead_capture_enabled?: boolean;
}

export async function upsertStoreSettings(
  businessId: string,
  actor: AuditContext | null,
  input: UpsertStoreSettingsInput
): Promise<StoreSettingsRecord> {
  const slugCheck = validateStoreSlug(input.slug);
  if (!slugCheck.ok) {
    throw new StoreError(slugCheck.error, 400);
  }
  const waCheck = validateWhatsAppNumber(input.whatsapp_number);
  if (!waCheck.ok) {
    throw new StoreError(waCheck.error, 400);
  }
  const heroImageUrl = input.hero_image_url?.trim() || null;
  if (heroImageUrl && !isAllowedSupabaseImageUrl(heroImageUrl)) {
    throw new StoreError("Hero image must be uploaded through the store image uploader.", 400);
  }

  let previousSlug: string | null = null;
  const saved = await withTransaction(async (client) => {
    const prevRes = await client.query<StoreSettingsRecord>(
      `SELECT * FROM store_settings WHERE user_id = $1 LIMIT 1 FOR UPDATE`,
      [businessId]
    );
    const prev = prevRes.rows[0] ?? null;
    previousSlug = prev?.slug ?? null;

    const ordersEnabled = input.orders_enabled ?? prev?.orders_enabled ?? false;
    const codEnabled = input.cod_enabled ?? prev?.cod_enabled ?? true;
    const upiEnabled = input.upi_enabled ?? prev?.upi_enabled ?? false;
    const upiId =
      input.upi_id !== undefined ? input.upi_id?.trim() || null : prev?.upi_id ?? null;
    const paymentInstructions =
      input.payment_instructions !== undefined
        ? input.payment_instructions?.trim() || null
        : prev?.payment_instructions ?? null;
    const minOrderPaise =
      input.min_order_paise !== undefined
        ? Math.trunc(input.min_order_paise)
        : Number(prev?.min_order_paise ?? 0);
    const orderNote =
      input.order_note !== undefined
        ? input.order_note?.trim() || null
        : prev?.order_note ?? null;
    const announcementText =
      input.announcement_text !== undefined
        ? input.announcement_text?.trim() || null
        : prev?.announcement_text ?? null;
    const announcementEnabled =
      input.announcement_enabled ?? prev?.announcement_enabled ?? false;
    const seoTitle =
      input.seo_title !== undefined
        ? input.seo_title?.trim() || null
        : prev?.seo_title ?? null;
    const seoDescription =
      input.seo_description !== undefined
        ? input.seo_description?.trim() || null
        : prev?.seo_description ?? null;
    const metaPixelId =
      input.meta_pixel_id !== undefined
        ? input.meta_pixel_id?.trim() || null
        : prev?.meta_pixel_id ?? null;
    const gaMeasurementId =
      input.ga_measurement_id !== undefined
        ? input.ga_measurement_id?.trim() || null
        : prev?.ga_measurement_id ?? null;
    const instagramUrl =
      input.instagram_url !== undefined
        ? input.instagram_url?.trim() || null
        : prev?.instagram_url ?? null;
    const facebookUrl =
      input.facebook_url !== undefined
        ? input.facebook_url?.trim() || null
        : prev?.facebook_url ?? null;
    const leadCaptureEnabled =
      input.lead_capture_enabled ?? prev?.lead_capture_enabled ?? true;

    if (ordersEnabled && !codEnabled && !upiEnabled) {
      throw new StoreError("Enable at least one payment method (COD or UPI) when ordering is enabled.", 400);
    }
    if (upiEnabled && !isValidUpiId(upiId)) {
      throw new StoreError("Enter a valid UPI ID (e.g. shop@upi) when UPI is enabled.", 400);
    }
    if (!Number.isFinite(minOrderPaise) || minOrderPaise < 0) {
      throw new StoreError("Minimum order amount cannot be negative.", 400);
    }

    const dupRes = await client.query<{ user_id: string }>(
      `SELECT user_id FROM store_settings WHERE slug = $1 AND user_id <> $2 LIMIT 1`,
      [slugCheck.slug, businessId]
    );
    if (dupRes.rows[0]) {
      throw new StoreError("This page name is already taken.", 409);
    }

    const res = await client.query<StoreSettingsRecord>(
      `INSERT INTO store_settings (
         user_id, store_name, slug, is_published, hero_image_url,
         hero_title, hero_subtitle, primary_button_label, secondary_button_label,
         whatsapp_number, products_heading,
         orders_enabled, cod_enabled, upi_enabled, upi_id,
         payment_instructions, min_order_paise, order_note,
         announcement_text, announcement_enabled, seo_title, seo_description,
         meta_pixel_id, ga_measurement_id, instagram_url, facebook_url, lead_capture_enabled
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27)
       ON CONFLICT (user_id)
       DO UPDATE SET
         store_name = EXCLUDED.store_name,
         slug = EXCLUDED.slug,
         is_published = EXCLUDED.is_published,
         hero_image_url = EXCLUDED.hero_image_url,
         hero_title = EXCLUDED.hero_title,
         hero_subtitle = EXCLUDED.hero_subtitle,
         primary_button_label = EXCLUDED.primary_button_label,
         secondary_button_label = EXCLUDED.secondary_button_label,
         whatsapp_number = EXCLUDED.whatsapp_number,
         products_heading = EXCLUDED.products_heading,
         orders_enabled = EXCLUDED.orders_enabled,
         cod_enabled = EXCLUDED.cod_enabled,
         upi_enabled = EXCLUDED.upi_enabled,
         upi_id = EXCLUDED.upi_id,
         payment_instructions = EXCLUDED.payment_instructions,
         min_order_paise = EXCLUDED.min_order_paise,
         order_note = EXCLUDED.order_note,
         announcement_text = EXCLUDED.announcement_text,
         announcement_enabled = EXCLUDED.announcement_enabled,
         seo_title = EXCLUDED.seo_title,
         seo_description = EXCLUDED.seo_description,
         meta_pixel_id = EXCLUDED.meta_pixel_id,
         ga_measurement_id = EXCLUDED.ga_measurement_id,
         instagram_url = EXCLUDED.instagram_url,
         facebook_url = EXCLUDED.facebook_url,
         lead_capture_enabled = EXCLUDED.lead_capture_enabled,
         updated_at = now()
       RETURNING *`,
      [
        businessId,
        input.store_name.trim(),
        slugCheck.slug,
        input.is_published,
        heroImageUrl,
        input.hero_title.trim(),
        input.hero_subtitle?.trim() || null,
        input.primary_button_label.trim(),
        input.secondary_button_label.trim(),
        waCheck.digits,
        input.products_heading.trim(),
        ordersEnabled,
        codEnabled,
        upiEnabled,
        upiId,
        paymentInstructions,
        minOrderPaise,
        orderNote,
        announcementText,
        announcementEnabled,
        seoTitle,
        seoDescription,
        metaPixelId,
        gaMeasurementId,
        instagramUrl,
        facebookUrl,
        leadCaptureEnabled,
      ]
    );
    const next = res.rows[0];

    await recordAudit(client, {
      userId: businessId,
      actor,
      action: "store.settings_updated",
      entityType: "store_settings",
      entityId: next.id,
      entityLabel: next.store_name,
      summary: prev
        ? `Updated store settings (${next.slug})`
        : `Created store settings (${next.slug})`,
      before: prev ? { ...prev } : null,
      after: { ...next },
    });

    return next;
  });

  safeRevalidate(previousSlug);
  safeRevalidate(saved.slug);
  return saved;
}

export async function listStoreProducts(businessId: string): Promise<StoreProductRow[]> {
  const res = await query<{
    id: string;
    name: string;
    type: "product" | "service";
    sale_price: string | number;
    purchase_price: string | number | null;
    wholesale_price: string | number | null;
    gst_rate: string | number;
    hsn_code: string | null;
    barcode: string | null;
    unit: string;
    track_stock: boolean;
    stock_qty: string | number;
    reorder_level: string | number | null;
    latest_intake_qty: string | number | null;
    is_active: boolean;
    image_url: string | null;
    image_urls: string[] | null;
    shop_description: string | null;
    show_in_store: boolean;
    store_sort: number;
  }>(
    `SELECT i.id, i.name, i.type, i.sale_price, i.purchase_price, i.wholesale_price, i.gst_rate, i.hsn_code, i.barcode,
            i.unit, i.track_stock, i.stock_qty, i.reorder_level, i.is_active,
            i.image_url, i.image_urls, i.shop_description, i.show_in_store, i.store_sort,
            li.latest_intake_qty
     FROM accounting_items i
     LEFT JOIN LATERAL (
       SELECT m.qty_change AS latest_intake_qty
       FROM accounting_stock_movements m
       WHERE m.item_id = i.id
         AND m.user_id = i.user_id
         AND m.reversed_at IS NULL
         AND m.qty_change > 0
       ORDER BY m.movement_date DESC, m.created_at DESC, m.id DESC
       LIMIT 1
     ) li ON true
     WHERE i.user_id = $1 AND i.deleted_at IS NULL
     ORDER BY i.show_in_store DESC, i.store_sort ASC, i.name ASC`,
    [businessId]
  );

  return res.rows.map((r) => {
    const rawUrls = Array.isArray(r.image_urls)
      ? r.image_urls.filter((u): u is string => typeof u === "string" && u.trim().length > 0)
      : [];
    const fallbackUrl = r.image_url?.trim() || null;
    const imageUrls = rawUrls.length > 0 ? rawUrls : fallbackUrl ? [fallbackUrl] : [];
    const trackStock = Boolean(r.track_stock);
    const stockQty = Number(r.stock_qty);
    const reorderLevel = r.reorder_level === null ? null : Number(r.reorder_level);
    const latestIntakeQty =
      r.latest_intake_qty === null || r.latest_intake_qty === undefined
        ? null
        : Number(r.latest_intake_qty);
    const isActive = Boolean(r.is_active);
    const lowStatus = computeLowStockStatus({
      is_active: isActive,
      track_stock: trackStock,
      stock_qty: stockQty,
      reorder_level: reorderLevel,
      latest_intake_qty: latestIntakeQty,
    });
    return {
      id: r.id,
      name: r.name,
      type: r.type,
      sale_price: Number(r.sale_price),
      purchase_price: r.purchase_price === null ? null : Number(r.purchase_price),
      wholesale_price: r.wholesale_price === null ? null : Number(r.wholesale_price),
      gst_rate: Number(r.gst_rate),
      hsn_code: r.hsn_code,
      barcode: r.barcode,
      unit: r.unit,
      track_stock: trackStock,
      stock_qty: stockQty,
      reorder_level: reorderLevel,
      latest_intake_qty: latestIntakeQty,
      is_low_stock: lowStatus.isLowStock,
      low_stock_threshold: lowStatus.thresholdQty,
      is_auto_ten_percent: lowStatus.isAutoTenPercent,
      is_active: isActive,
      image_url: imageUrls[0] ?? fallbackUrl,
      image_urls: imageUrls,
      shop_description: r.shop_description,
      show_in_store: Boolean(r.show_in_store),
      store_sort: Number(r.store_sort ?? 0),
    };
  });
}

async function fetchPublicStoreUncached(
  rawSlug: string,
  previewBusinessId?: string | null
): Promise<PublicStoreData | null> {
  const slugCheck = validateStoreSlug(rawSlug);
  if (!slugCheck.ok) return null;

  const settingsRes = await query<StoreSettingsRecord>(
    `SELECT s.*
     FROM store_settings s
     JOIN auth_users u ON u.id = s.user_id AND u.deleted_at IS NULL
     WHERE s.slug = $1
     LIMIT 1`,
    [slugCheck.slug]
  );
  const s = settingsRes.rows[0];
  if (!s) return null;

  const canPreviewUnpublished = Boolean(previewBusinessId && previewBusinessId === s.user_id);
  if (!s.is_published && !canPreviewUnpublished) {
    return null;
  }

  // Strictly select only fields needed for public product mapping (never purchase_price, wholesale_price, GST, HSN, etc.)
  const itemsRes = await query<RawStoreItemRow>(
    `SELECT id, name, unit, sale_price, image_url, image_urls, shop_description,
            show_in_store, is_active, track_stock, stock_qty, store_sort,
            is_variant_parent, parent_item_id, variant_options
     FROM accounting_items
     WHERE user_id = $1
       AND deleted_at IS NULL
       AND is_active = true
       AND (
         show_in_store = true
         OR parent_item_id IN (
           SELECT id FROM accounting_items
           WHERE user_id = $1 AND deleted_at IS NULL AND is_active = true
             AND show_in_store = true AND is_variant_parent = true
         )
       )
     ORDER BY store_sort ASC, name ASC`,
    [s.user_id]
  );

  return {
    storeName: s.store_name,
    slug: s.slug,
    isPublished: s.is_published,
    heroImageUrl: s.hero_image_url,
    heroTitle: s.hero_title,
    heroSubtitle: s.hero_subtitle,
    primaryButtonLabel: s.primary_button_label,
    secondaryButtonLabel: s.secondary_button_label,
    whatsappNumber: s.whatsapp_number,
    productsHeading: s.products_heading,
    ordersEnabled: Boolean(s.orders_enabled),
    codEnabled: Boolean(s.cod_enabled),
    upiEnabled: Boolean(s.upi_enabled),
    upiId: s.upi_id ?? null,
    paymentInstructions: s.payment_instructions ?? null,
    minOrderPaise: Number(s.min_order_paise ?? 0),
    orderNote: s.order_note ?? null,
    announcementText: s.announcement_text ?? null,
    announcementEnabled: Boolean(s.announcement_enabled),
    seoTitle: s.seo_title ?? null,
    seoDescription: s.seo_description ?? null,
    metaPixelId: s.meta_pixel_id ?? null,
    gaMeasurementId: s.ga_measurement_id ?? null,
    instagramUrl: s.instagram_url ?? null,
    facebookUrl: s.facebook_url ?? null,
    leadCaptureEnabled: s.lead_capture_enabled ?? true,
    products: filterAndMapPublicProducts(itemsRes.rows),
  };
}

export async function getPublicStoreBySlug(
  rawSlug: string,
  options: { previewBusinessId?: string | null; bypassCache?: boolean } = {}
): Promise<PublicStoreData | null> {
  const slug = normalizeSlug(rawSlug);
  if (options.previewBusinessId || options.bypassCache) {
    return fetchPublicStoreUncached(slug, options.previewBusinessId);
  }
  try {
    const cachedFn = unstable_cache(
      async () => fetchPublicStoreUncached(slug, null),
      [`public-store:${slug}`],
      { revalidate: 60, tags: [`store:${slug}`] }
    );
    return await cachedFn();
  } catch {
    // Fallback outside Next.js incremental cache (e.g. Vitest)
    return fetchPublicStoreUncached(slug, null);
  }
}
