import type { PoolClient } from "pg";
import { revalidatePath, revalidateTag } from "next/cache";
import { query, withTransaction } from "@/lib/db";
import { serializeItem } from "@/lib/accounting/helpers";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import { syncOpeningStock } from "@/lib/accounting/valuation";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";
import { isAllowedSupabaseImageUrl } from "@/lib/store/store-math";

export class ItemError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export interface CreateItemInput {
  name: string;
  description?: string | null;
  type?: "product" | "service";
  unit?: string;
  sale_price?: number | string;
  purchase_price?: number | string | null;
  wholesale_price?: number | string | null;
  opening_unit_cost?: number | string;
  gst_rate?: number | string;
  hsn_code?: string | null;
  barcode?: string | null;
  sku?: string | null;
  bin_location?: string | null;
  track_stock?: boolean;
  stock_qty?: number | string;
  reorder_level?: number | string | null;
  is_active?: boolean;
  image_url?: string | null;
  image_urls?: string[] | null;
  shop_description?: string | null;
  show_in_store?: boolean;
  store_sort?: number;
  is_variant_parent?: boolean;
  parent_item_id?: string | null;
  variant_options?: Record<string, unknown> | Array<{ name: string; values: string[] }> | null;
  mrp?: number | string | null;
  apparel_brand?: string | null;
  apparel_season?: string | null;
  apparel_gender?: string | null;
  apparel_fabric?: string | null;
  apparel_style_code?: string | null;
  is_loose_item?: boolean;
  pack_unit?: string | null;
  pack_size?: number | string | null;
  requires_serial?: boolean;
  warranty_months?: number | string | null;
  coverage_sqft_per_unit?: number | string | null;
  jewellery_purity?: string | null;
  net_weight_grams?: number | string | null;
  making_charge_per_gram?: number | string | null;
  huid_code?: string | null;
  isbn_code?: string | null;
  book_author?: string | null;
  book_publisher?: string | null;
  is_schedule_h?: boolean;
  drug_composition?: string | null;
}

export interface UpdateItemInput {
  name?: string;
  description?: string | null;
  type?: "product" | "service";
  unit?: string;
  sale_price?: number | string;
  purchase_price?: number | string | null;
  wholesale_price?: number | string | null;
  opening_unit_cost?: number | string;
  gst_rate?: number | string;
  hsn_code?: string | null;
  barcode?: string | null;
  sku?: string | null;
  bin_location?: string | null;
  track_stock?: boolean;
  stock_qty?: number | string;
  reorder_level?: number | string | null;
  is_active?: boolean;
  image_url?: string | null;
  image_urls?: string[] | null;
  shop_description?: string | null;
  show_in_store?: boolean;
  store_sort?: number;
  is_variant_parent?: boolean;
  parent_item_id?: string | null;
  variant_options?: Record<string, unknown> | Array<{ name: string; values: string[] }> | null;
  mrp?: number | string | null;
  apparel_brand?: string | null;
  apparel_season?: string | null;
  apparel_gender?: string | null;
  apparel_fabric?: string | null;
  apparel_style_code?: string | null;
  is_loose_item?: boolean;
  pack_unit?: string | null;
  pack_size?: number | string | null;
  requires_serial?: boolean;
  warranty_months?: number | string | null;
  coverage_sqft_per_unit?: number | string | null;
  jewellery_purity?: string | null;
  net_weight_grams?: number | string | null;
  making_charge_per_gram?: number | string | null;
  huid_code?: string | null;
  isbn_code?: string | null;
  book_author?: string | null;
  book_publisher?: string | null;
  is_schedule_h?: boolean;
  drug_composition?: string | null;
}

const MAX_ITEM_IMAGES = 5;

