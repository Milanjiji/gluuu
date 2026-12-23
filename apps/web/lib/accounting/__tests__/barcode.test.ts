import { describe, expect, it } from "vitest";
import { encodeCode128B, suggestSkuFromName } from "@/lib/accounting/barcode";

describe("Code 128-B barcode & SKU generator", () => {
  it("encodes alphanumeric SKUs and numeric barcodes with valid bar widths", () => {
    const skuEncoded = encodeCode128B("TSH-POLO-BLU-M");
    expect(skuEncoded).not.toBeNull();
    expect(skuEncoded!.bars.length).toBeGreaterThan(20);
    expect(skuEncoded!.totalWidth).toBeGreaterThan(100);
    expect(skuEncoded!.checksum).toBeGreaterThanOrEqual(0);
    expect(skuEncoded!.checksum).toBeLessThan(103);

    const eanEncoded = encodeCode128B("8901234567890");
    expect(eanEncoded).not.toBeNull();
    expect(eanEncoded!.bars.length).toBeGreaterThan(20);
  });

  it("returns null for empty or non-ASCII text", () => {
    expect(encodeCode128B("   ")).toBeNull();
    expect(encodeCode128B("₹100")).toBeNull();
  });

  it("suggests readable uppercase SKU from product name", () => {
    const sku = suggestSkuFromName("Polo T-Shirt Blue");
    expect(sku).toMatch(/^POLO-T-SHIR-\d{3}$/);
  });
});
