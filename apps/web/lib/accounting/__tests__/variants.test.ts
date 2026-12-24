import crypto from "crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({
  auth: async () => null,
  normalizeUserRole: (r: unknown) =>
    r === "accountant" || r === "staff" || r === "cashier" ? r : "owner",
}));

import { query } from "@/lib/db";
import { ensureDefaultAccounts } from "@/lib/accounting/chart";
import { createProductWithVariants } from "@/lib/accounting/items";
import { lookupPosItems } from "@/lib/accounting/pos";
import { filterAndMapPublicProducts } from "@/lib/store/store-math";

const RUN_DB = process.env.RUN_DB_TESTS === "1";

describe("Parent-Child Product Variants", () => {
  it("groups child variants under parent in public store mapping", () => {
    const products = filterAndMapPublicProducts([
      {
        id: "parent-1",
        name: "Classic Cotton T-Shirt",
        unit: "pcs",
        sale_price: 599,
        image_url: null,
        shop_description: "Soft combed cotton",
        show_in_store: true,
        is_active: true,
        track_stock: false,
        stock_qty: 0,
        store_sort: 0,
        is_variant_parent: true,
        parent_item_id: null,
        variant_options: [
          { name: "Color", values: ["Black", "White"] },
          { name: "Size", values: ["M", "L"] },
        ],
      },
      {
        id: "child-1",
        name: "Classic Cotton T-Shirt — Black / M",
        unit: "pcs",
        sale_price: 599,
        image_url: null,
        shop_description: null,
        show_in_store: true,
        is_active: true,
        track_stock: true,
        stock_qty: 12,
        store_sort: 0,
        is_variant_parent: false,
        parent_item_id: "parent-1",
        variant_options: { Color: "Black", Size: "M" },
      },
      {
        id: "child-2",
        name: "Classic Cotton T-Shirt — White / M",
        unit: "pcs",
        sale_price: 649,
        image_url: null,
        shop_description: null,
        show_in_store: true,
        is_active: true,
        track_stock: true,
        stock_qty: 0,
        store_sort: 0,
        is_variant_parent: false,
        parent_item_id: "parent-1",
        variant_options: { Color: "White", Size: "M" },
      },
    ]);

    expect(products).toHaveLength(1);
    expect(products[0].id).toBe("parent-1");
    expect(products[0].priceFormatted).toBe("₹599.00 – ₹649.00");
    expect(products[0].inStock).toBe(true);
    expect(products[0].optionNames).toEqual(["Color", "Size"]);
    expect(products[0].variants).toHaveLength(2);
    expect(products[0].variants![0].inStock).toBe(true);
    expect(products[0].variants![1].inStock).toBe(false);
  });

  describe.skipIf(!RUN_DB)("DB creation & POS lookup", () => {
    let userId = "";

    beforeAll(async () => {
      userId = crypto.randomUUID();
      await query(
        `INSERT INTO auth_users (id, email, name, password_hash, role)
         VALUES ($1, $2, 'Variant Owner', 'hash', 'owner')`,
        [userId, `variants-${userId.slice(0, 8)}@example.com`]
      );
      await ensureDefaultAccounts(userId);
    });

    it("creates parent + child variants atomically and excludes parent from POS", async () => {
      const created = await createProductWithVariants({
        userId,
        actorId: userId,
        audit: null,
        data: {
          parent: {
            name: "Classic Cotton T-Shirt",
            type: "product",
            unit: "pcs",
            sale_price: 599,
            gst_rate: 5,
            show_in_store: true,
          },
          optionDefinitions: [
            { name: "Color", values: ["Black", "White"] },
            { name: "Size", values: ["M"] },
          ],
          variants: [
            {
              options: { Color: "Black", Size: "M" },
              sku: "TSH-BLK-M",
              sale_price: 599,
              track_stock: true,
              stock_qty: 12,
              opening_unit_cost: 300,
              bin_location: "A2-B",
            },
            {
              options: { Color: "White", Size: "M" },
              sku: "TSH-WHT-M",
              sale_price: 599,
              track_stock: true,
              stock_qty: 0,
              opening_unit_cost: 300,
              bin_location: "A2-C",
            },
          ],
        },
      });

      const p = created.parent as Record<string, unknown>;
      const v0 = created.variants[0] as Record<string, unknown>;
      expect(p.is_variant_parent).toBe(true);
      expect(p.track_stock).toBe(false);
      expect(created.variants).toHaveLength(2);
      expect(v0.parent_item_id).toBe(p.id);
      expect(v0.stock_qty).toBe(12);

      // POS search must return only children (never the Parent container)
      const posResults = await lookupPosItems(userId, { q: "Classic Cotton T-Shirt" });
      expect(posResults.map((r) => r.id)).not.toContain(p.id);
      expect(posResults.map((r) => r.sku)).toContain("TSH-BLK-M");
      expect(posResults.map((r) => r.sku)).toContain("TSH-WHT-M");

      const posSku = await lookupPosItems(userId, { q: "TSH-BLK-M" });
      expect(posSku).toHaveLength(1);
      expect(posSku[0].bin_location).toBe("A2-B");
    });
  });
});