function normalizeItemImages(
  imageUrls: string[] | null | undefined,
  imageUrl: string | null | undefined
): { imageUrls: string[]; imageUrl: string | null } {
  const list: string[] = [];
  if (Array.isArray(imageUrls)) {
    const seen = new Set<string>();
    for (const raw of imageUrls) {
      const trimmed = typeof raw === "string" ? raw.trim() : "";
      if (!trimmed || seen.has(trimmed)) continue;
      if (!isAllowedSupabaseImageUrl(trimmed)) {
        throw new ItemError("Product image must be uploaded through the store image uploader.", 400);
      }
      seen.add(trimmed);
      list.push(trimmed);
    }
    if (list.length > MAX_ITEM_IMAGES) {
      throw new ItemError(`At most ${MAX_ITEM_IMAGES} product images are allowed.`, 400);
    }
    return { imageUrls: list, imageUrl: list[0] ?? null };
  }

  const single = imageUrl?.trim() || null;
  if (single) {
    if (!isAllowedSupabaseImageUrl(single)) {
      throw new ItemError("Product image must be uploaded through the store image uploader.", 400);
    }
    return { imageUrls: [single], imageUrl: single };
  }
  return { imageUrls: [], imageUrl: null };
}

function safeRevalidateStore(slug: string | null | undefined) {
  if (!slug) return;
  try {
    revalidateTag(`store:${slug}`, "max");
    revalidatePath(`/${slug}`);
  } catch {
    // Outside Next.js cache context (e.g. Vitest)
  }
}

async function getStoreSlugInTx(client: PoolClient, businessId: string): Promise<string | null> {
  const res = await client.query<{ slug: string }>(
    `SELECT slug FROM store_settings WHERE user_id = $1 LIMIT 1`,
    [businessId]
  );
  return res.rows[0]?.slug ?? null;
}

