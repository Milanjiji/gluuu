import { describe, expect, it } from "vitest";
import {
  buildStoreWhatsAppUrl,
  detectImageSignature,
  filterAndMapPublicProducts,
  formatStorePriceInr,
  validateStoreSlug,
  validateWhatsAppNumber,
} from "@/lib/store/store-math";

describe("Store 1 unit helpers (store-math)", () => {
  it("validates slug length, characters, and reserved words", () => {
    expect(validateStoreSlug("ab")).toMatchObject({ ok: false });
    expect(validateStoreSlug("a".repeat(41))).toMatchObject({ ok: false });
    expect(validateStoreSlug("-bad-slug")).toMatchObject({ ok: false });
    expect(validateStoreSlug("bad--slug")).toMatchObject({ ok: false });
    expect(validateStoreSlug("bad_slug")).toMatchObject({ ok: false });

    for (const reserved of ["api", "login", "signup", "settings", "accounting", "whatsapp", "dashboard", "store", "admin", "auth", "invite", "forgot-password", "reset-password", "_next"]) {
      expect(validateStoreSlug(reserved)).toMatchObject({ ok: false });
    }

    expect(validateStoreSlug("  Sharma-Hardware-1  ")).toEqual({
      ok: true,
      slug: "sharma-hardware-1",
    });
  });

  it("builds wa.me links and validates WhatsApp numbers", () => {
    expect(buildStoreWhatsAppUrl(null, "Sharma Store")).toBeNull();
    expect(buildStoreWhatsAppUrl("", "Sharma Store")).toBeNull();
    const url = buildStoreWhatsAppUrl("+91 98765-43210", "Sharma Store");
    expect(url).toBe(
      "https://wa.me/919876543210?text=Hi%20Sharma%20Store%2C%20I%20saw%20your%20store%20and%20would%20like%20to%20know%20more."
    );
    expect(validateWhatsAppNumber("123")).toMatchObject({ ok: false });
    expect(validateWhatsAppNumber("+91 98765 43210")).toEqual({
      ok: true,
      digits: "919876543210",
    });
  });

  it("formats Indian rupee prices from paise without floats", () => {
    expect(formatStorePriceInr("125000.5")).toEqual({
      pricePaise: 12500050,
      priceFormatted: "₹1,25,000.50",
    });
    expect(formatStorePriceInr(499)).toEqual({
      pricePaise: 49900,
      priceFormatted: "₹499.00",
    });
  });

  it("filters hidden/inactive items, computes inStock, and never leaks cost fields", () => {
    const mapped = filterAndMapPublicProducts([
      {
        id: "1",
        name: "Visible Chair",
        sale_price: 1500,
        image_url: "https://x.supabase.co/storage/v1/object/public/store-images/a/b.png",
        shop_description: "Ergonomic chair",
        show_in_store: true,
        is_active: true,
        track_stock: true,
        stock_qty: 0,
        store_sort: 2,
        purchase_price: 900,
        opening_unit_cost: 850,
        average_cost: 875,
        last_purchase_price: 900,
      },
      {
        id: "2",
        name: "Top Desk",
        sale_price: 4500,
        image_url: null,
        shop_description: "Oak desk",
        show_in_store: true,
        is_active: true,
        track_stock: true,
        stock_qty: 5,
        store_sort: 1,
        purchase_price: 3000,
      },
      {
        id: "3",
        name: "Hidden Item",
        sale_price: 200,
        image_url: null,
        shop_description: null,
        show_in_store: false,
        is_active: true,
        track_stock: false,
        stock_qty: 0,
        store_sort: 0,
      },
      {
        id: "4",
        name: "Inactive Item",
        sale_price: 300,
        image_url: null,
        shop_description: null,
        show_in_store: true,
        is_active: false,
        track_stock: false,
        stock_qty: 0,
        store_sort: 0,
      },
    ]);

    expect(mapped.map((m) => m.id)).toEqual(["2", "1"]);
    expect(mapped[0].inStock).toBe(true);
    expect(mapped[1].inStock).toBe(false);
    for (const item of mapped) {
      expect(Object.keys(item).sort()).toEqual([
        "description",
        "id",
        "imageUrl",
        "inStock",
        "name",
        "priceFormatted",
        "pricePaise",
        "unit",
      ]);
    }
  });

  it("detects JPG, PNG, and WebP by magic bytes and rejects fake images", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    const fake = new TextEncoder().encode("<html>not an image</html>");

    expect(detectImageSignature(png)).toEqual({ ok: true, mime: "image/png", ext: "png" });
    expect(detectImageSignature(jpg)).toEqual({ ok: true, mime: "image/jpeg", ext: "jpg" });
    expect(detectImageSignature(webp)).toEqual({ ok: true, mime: "image/webp", ext: "webp" });
    expect(detectImageSignature(fake)).toEqual({ ok: false });
  });
});
