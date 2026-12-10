import { describe, expect, it } from "vitest";
import { computeInvoicePaise } from "../invoice-math";

describe("invoice-math (paise engine)", () => {
  it("spreads odd discount across 3 lines using largest remainder so shares sum exactly", () => {
    const res = computeInvoicePaise({
      items: [
        { description: "A", quantity: 1, unit_price: "33.33", gst_rate: 18 },
        { description: "B", quantity: 1, unit_price: "33.33", gst_rate: 18 },
        { description: "C", quantity: 1, unit_price: "33.34", gst_rate: 18 },
      ],
      discount: "10.00",
      discount_type: "flat",
      is_inter_state: false,
    });

    expect(res.subtotal_paise).toBe(10000);
    expect(res.discount_paise).toBe(1000);
    const shareSum = res.items.reduce((acc, l) => acc + l.discount_paise, 0);
    expect(shareSum).toBe(1000);
    expect(res.taxable_paise).toBe(9000);
    expect(res.cgst_paise + res.sgst_paise).toBe(res.tax_total_paise);
    expect(res.total_paise).toBe(res.taxable_paise + res.tax_total_paise);
  });

  it("handles 5, 12, 18, 28 percent GST intra-state vs inter-state", () => {
    const intra = computeInvoicePaise({
      items: [
        { description: "5%", quantity: 1, unit_price: "101.00", gst_rate: 5 },
        { description: "12%", quantity: 1, unit_price: "100.00", gst_rate: 12 },
        { description: "18%", quantity: 1, unit_price: "100.00", gst_rate: 18 },
        { description: "28%", quantity: 1, unit_price: "100.00", gst_rate: 28 },
      ],
      discount: 0,
      discount_type: "flat",
      is_inter_state: false,
    });
    // 5% of 101.00 = 5.05 (505 paise) -> cgst=252, sgst=253
    expect(intra.items[0].cgst_paise).toBe(252);
    expect(intra.items[0].sgst_paise).toBe(253);
    expect(intra.items[0].igst_paise).toBe(0);
    expect(intra.igst_paise).toBe(0);
    expect(intra.cgst_paise + intra.sgst_paise).toBe(intra.tax_total_paise);

    const inter = computeInvoicePaise({
      items: [
        { description: "5%", quantity: 1, unit_price: "101.00", gst_rate: 5 },
        { description: "12%", quantity: 1, unit_price: "100.00", gst_rate: 12 },
      ],
      discount: 0,
      discount_type: "flat",
      is_inter_state: true,
    });
    expect(inter.cgst_paise).toBe(0);
    expect(inter.sgst_paise).toBe(0);
    expect(inter.igst_paise).toBe(1705);
  });

  it("handles 100% percent discount and zero-rated lines", () => {
    const res = computeInvoicePaise({
      items: [
        { description: "Item", quantity: 2, unit_price: "50.00", gst_rate: 18 },
        { description: "Exempt", quantity: 1, unit_price: "25.00", gst_rate: 0 },
      ],
      discount: 100,
      discount_type: "percent",
      is_inter_state: false,
    });
    expect(res.discount_paise).toBe(12500);
    expect(res.taxable_paise).toBe(0);
    expect(res.tax_total_paise).toBe(0);
    expect(res.total_paise).toBe(0);
  });

  it("handles qty 0.333 and totals that would break with floats (0.1 + 0.2)", () => {
    const res = computeInvoicePaise({
      items: [
        { description: "Frac", quantity: 0.333, unit_price: "100.00", gst_rate: 18 },
        { description: "Float1", quantity: 1, unit_price: "0.10", gst_rate: 0 },
        { description: "Float2", quantity: 1, unit_price: "0.20", gst_rate: 0 },
      ],
      discount: 0,
      discount_type: "flat",
      is_inter_state: false,
    });
    // 0.333 * 10000 paise = 3330 paise
    expect(res.items[0].gross_paise).toBe(3330);
    expect(res.items[1].gross_paise + res.items[2].gross_paise).toBe(30);
    expect(res.subtotal_paise).toBe(3360);
    expect(res.subtotal).toBe("33.60");
  });

  it("computes purchase bills with flat/percent discount, intra/inter-state GST, and 3-decimal quantities", () => {
    const intraBill = computeInvoicePaise({
      items: [
        { description: "Steel Rod", quantity: 2.5, unit_price: "200.00", gst_rate: 18 },
        { description: "Freight", quantity: 1.25, unit_price: "80.00", gst_rate: 5 },
      ],
      discount: 10,
      discount_type: "percent",
      is_inter_state: false,
    });
    // Gross: 500.00 + 100.00 = 600.00; 10% disc = 60.00 -> taxable = 450.00 + 90.00 = 540.00
    expect(intraBill.subtotal_paise).toBe(60000);
    expect(intraBill.discount_paise).toBe(6000);
    expect(intraBill.taxable_paise).toBe(54000);
    // Tax: 450 * 18% = 81.00 (40.50 + 40.50), 90 * 5% = 4.50 (2.25 + 2.25) -> 85.50
    expect(intraBill.cgst_paise).toBe(4275);
    expect(intraBill.sgst_paise).toBe(4275);
    expect(intraBill.igst_paise).toBe(0);
    expect(intraBill.total_paise).toBe(62550);

    const interBill = computeInvoicePaise({
      items: [{ description: "Bulk Supply", quantity: 1.5, unit_price: "100.00", gst_rate: 18 }],
      discount: 20,
      discount_type: "flat",
      is_inter_state: true,
    });
    // 150 - 20 = 130 taxable, 18% IGST = 23.40 -> 153.40
    expect(interBill.taxable_paise).toBe(13000);
    expect(interBill.igst_paise).toBe(2340);
    expect(interBill.total_paise).toBe(15340);
  });
});