export async function createAccountingItemInTx(
  client: PoolClient,
  params: {
    userId: string;
    actorId: string;
    audit: AuditContext | null;
    data: CreateItemInput;
    afterWriteHook?: (client: PoolClient, itemId: string) => Promise<void>;
  }
): Promise<{
  item: ReturnType<typeof serializeItem>;
  duplicateNameWarning: string | null;
  storeSlug: string | null;
}> {
  const { userId, actorId, audit, data: d } = params;

  let salePriceStr = "0.00";
  let purchasePriceStr: string | null = null;
  let wholesalePriceStr: string | null = null;
  let openingUnitCostPaise = 0;
  let openingUnitCostStr = "0.00";
  let gstRateStr = "18.00";
  try {
    salePriceStr = fromPaise(toPaise(d.sale_price ?? 0));
    if (d.purchase_price !== undefined && d.purchase_price !== null) {
      purchasePriceStr = fromPaise(toPaise(d.purchase_price));
    }
    if (d.wholesale_price !== undefined && d.wholesale_price !== null && String(d.wholesale_price).trim() !== "") {
      const wp = toPaise(d.wholesale_price);
      if (wp < 0) {
        throw new ItemError("Wholesale price cannot be negative", 400);
      }
      wholesalePriceStr = fromPaise(wp);
    }
    openingUnitCostPaise = toPaise(d.opening_unit_cost ?? 0);
    if (openingUnitCostPaise < 0) {
      throw new ItemError("Opening cost per unit cannot be negative", 400);
    }
    openingUnitCostStr = fromPaise(openingUnitCostPaise);
    const gstPaise = toPaise(d.gst_rate ?? 18);
    if (gstPaise < 0 || gstPaise > 10000) {
      throw new ItemError("GST rate must be between 0 and 100", 400);
    }
    gstRateStr = fromPaise(gstPaise);
  } catch (err: unknown) {
    if (err instanceof ItemError) throw err;
    throw new ItemError(err instanceof Error ? err.message : "Invalid numeric field", 400);
  }

  const { imageUrls, imageUrl } = normalizeItemImages(d.image_urls, d.image_url);

  const isActive = d.is_active ?? true;
  const showInStore = d.show_in_store ?? false;
  if (showInStore && !isActive) {
    throw new ItemError("Only active items can be shown in the store.", 400);
  }

  // Non-blocking duplicate active item name warning
  const dupRes = await client.query<{ id: string }>(
    `SELECT id FROM accounting_items
     WHERE user_id = $1 AND deleted_at IS NULL AND is_active = true AND lower(name) = lower($2)
     LIMIT 1`,
    [userId, d.name.trim()]
  );
  const duplicateNameWarning = dupRes.rows[0]
    ? `An active item named "${d.name.trim()}" already exists.`
    : null;

  const cleanBarcode = d.barcode?.trim() || null;
  if (cleanBarcode) {
    const bcDup = await client.query<{ id: string }>(
      `SELECT id FROM accounting_items
       WHERE user_id = $1 AND barcode = $2 AND deleted_at IS NULL
       LIMIT 1`,
      [userId, cleanBarcode]
    );
    if (bcDup.rows[0]) {
      throw new ItemError("An active item with this barcode already exists.", 409);
    }
  }

  const cleanSku = d.sku?.trim() || null;
  if (cleanSku) {
    const skuDup = await client.query<{ id: string }>(
      `SELECT id FROM accounting_items
       WHERE user_id = $1 AND lower(sku) = lower($2) AND deleted_at IS NULL
       LIMIT 1`,
      [userId, cleanSku]
    );
    if (skuDup.rows[0]) {
      throw new ItemError("An active item with this SKU already exists.", 409);
    }
  }
  const cleanBinLocation = d.bin_location?.trim() || null;

  const reorderLevelNum =
    d.reorder_level !== undefined && d.reorder_level !== null && String(d.reorder_level).trim() !== ""
      ? Number(d.reorder_level)
      : null;
  if (reorderLevelNum !== null && (!Number.isFinite(reorderLevelNum) || reorderLevelNum < 0)) {
    throw new ItemError("Reorder level cannot be negative", 400);
  }

  const mrpNum =
    d.mrp !== undefined && d.mrp !== null && String(d.mrp).trim() !== ""
      ? Number(d.mrp)
      : null;
  if (mrpNum !== null && (!Number.isFinite(mrpNum) || mrpNum < 0)) {
    throw new ItemError("MRP cannot be negative", 400);
  }

  const packSizeNum =
    d.pack_size !== undefined && d.pack_size !== null && String(d.pack_size).trim() !== ""
      ? Number(d.pack_size)
      : null;
  if (packSizeNum !== null && (!Number.isFinite(packSizeNum) || packSizeNum <= 0)) {
    throw new ItemError("Pack size must be greater than 0", 400);
  }

  const warrantyMonthsNum =
    d.warranty_months !== undefined && d.warranty_months !== null && String(d.warranty_months).trim() !== ""
      ? Math.max(0, Math.floor(Number(d.warranty_months)))
      : null;

  const coverageNum =
    d.coverage_sqft_per_unit !== undefined &&
    d.coverage_sqft_per_unit !== null &&
    String(d.coverage_sqft_per_unit).trim() !== ""
      ? Number(d.coverage_sqft_per_unit)
      : null;

  const netWeightNum =
    d.net_weight_grams !== undefined && d.net_weight_grams !== null && String(d.net_weight_grams).trim() !== ""
      ? Number(d.net_weight_grams)
      : null;
  const makingChargeNum =
    d.making_charge_per_gram !== undefined &&
    d.making_charge_per_gram !== null &&
    String(d.making_charge_per_gram).trim() !== ""
      ? Number(d.making_charge_per_gram)
      : null;

  const isVariantParent = d.is_variant_parent === true;
  const trackStock = isVariantParent ? false : (d.track_stock ?? false);
  const variantOptionsJson = d.variant_options ? JSON.stringify(d.variant_options) : null;
  const res = await client.query(
    `INSERT INTO accounting_items (
       user_id, name, description, type, unit, sale_price,
       purchase_price, wholesale_price, opening_unit_cost, gst_rate, hsn_code, barcode, sku, bin_location,
       track_stock, stock_qty, reorder_level, is_active,
       image_url, image_urls, shop_description, show_in_store, store_sort,
       is_variant_parent, parent_item_id, variant_options,
       mrp, apparel_brand, apparel_season, apparel_gender, apparel_fabric, apparel_style_code,
       is_loose_item, pack_unit, pack_size, requires_serial, warranty_months, coverage_sqft_per_unit,
       jewellery_purity, net_weight_grams, making_charge_per_gram, huid_code,
       isbn_code, book_author, book_publisher, is_schedule_h, drug_composition
     )
     VALUES ($1, $2, $3, $4, $5, $6::numeric, $7::numeric, $8::numeric, $9::numeric, $10::numeric, $11, $12, $13, $14, $15, 0, $16, $17, $18, $19::text[], $20, $21, $22, $23, $24, $25::jsonb, $26::numeric, $27, $28, $29, $30, $31, $32, $33, $34::numeric, $35, $36::int, $37::numeric, $38, $39::numeric, $40::numeric, $41, $42, $43, $44, $45, $46)
     RETURNING *`,
    [
      userId,
      d.name.trim(),
      d.description ?? null,
      d.type ?? "product",
      d.unit ?? "pcs",
      salePriceStr,
      purchasePriceStr,
      wholesalePriceStr,
      openingUnitCostStr,
      gstRateStr,
      d.hsn_code ?? null,
      cleanBarcode,
      cleanSku,
      cleanBinLocation,
      trackStock,
      reorderLevelNum,
      isActive,
      imageUrl,
      imageUrls,
      d.shop_description?.trim() || null,
      showInStore,
      d.store_sort ?? 0,
      isVariantParent,
      d.parent_item_id ?? null,
      variantOptionsJson,
      mrpNum,
      d.apparel_brand?.trim() || null,
      d.apparel_season?.trim() || null,
      d.apparel_gender?.trim() || null,
      d.apparel_fabric?.trim() || null,
      d.apparel_style_code?.trim() || null,
      Boolean(d.is_loose_item ?? false),
      d.pack_unit?.trim() || null,
      packSizeNum,
      Boolean(d.requires_serial ?? false),
      warrantyMonthsNum,
      coverageNum,
      d.jewellery_purity?.trim() || null,
      netWeightNum,
      makingChargeNum,
      d.huid_code?.trim() || null,
      d.isbn_code?.trim() || null,
      d.book_author?.trim() || null,
      d.book_publisher?.trim() || null,
      Boolean(d.is_schedule_h ?? false),
      d.drug_composition?.trim() || null,
    ]
  );
  const created = res.rows[0];
  let finalRow = created;

  if (trackStock && d.stock_qty !== undefined && Number(d.stock_qty) !== 0) {
    await syncOpeningStock(client, {
      userId,
      itemId: String(created.id),
      itemName: d.name.trim(),
      quantity: d.stock_qty,
      openingUnitCostPaise,
      createdBy: actorId,
    });
    const updatedRes = await client.query(
      `SELECT * FROM accounting_items WHERE id = $1 AND user_id = $2`,
      [created.id, userId]
    );
    finalRow = updatedRes.rows[0];
  }

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "item.create",
    entityType: "item",
    entityId: created.id,
    entityLabel: d.name.trim(),
    after: { ...finalRow },
    summary: `Item ${d.name.trim()} created`,
  });

  if (params.afterWriteHook) {
    await params.afterWriteHook(client, String(created.id));
  }

  const storeSlug = await getStoreSlugInTx(client, userId);
  return {
    item: serializeItem(finalRow),
    duplicateNameWarning,
    storeSlug,
  };
}

