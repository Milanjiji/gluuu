import { fromPaise, toPaise } from "@/lib/accounting/money";
import { RESERVED_STORE_SLUGS, STORE_SLUG_REGEX } from "@/lib/store/store-config";

export interface PublicStoreVariant {
  id: string;
  name: string;
  options: Record<string, string>;
  pricePaise: number;
  priceFormatted: string;
  inStock: boolean;
}

export interface PublicStoreProduct {
  id: string;
  name: string;
  unit: string;
  pricePaise: number;
  priceFormatted: string;
  imageUrl: string | null;
  imageUrls: string[];
  description: string | null;
  inStock: boolean;
  optionNames?: string[];
  variants?: PublicStoreVariant[];
}

export interface RawStoreItemRow {
  id: string;
  name: string;
  unit?: string | null;
  sale_price: string | number;
  image_url: string | null;
  image_urls?: string[] | null;
  shop_description: string | null;
  description?: string | null;
  show_in_store: boolean;
  is_active: boolean;
  track_stock: boolean;
  stock_qty: string | number;
  store_sort: number;
  is_variant_parent?: boolean;
  parent_item_id?: string | null;
  variant_options?: unknown;
  purchase_price?: unknown;
  wholesale_price?: unknown;
  opening_unit_cost?: unknown;
  average_cost?: unknown;
  last_purchase_price?: unknown;
}

export function normalizeSlug(input: string): string {
  return input.trim().toLowerCase();
}

export function validateStoreSlug(
  input: string
): { ok: true; slug: string } | { ok: false; error: string } {
  const slug = normalizeSlug(input);
  if (slug.length < 3 || slug.length > 40) {
    return { ok: false, error: "Page name (slug) must be between 3 and 40 characters." };
  }
  if (!STORE_SLUG_REGEX.test(slug) || slug.includes("--")) {
    return {
      ok: false,
      error: "Use lowercase letters, digits, and single hyphens (must start and end with a letter or digit).",
    };
  }
  if (RESERVED_STORE_SLUGS.has(slug)) {
    return { ok: false, error: `"${slug}" is a reserved name. Please choose another page name.` };
  }
  return { ok: true, slug };
}

export function normalizeWhatsAppDigits(input: string | null | undefined): string | null {
  if (!input) return null;
  const digits = input.replace(/\D/g, "");
  return digits || null;
}

export function validateWhatsAppNumber(
  input: string | null | undefined
): { ok: true; digits: string | null } | { ok: false; error: string } {
  if (input === null || input === undefined || input.trim() === "") {
    return { ok: true, digits: null };
  }
  const digits = input.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) {
    return {
      ok: false,
      error: "WhatsApp number must contain 10 to 15 digits (including country code, e.g. 919876543210).",
    };
  }
  return { ok: true, digits };
}

export function buildStoreWhatsAppUrl(
  whatsappNumber: string | null | undefined,
  storeName: string
): string | null {
  const digits = normalizeWhatsAppDigits(whatsappNumber);
  if (!digits) return null;
  const text = encodeURIComponent(`Hi ${storeName}, I saw your store and would like to know more.`);
  return `https://wa.me/${digits}?text=${text}`;
}

export function formatStorePriceInr(price: string | number): {
  pricePaise: number;
  priceFormatted: string;
} {
  const pricePaise = toPaise(price);
  const absStr = fromPaise(Math.abs(pricePaise));
  const [whole, dec = "00"] = absStr.split(".");
  let grouped = whole;
  if (whole.length > 3) {
    const last3 = whole.slice(-3);
    const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
    grouped = `${rest},${last3}`;
  }
  const sign = pricePaise < 0 ? "-" : "";
  return {
    pricePaise,
    priceFormatted: `${sign}₹${grouped}.${dec}`,
  };
}

/**
 * Pure filter/mapper for public storefront products.
 * Never exposes purchase_price, stock_qty numbers, GST rates, HSN, or internal costs.
 */
