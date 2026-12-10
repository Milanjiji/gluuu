import { describe, expect, it } from "vitest";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import {
  canTransitionEstimateStatus,
  computeEstimateAcceptanceRate,
  isEstimateExpired,
  mapEstimateToCreateInvoiceInput,
} from "@/lib/accounting/estimates";

describe("Estimates pure helpers", () => {
  it("computes estimate math for discount, intra/inter-state, and 3-decimal qty", () => {
    const intra = computeInvoicePaise({
      items: [
        {
          item_id: null,
          description: "Consulting",
          quantity: 1.25,
          unit_price: 1000,
          gst_rate: 18,
          hsn_code: "9983",
        },
        {
          item_id: null,
          description: "Cable",
          quantity: 0.333,
          unit_price: 300,
          gst_rate: 12,
          hsn_code: "8544",
        },
      ],
      discount: 100,
      discount_type: "flat",
      is_inter_state: false,
    });
    expect(intra.subtotal_paise).toBe(125000 + 9990);
    expect(intra.discount_paise).toBe(10000);
    expect(intra.igst_paise).toBe(0);
    expect(intra.cgst_paise + intra.sgst_paise).toBe(intra.tax_total_paise);
    expect(intra.total_paise).toBe(intra.taxable_paise + intra.tax_total_paise);

    const inter = computeInvoicePaise({
      items: [
        {
          item_id: null,
          description: "Service",
          quantity: 2,
          unit_price: 500,
          gst_rate: 18,
        },
      ],
      discount: 10,
      discount_type: "percent",
      is_inter_state: true,
    });
    expect(inter.subtotal_paise).toBe(100000);
    expect(inter.discount_paise).toBe(10000);
    expect(inter.taxable_paise).toBe(90000);
    expect(inter.igst_paise).toBe(16200);
    expect(inter.cgst_paise).toBe(0);
    expect(inter.sgst_paise).toBe(0);
    expect(inter.total_paise).toBe(106200);
  });

  it("enforces manual status transition rules", () => {
    expect(canTransitionEstimateStatus("draft", "sent")).toBe(true);
    expect(canTransitionEstimateStatus("sent", "accepted")).toBe(true);
    expect(canTransitionEstimateStatus("sent", "declined")).toBe(true);
    expect(canTransitionEstimateStatus("accepted", "declined")).toBe(true);
    expect(canTransitionEstimateStatus("declined", "draft")).toBe(true);
    expect(canTransitionEstimateStatus("sent", "draft")).toBe(true);
    expect(canTransitionEstimateStatus("accepted", "sent")).toBe(true);

    expect(canTransitionEstimateStatus("draft", "accepted")).toBe(false);
    expect(canTransitionEstimateStatus("accepted", "invoiced")).toBe(false);
    expect(canTransitionEstimateStatus("invoiced", "accepted")).toBe(false);
    expect(canTransitionEstimateStatus("declined", "accepted")).toBe(false);
  });

  it("derives is_expired with exact boundary (today is NOT expired, yesterday IS)", () => {
    expect(isEstimateExpired("sent", "2026-08-15", "2026-08-15")).toBe(false);
    expect(isEstimateExpired("draft", "2026-08-15", "2026-08-15")).toBe(false);
    expect(isEstimateExpired("sent", "2026-08-14", "2026-08-15")).toBe(true);
    expect(isEstimateExpired("draft", "2026-08-14", "2026-08-15")).toBe(true);
    expect(isEstimateExpired("accepted", "2026-08-14", "2026-08-15")).toBe(false);
    expect(isEstimateExpired("declined", "2026-08-14", "2026-08-15")).toBe(false);
    expect(isEstimateExpired("invoiced", "2026-08-14", "2026-08-15")).toBe(false);
    expect(isEstimateExpired("sent", null, "2026-08-15")).toBe(false);
  });

  it("computes acceptance rate in integer basis points", () => {
    expect(
      computeEstimateAcceptanceRate({
        sent: 0,
        accepted: 0,
        declined: 0,
        invoiced: 0,
      })
    ).toBe("-");
    expect(
      computeEstimateAcceptanceRate({
        sent: 1,
        accepted: 1,
        declined: 1,
        invoiced: 0,
      })
    ).toBe("33.33");
    expect(
      computeEstimateAcceptanceRate({
        sent: 0,
        accepted: 1,
        declined: 1,
        invoiced: 1,
      })
    ).toBe("66.67");
  });

  it("maps estimate and lines to createInvoice input cleanly", () => {
    const mapped = mapEstimateToCreateInvoiceInput(
      {
        contact_id: "c-1",
        discount: 50,
        discount_type: "flat",
        is_inter_state: false,
        place_of_supply: "29-Karnataka",
        notes: "Note",
        terms: "Net 15",
      },
      [
        {
          item_id: "i-1",
          description: "Widget",
          hsn_code: "8471",
          quantity: 2,
          unit_price: 500,
          gst_rate: 18,
        },
      ],
      { issueDate: "2026-08-20", dueDate: "2026-09-04", status: "sent" }
    );

    expect(mapped).toEqual({
      contact_id: "c-1",
      status: "sent",
      issue_date: "2026-08-20",
      due_date: "2026-09-04",
      discount: 50,
      discount_type: "flat",
      is_inter_state: false,
      place_of_supply: "29-Karnataka",
      notes: "Note",
      terms: "Net 15",
      items: [
        {
          item_id: "i-1",
          description: "Widget",
          hsn_code: "8471",
          quantity: 2,
          unit_price: 500,
          gst_rate: 18,
        },
      ],
    });
  });
});