export async function createAccountingItem(params: {
  userId: string;
  actorId: string;
  audit: AuditContext | null;
  data: CreateItemInput;
  afterWriteHook?: (client: PoolClient, itemId: string) => Promise<void>;
}) {
  const result = await withTransaction((client) => createAccountingItemInTx(client, params));
  safeRevalidateStore(result.storeSlug);
  return {
    item: result.item,
    duplicateNameWarning: result.duplicateNameWarning,
  };
}

export interface VariantChildInput {
  options: Record<string, string>;
  sku?: string | null;
  barcode?: string | null;
  bin_location?: string | null;
  sale_price: number | string;
  purchase_price?: number | string | null;
  wholesale_price?: number | string | null;
  track_stock?: boolean;
  stock_qty?: number | string;
  opening_unit_cost?: number | string;
  reorder_level?: number | string | null;
}

export interface CreateProductWithVariantsInput {
  parent: Omit<CreateItemInput, "is_variant_parent" | "parent_item_id" | "track_stock" | "stock_qty">;
  optionDefinitions: Array<{ name: string; values: string[] }>;
  variants: VariantChildInput[];
}

export async function createProductWithVariants(params: {
  userId: string;
  actorId: string;
  audit: AuditContext | null;
  data: CreateProductWithVariantsInput;
}) {
  const { userId, actorId, audit, data } = params;
  if (!Array.isArray(data.variants) || data.variants.length === 0) {
    throw new ItemError("At least one variant is required.", 400);
  }
  if (data.variants.length > 50) {
    throw new ItemError("At most 50 variants can be created at once.", 400);
  }

  const txResult = await withTransaction(async (client) => {
    const parentRes = await createAccountingItemInTx(client, {
      userId,
      actorId,
      audit,
      data: {
        ...data.parent,
        is_variant_parent: true,
        parent_item_id: null,
        track_stock: false,
        stock_qty: 0,
        variant_options: data.optionDefinitions,
      },
    });
    const parentRec = parentRes.item as Record<string, unknown>;
    const parentId = String(parentRec.id);
    const parentName = String(parentRec.name);

    const children = [];
    for (const v of data.variants) {
      const label = Object.values(v.options)
        .map((x) => x.trim())
        .filter(Boolean)
        .join(" / ");
      const childName = label ? `${parentName} — ${label}` : parentName;
      const childRes = await createAccountingItemInTx(client, {
        userId,
        actorId,
        audit,
        data: {
          name: childName,
          description: data.parent.description ?? null,
          type: data.parent.type ?? "product",
          unit: data.parent.unit ?? "pcs",
          sale_price: v.sale_price,
          purchase_price: v.purchase_price ?? data.parent.purchase_price ?? null,
          wholesale_price: v.wholesale_price ?? data.parent.wholesale_price ?? null,
          opening_unit_cost: v.opening_unit_cost ?? 0,
          gst_rate: data.parent.gst_rate ?? 18,
          hsn_code: data.parent.hsn_code ?? null,
          sku: v.sku ?? null,
          barcode: v.barcode ?? null,
          bin_location: v.bin_location ?? null,
          track_stock: v.track_stock ?? true,
          stock_qty: v.stock_qty ?? 0,
          reorder_level: v.reorder_level ?? null,
          is_active: data.parent.is_active ?? true,
          image_url: data.parent.image_url ?? null,
          image_urls: data.parent.image_urls ?? null,
          shop_description: data.parent.shop_description ?? null,
          show_in_store: data.parent.show_in_store ?? false,
          store_sort: data.parent.store_sort ?? 0,
          is_variant_parent: false,
          parent_item_id: parentId,
          variant_options: v.options,
        },
      });
      children.push(childRes.item);
    }

    return {
      parent: parentRes.item,
      variants: children,
      duplicateNameWarning: parentRes.duplicateNameWarning,
      storeSlug: parentRes.storeSlug,
    };
  });

  safeRevalidateStore(txResult.storeSlug);
  return {
    parent: txResult.parent,
    variants: txResult.variants,
    duplicateNameWarning: txResult.duplicateNameWarning,
  };
}