export function filterAndMapPublicProducts(rows: RawStoreItemRow[]): PublicStoreProduct[] {
  const activeRows = rows.filter((r) => r.is_active === true);
  const childrenByParent = new Map<string, RawStoreItemRow[]>();
  for (const r of activeRows) {
    if (r.parent_item_id) {
      const list = childrenByParent.get(r.parent_item_id) ?? [];
      list.push(r);
      childrenByParent.set(r.parent_item_id, list);
    }
  }

  return activeRows
    .filter((r) => r.show_in_store === true && !r.parent_item_id)
    .sort((a, b) => (a.store_sort ?? 0) - (b.store_sort ?? 0))
    .map((r) => {
      const rawUrls = Array.isArray(r.image_urls)
        ? r.image_urls.filter((u): u is string => typeof u === "string" && u.trim().length > 0)
        : [];
      const fallbackUrl = r.image_url?.trim() || null;
      const imageUrls = rawUrls.length > 0 ? rawUrls : fallbackUrl ? [fallbackUrl] : [];

      if (r.is_variant_parent) {
        const childRows = childrenByParent.get(r.id) ?? [];
        const mappedVariants: PublicStoreVariant[] = childRows.map((c) => {
          const cp = formatStorePriceInr(c.sale_price);
          const cQty = Number(c.stock_qty ?? 0);
          const cInStock = c.track_stock ? cQty > 0 : true;
          const opts =
            c.variant_options && typeof c.variant_options === "object" && !Array.isArray(c.variant_options)
              ? (c.variant_options as Record<string, string>)
              : {};
          return {
            id: c.id,
            name: c.name,
            options: opts,
            pricePaise: cp.pricePaise,
            priceFormatted: cp.priceFormatted,
            inStock: cInStock,
          };
        });

        const optionNames = Array.isArray(r.variant_options)
          ? (r.variant_options as Array<{ name?: string }>)
              .map((o) => o?.name?.trim())
              .filter((x): x is string => Boolean(x))
          : Array.from(
              new Set(mappedVariants.flatMap((v) => Object.keys(v.options)))
            );

        const minVariant = mappedVariants.reduce<PublicStoreVariant | null>(
          (min, v) => (!min || v.pricePaise < min.pricePaise ? v : min),
          null
        );
        const maxVariant = mappedVariants.reduce<PublicStoreVariant | null>(
          (max, v) => (!max || v.pricePaise > max.pricePaise ? v : max),
          null
        );
        const pricePaise = minVariant ? minVariant.pricePaise : formatStorePriceInr(r.sale_price).pricePaise;
        const priceFormatted =
          minVariant && maxVariant && minVariant.pricePaise !== maxVariant.pricePaise
            ? `${minVariant.priceFormatted} – ${maxVariant.priceFormatted}`
            : minVariant
              ? minVariant.priceFormatted
              : formatStorePriceInr(r.sale_price).priceFormatted;

        return {
          id: r.id,
          name: r.name,
          unit: r.unit?.trim() || "pcs",
          pricePaise,
          priceFormatted,
          imageUrl: imageUrls[0] ?? fallbackUrl,
          imageUrls,
          description: r.shop_description ?? null,
          inStock: mappedVariants.some((v) => v.inStock),
          optionNames,
          variants: mappedVariants,
        };
      }

      const { pricePaise, priceFormatted } = formatStorePriceInr(r.sale_price);
      const qtyNum = Number(r.stock_qty ?? 0);
      const inStock = r.track_stock ? qtyNum > 0 : true;
      return {
        id: r.id,
        name: r.name,
        unit: r.unit?.trim() || "pcs",
        pricePaise,
        priceFormatted,
        imageUrl: imageUrls[0] ?? fallbackUrl,
        imageUrls,
        description: r.shop_description ?? null,
        inStock,
      };
    });
}

export type AllowedImageMime = "image/jpeg" | "image/png" | "image/webp";

/**
 * Detects jpg / png / webp strictly by magic bytes (never trusts filename or Content-Type).
 */
export function detectImageSignature(
  bytes: Uint8Array
): { ok: true; mime: AllowedImageMime; ext: "jpg" | "png" | "webp" } | { ok: false } {
  if (bytes.length < 12) return { ok: false };

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ok: true, mime: "image/jpeg", ext: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { ok: true, mime: "image/png", ext: "png" };
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ok: true, mime: "image/webp", ext: "webp" };
  }

  return { ok: false };
}

export function isAllowedSupabaseImageUrl(url: string | null | undefined): boolean {
  if (!url || url.trim() === "") return true;
  try {
    const parsed = new URL(url);
    const supabaseUrl = process.env.SUPABASE_URL?.trim();
    if (supabaseUrl) {
      const supaHost = new URL(supabaseUrl).host;
      return parsed.protocol === "https:" && parsed.host === supaHost && parsed.pathname.includes("/storage/v1/object/public/store-images/");
    }
    return false;
  } catch {
    return false;
  }
}

export function computeLowStockStatus(params: {
  is_active: boolean;
  track_stock: boolean;
  stock_qty: number;
  reorder_level: number | null;
  latest_intake_qty: number | null;
}): {
  isLowStock: boolean;
  thresholdQty: number | null;
  isAutoTenPercent: boolean;
} {
  if (!params.is_active || !params.track_stock) {
    return { isLowStock: false, thresholdQty: null, isAutoTenPercent: false };
  }
  if (params.reorder_level !== null && Number.isFinite(params.reorder_level)) {
    return {
      isLowStock: params.stock_qty <= params.reorder_level,
      thresholdQty: params.reorder_level,
      isAutoTenPercent: false,
    };
  }
  if (
    params.latest_intake_qty !== null &&
    Number.isFinite(params.latest_intake_qty) &&
    params.latest_intake_qty > 0
  ) {
    const thresholdQty = Math.round(params.latest_intake_qty * 0.1 * 1000) / 1000;
    return {
      isLowStock: params.stock_qty <= thresholdQty,
      thresholdQty,
      isAutoTenPercent: true,
    };
  }
  return {
    isLowStock: params.stock_qty <= 0,
    thresholdQty: 0,
    isAutoTenPercent: false,
  };
}
