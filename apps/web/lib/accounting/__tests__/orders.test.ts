import { describe, expect, it } from "vitest";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import { fromPaiseNumber } from "@/lib/accounting/money";
import {
  canTransitionOrderStatus,
  computeLineGrossPaise,
  computePartialConversionDiscountPaise,
  computeRemainingMilli,
  deriveOrderFulfilment,
  formatMilliQty,
  validateConfirmedOrderEdit,
} from "@/lib/accounting/orders-math";

describe("Orders Math & Rules", () => {
  it("computes remaining quantities in thousandths and derives fulfilment", () => {
    expect(computeRemainingMilli("5.000", "2.333")).toBe(2667);
    expect(formatMilliQty(2667)).toBe("2.667");
    expect(deriveOrderFulfilment(5000, 0)).toBe("not_invoiced");
    expect(deriveOrderFulfilment(5000, 2667)).toBe("partially_invoiced");
    expect(deriveOrderFulfilment(5000, 5000)).toBe("fully_invoiced");
  });

  it("spreads discount across partial conversions so parts sum to exact order totals in paise", () => {
    // 2 lines: 3.333 @ 100.00 and 2.000 @ 150.00, flat discount 77.77, intra-state 18% GST
    const orderCalc = computeInvoicePaise({
      items: [
        { description: "A", quantity: 3.333, unit_price: 100, gst_rate: 18 },
        { description: "B", quantity: 2, unit_price: 150, gst_rate: 18 },
      ],
      discount: 77.77,
      discount_type: "flat",
      is_inter_state: false,
    });

    // Split 1: convert 1.111 of A + 1 of B
    const g1 =
      computeLineGrossPaise(1.111, 100) + computeLineGrossPaise(1, 150);
    const d1Paise = computePartialConversionDiscountPaise({
      orderDiscountPaise: orderCalc.discount_paise,
      alreadyConvertedDiscountPaise: 0,
      orderSubtotalPaise: orderCalc.subtotal_paise,
      alreadyConvertedSubtotalPaise: 0,
      convertedGrossPaise: g1,
      isFinalConversion: false,
    });
    const part1 = computeInvoicePaise({
      items: [
        { description: "A", quantity: 1.111, unit_price: 100, gst_rate: 18 },
        { description: "B", quantity: 1, unit_price: 150, gst_rate: 18 },
      ],
      discount: fromPaiseNumber(d1Paise),
      discount_type: "flat",
      is_inter_state: false,
    });

    // Split 2 (final): convert remaining 2.222 of A + 1 of B
    const g2 =
      computeLineGrossPaise(2.222, 100) + computeLineGrossPaise(1, 150);
    const d2Paise = computePartialConversionDiscountPaise({
      orderDiscountPaise: orderCalc.discount_paise,
      alreadyConvertedDiscountPaise: part1.discount_paise,
      orderSubtotalPaise: orderCalc.subtotal_paise,
      alreadyConvertedSubtotalPaise: part1.subtotal_paise,
      convertedGrossPaise: g2,
      isFinalConversion: true,
    });
    const part2 = computeInvoicePaise({
      items: [
        { description: "A", quantity: 2.222, unit_price: 100, gst_rate: 18 },
        { description: "B", quantity: 1, unit_price: 150, gst_rate: 18 },
      ],
      discount: fromPaiseNumber(d2Paise),
      discount_type: "flat",
      is_inter_state: false,
    });

    expect(part1.subtotal_paise + part2.subtotal_paise).toBe(orderCalc.subtotal_paise);
    expect(part1.discount_paise + part2.discount_paise).toBe(orderCalc.discount_paise);
    expect(part1.taxable_paise + part2.taxable_paise).toBe(orderCalc.taxable_paise);

    // Inter-state full conversion matches orderCalc to the exact paise
    const interOrder = computeInvoicePaise({
      items: [{ description: "C", quantity: 0.333, unit_price: 199.95, gst_rate: 12 }],
      discount: 10,
      discount_type: "percent",
      is_inter_state: true,
    });
    const fullDiscount = computePartialConversionDiscountPaise({
      orderDiscountPaise: interOrder.discount_paise,
      alreadyConvertedDiscountPaise: 0,
      orderSubtotalPaise: interOrder.subtotal_paise,
      alreadyConvertedSubtotalPaise: 0,
      convertedGrossPaise: interOrder.subtotal_paise,
      isFinalConversion: true,
    });
    const fullConv = computeInvoicePaise({
      items: [{ description: "C", quantity: 0.333, unit_price: 199.95, gst_rate: 12 }],
      discount: fromPaiseNumber(fullDiscount),
      discount_type: "flat",
      is_inter_state: true,
    });
    expect(fullConv.total_paise).toBe(interOrder.total_paise);
  });

  it("enforces status transitions and confirmed order edit rules", () => {
    expect(canTransitionOrderStatus("draft", "confirmed")).toBe(true);
    expect(canTransitionOrderStatus("draft", "closed")).toBe(false);
    expect(canTransitionOrderStatus("confirmed", "closed")).toBe(true);
    expect(canTransitionOrderStatus("closed", "confirmed")).toBe(true);
    expect(canTransitionOrderStatus("closed", "cancelled")).toBe(false);
    expect(canTransitionOrderStatus("cancelled", "draft")).toBe(true);

    expect(
      validateConfirmedOrderEdit({
        existingLines: [{ id: "l1", description: "Bolt", invoicedMilli: 2000 }],
        nextLines: [{ id: "l1", quantity: 1 }],
        contactChanged: false,
        anyInvoiced: true,
      }).ok
    ).toBe(false);

    expect(
      validateConfirmedOrderEdit({
        existingLines: [{ id: "l1", description: "Bolt", invoicedMilli: 2000 }],
        nextLines: [{ id: "l1", quantity: 2 }],
        contactChanged: true,
        anyInvoiced: true,
      }).ok
    ).toBe(false);

    expect(
      validateConfirmedOrderEdit({
        existingLines: [{ id: "l1", description: "Bolt", invoicedMilli: 2000 }],
        nextLines: [],
        contactChanged: false,
        anyInvoiced: true,
      }).ok
    ).toBe(false);
  });
});