export async function updateAccountingItemInTx(
  client: PoolClient,
  params: {
    userId: string;
    actorId: string;
    itemId: string;
    audit: AuditContext | null;
    data: UpdateItemInput;
  }
): Promise<{
  item: ReturnType<typeof serializeItem> | null;
  storeSlug: string | null;
}> {
  const { userId, actorId, itemId, audit, data: d } = params;

  const beforeRes = await client.query(
    `SELECT * FROM accounting_items WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL FOR UPDATE`,
    [itemId, userId]
  );
  const beforeRow = beforeRes.rows[0] ?? null;
  if (!beforeRow) {
    return { item: null, storeSlug: null };
  }

  if (d.image_url !== undefined && d.image_url !== null && d.image_url.trim() !== "") {
    if (!isAllowedSupabaseImageUrl(d.image_url)) {
      throw new ItemError("Product image must be uploaded through the store image uploader.", 400);
    }
  }

  const nextActive = d.is_active !== undefined ? d.is_active : Boolean(beforeRow.is_active);
  let nextShowInStore =
    d.show_in_store !== undefined ? d.show_in_store : Boolean(beforeRow.show_in_store);
  if (d.show_in_store === true && !nextActive) {
    throw new ItemError("Only active items can be shown in the store.", 400);
  }
  if (d.is_active === false) {
    nextShowInStore = false;
  }

  const sets: string[] = [];
  const queryParams: unknown[] = [itemId, userId];
  const pushField = (col: string, val: unknown, cast = "") => {
    queryParams.push(val);
    sets.push(`${col} = $${queryParams.length}${cast}`);
  };

  try {
    if (d.name !== undefined) pushField("name", d.name.trim());
    if (d.description !== undefined) pushField("description", d.description);
    if (d.type !== undefined) pushField("type", d.type);
    if (d.unit !== undefined) pushField("unit", d.unit);
    if (d.sale_price !== undefined) {
      pushField("sale_price", fromPaise(toPaise(d.sale_price)), "::numeric");
    }
    if (d.purchase_price !== undefined) {
      pushField(
        "purchase_price",
        d.purchase_price === null ? null : fromPaise(toPaise(d.purchase_price)),
        "::numeric"
      );
    }
    if (d.wholesale_price !== undefined) {
      if (d.wholesale_price === null || String(d.wholesale_price).trim() === "") {
        pushField("wholesale_price", null, "::numeric");
      } else {
        const wp = toPaise(d.wholesale_price);
        if (wp < 0) {
          throw new ItemError("Wholesale price cannot be negative", 400);
        }
        pushField("wholesale_price", fromPaise(wp), "::numeric");
      }
    }
    if (d.opening_unit_cost !== undefined) {
      const openingCostPaise = toPaise(d.opening_unit_cost);
      if (openingCostPaise < 0) {
        throw new ItemError("Opening cost per unit cannot be negative", 400);
      }
      pushField("opening_unit_cost", fromPaise(openingCostPaise), "::numeric");
    }
    if (d.gst_rate !== undefined) {
      const gstPaise = toPaise(d.gst_rate);
      if (gstPaise < 0 || gstPaise > 10000) {
        throw new ItemError("GST rate must be between 0 and 100", 400);
      }
      pushField("gst_rate", fromPaise(gstPaise), "::numeric");
    }
    if (d.hsn_code !== undefined) pushField("hsn_code", d.hsn_code);
    if (d.barcode !== undefined) {
      const nextBc = d.barcode?.trim() || null;
      if (nextBc) {
        const bcDup = await client.query<{ id: string }>(
          `SELECT id FROM accounting_items
           WHERE user_id = $1 AND barcode = $2 AND id <> $3 AND deleted_at IS NULL
           LIMIT 1`,
          [userId, nextBc, itemId]
        );
        if (bcDup.rows[0]) {
          throw new ItemError("An active item with this barcode already exists.", 409);
        }
      }
      pushField("barcode", nextBc);
    }
    if (d.sku !== undefined) {
      const nextSku = d.sku?.trim() || null;
      if (nextSku) {
        const skuDup = await client.query<{ id: string }>(
          `SELECT id FROM accounting_items
           WHERE user_id = $1 AND lower(sku) = lower($2) AND id <> $3 AND deleted_at IS NULL
           LIMIT 1`,
          [userId, nextSku, itemId]
        );
        if (skuDup.rows[0]) {
          throw new ItemError("An active item with this SKU already exists.", 409);
        }
      }
      pushField("sku", nextSku);
    }
    if (d.bin_location !== undefined) {
      pushField("bin_location", d.bin_location?.trim() || null);
    }
    if (d.track_stock !== undefined) pushField("track_stock", d.track_stock);
    if (d.reorder_level !== undefined) {
      const rl =
        d.reorder_level === null || String(d.reorder_level).trim() === ""
          ? null
          : Number(d.reorder_level);
      if (rl !== null && (!Number.isFinite(rl) || rl < 0)) {
        throw new ItemError("Reorder level cannot be negative", 400);
      }
      pushField("reorder_level", rl, "::numeric");
    }
    if (d.is_active !== undefined) pushField("is_active", d.is_active);
    if (d.image_urls !== undefined || d.image_url !== undefined) {
      const normalized = normalizeItemImages(d.image_urls, d.image_url);
      pushField("image_url", normalized.imageUrl);
      pushField("image_urls", normalized.imageUrls, "::text[]");
    }
    if (d.shop_description !== undefined)
      pushField("shop_description", d.shop_description?.trim() || null);
    if (d.show_in_store !== undefined || d.is_active === false) {
      pushField("show_in_store", nextShowInStore);
    }
    if (d.store_sort !== undefined) pushField("store_sort", d.store_sort);
    if (d.mrp !== undefined) {
      const mrpVal =
        d.mrp === null || String(d.mrp).trim() === "" ? null : Number(d.mrp);
      if (mrpVal !== null && (!Number.isFinite(mrpVal) || mrpVal < 0)) {
        throw new ItemError("MRP cannot be negative", 400);
      }
      pushField("mrp", mrpVal, "::numeric");
    }
    if (d.apparel_brand !== undefined) pushField("apparel_brand", d.apparel_brand?.trim() || null);
    if (d.apparel_season !== undefined) pushField("apparel_season", d.apparel_season?.trim() || null);
    if (d.apparel_gender !== undefined) pushField("apparel_gender", d.apparel_gender?.trim() || null);
    if (d.apparel_fabric !== undefined) pushField("apparel_fabric", d.apparel_fabric?.trim() || null);
    if (d.apparel_style_code !== undefined) pushField("apparel_style_code", d.apparel_style_code?.trim() || null);
    if (d.is_loose_item !== undefined) pushField("is_loose_item", Boolean(d.is_loose_item));
    if (d.pack_unit !== undefined) pushField("pack_unit", d.pack_unit?.trim() || null);
    if (d.pack_size !== undefined) {
      const psVal =
        d.pack_size === null || String(d.pack_size).trim() === "" ? null : Number(d.pack_size);
      if (psVal !== null && (!Number.isFinite(psVal) || psVal <= 0)) {
        throw new ItemError("Pack size must be greater than 0", 400);
      }
      pushField("pack_size", psVal, "::numeric");
    }
    if (d.requires_serial !== undefined) pushField("requires_serial", Boolean(d.requires_serial));
    if (d.warranty_months !== undefined) {
      const wmVal =
        d.warranty_months === null || String(d.warranty_months).trim() === ""
          ? null
          : Math.max(0, Math.floor(Number(d.warranty_months)));
      pushField("warranty_months", wmVal, "::int");
    }
    if (d.coverage_sqft_per_unit !== undefined) {
      const covVal =
        d.coverage_sqft_per_unit === null || String(d.coverage_sqft_per_unit).trim() === ""
          ? null
          : Number(d.coverage_sqft_per_unit);
      pushField("coverage_sqft_per_unit", covVal, "::numeric");
    }
    if (d.jewellery_purity !== undefined) pushField("jewellery_purity", d.jewellery_purity?.trim() || null);
    if (d.net_weight_grams !== undefined) {
      const nwVal =
        d.net_weight_grams === null || String(d.net_weight_grams).trim() === ""
          ? null
          : Number(d.net_weight_grams);
      pushField("net_weight_grams", nwVal, "::numeric");
    }
    if (d.making_charge_per_gram !== undefined) {
      const mcVal =
        d.making_charge_per_gram === null || String(d.making_charge_per_gram).trim() === ""
          ? null
          : Number(d.making_charge_per_gram);
      pushField("making_charge_per_gram", mcVal, "::numeric");
    }
    if (d.huid_code !== undefined) pushField("huid_code", d.huid_code?.trim() || null);
    if (d.isbn_code !== undefined) pushField("isbn_code", d.isbn_code?.trim() || null);
    if (d.book_author !== undefined) pushField("book_author", d.book_author?.trim() || null);
    if (d.book_publisher !== undefined) pushField("book_publisher", d.book_publisher?.trim() || null);
    if (d.is_schedule_h !== undefined) pushField("is_schedule_h", Boolean(d.is_schedule_h));
    if (d.drug_composition !== undefined) pushField("drug_composition", d.drug_composition?.trim() || null);
  } catch (err: unknown) {
    if (err instanceof ItemError) throw err;
    throw new ItemError(err instanceof Error ? err.message : "Invalid numeric field", 400);
  }

  if (sets.length === 0 && d.stock_qty === undefined) {
    throw new ItemError("No fields provided to update", 400);
  }
  sets.push("updated_at = NOW()");

  const res = await client.query(
    `UPDATE accounting_items
     SET ${sets.join(", ")}
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING *`,
    queryParams
  );
  let row = res.rows[0];
  if (!row) return { item: null, storeSlug: null };

  if (
    row.track_stock &&
    (d.stock_qty !== undefined || d.opening_unit_cost !== undefined)
  ) {
    let openingQty: string | number | undefined = d.stock_qty;
    if (openingQty === undefined) {
      const openRes = await client.query<{ qty_change: string }>(
        `SELECT COALESCE(SUM(qty_change), 0)::numeric(12,3)::text AS qty_change
         FROM accounting_stock_movements
         WHERE user_id = $1 AND item_id = $2 AND source_type = 'opening' AND reversed_at IS NULL`,
        [userId, itemId]
      );
      openingQty = openRes.rows[0]?.qty_change ?? "0";
    }
    await syncOpeningStock(client, {
      userId,
      itemId,
      itemName: String(row.name),
      quantity: openingQty,
      openingUnitCostPaise: toPaise(row.opening_unit_cost ?? "0"),
      createdBy: actorId,
    });
    const refreshed = await client.query(
      `SELECT * FROM accounting_items WHERE id = $1 AND user_id = $2`,
      [itemId, userId]
    );
    row = refreshed.rows[0];
  }

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "item.update",
    entityType: "item",
    entityId: itemId,
    entityLabel: String(row.name ?? itemId),
    before: { ...beforeRow },
    after: { ...row },
  });

  const storeSlug = await getStoreSlugInTx(client, userId);
  return { item: serializeItem(row), storeSlug };
}

