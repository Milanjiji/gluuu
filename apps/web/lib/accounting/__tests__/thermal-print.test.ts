import { describe, expect, it } from "vitest";
import { buildTsplLabels, buildZplLabels } from "@/lib/accounting/thermal-print";

describe("Thermal TSPL & ZPL label command builders", () => {
  it("builds valid TSPL commands for 2-up rows with Code 128 barcode", () => {
    const tspl = buildTsplLabels(
      [
        [
          { name: "Polo Shirt", sku: "TSH-BLU-M", sale_price: 599, bin_location: "A2-B" },
          { name: "Denim Jeans", barcode: "8901234567890", sale_price: 1299 },
        ],
      ],
      {
        cols: 2,
        widthMm: 38,
        heightMm: 25,
        gapXMm: 2,
        gapYMm: 2,
        showPrice: true,
        showSku: true,
        showBin: true,
      }
    );

    expect(tspl).toContain("SIZE 78.0 mm, 25.0 mm");
    expect(tspl).toContain('BARCODE 16,48,"128"');
    expect(tspl).toContain('"TSH-BLU-M"');
    expect(tspl).toContain('"8901234567890"');
    expect(tspl).toContain("Rs.599.00");
    expect(tspl).toContain("PRINT 1,1");
  });

  it("builds valid ZPL commands for 1-up label", () => {
    const zpl = buildZplLabels(
      [[{ name: "Cotton Cap", sku: "CAP-BLK-1", sale_price: 299 }]],
      {
        cols: 1,
        widthMm: 50,
        heightMm: 25,
        gapXMm: 2,
        gapYMm: 2,
        showPrice: false,
        showSku: true,
        showBin: false,
      }
    );

    expect(zpl).toContain("^XA");
    expect(zpl).toContain("^PW400");
    expect(zpl).toContain("^BCN,");
    expect(zpl).toContain("^FDCAP-BLK-1^FS");
    expect(zpl).not.toContain("Rs.299.00");
    expect(zpl).toContain("^XZ");
  });
});
