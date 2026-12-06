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
});