export async function updateAccountingItem(params: {
  userId: string;
  actorId: string;
  itemId: string;
  audit: AuditContext | null;
  data: UpdateItemInput;
}) {
  const result = await withTransaction((client) => updateAccountingItemInTx(client, params));
  safeRevalidateStore(result.storeSlug);
  return result.item;
}

export async function deleteAccountingItem(params: {
  userId: string;
  itemId: string;
  audit: AuditContext | null;
}): Promise<{ deleted: boolean }> {
  const { userId, itemId, audit } = params;

  const usedRes = await query<{ id: string }>(
    `SELECT ii.id
     FROM accounting_invoice_items ii
     INNER JOIN accounting_invoices inv ON inv.id = ii.invoice_id
     WHERE ii.item_id = $1
       AND ii.deleted_at IS NULL
       AND inv.user_id = $2
       AND inv.deleted_at IS NULL
     LIMIT 1`,
    [itemId, userId]
  );

  if (usedRes.rows.length > 0) {
    throw new ItemError("This item is used on invoices. Deactivate it instead.", 409);
  }

  const res = await withTransaction(async (client) => {
    const r = await client.query(
      `UPDATE accounting_items
       SET deleted_at = NOW(), show_in_store = false, updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       RETURNING *`,
      [itemId, userId]
    );
    if (!r.rows[0]) return { deleted: false, slug: null };
    await recordAudit(client, {
      userId,
      actor: audit,
      action: "item.delete",
      entityType: "item",
      entityId: itemId,
      entityLabel: String(r.rows[0].name ?? itemId),
      before: { ...r.rows[0] },
      summary: `Item ${String(r.rows[0].name ?? itemId)} deleted`,
    });
    const slug = await getStoreSlugInTx(client, userId);
    return { deleted: true, slug };
  });

  safeRevalidateStore(res.slug);
  return { deleted: res.deleted };
}
