import { describe, expect, it } from "vitest";
import { SYSTEM_KEYS } from "../chart";
import { computeInvoicePaise } from "../invoice-math";
import { buildVendorCreditPosting } from "../postings";
import { replayMovements } from "../valuation";
import { validateLinkedBillCreditLimits } from "../vendor-credits";

describe("Vendor Credits math & posting", () => {
  it("computes intra-state, inter-state, discount spread, and 3-decimal quantity in exact paise", () => {
    const intra = computeInvoicePaise({
      items: [
        { description: "Bolt A", quantity: 0.333, unit_price: 100, gst_rate: 18 },
        { description: "Bolt B", quantity: 2, unit_price: 55.55, gst_rate: 5 },
      ],
      discount: 10,
      discount_type: "flat",
      is_inter_state: false,
    });
    expect(intra.subtotal_paise).toBe(3330 + 11110);
    expect(intra.discount_paise).toBe(1000);
    expect(intra.taxable_paise).toBe(3330 + 11110 - 1000);
    expect(intra.cgst_paise + intra.sgst_paise).toBe(intra.tax_total_paise);
    expect(intra.igst_paise).toBe(0);
    expect(intra.total_paise).toBe(intra.taxable_paise + intra.tax_total_paise);

    const inter = computeInvoicePaise({
      items: [
        { description: "Bolt A", quantity: 3, unit_price: 100, gst_rate: 18 },
      ],
      discount: 10,
      discount_type: "percent",
      is_inter_state: true,
    });
    expect(inter.taxable_paise).toBe(27000);
    expect(inter.igst_paise).toBe(4860);
    expect(inter.cgst_paise).toBe(0);
    expect(inter.sgst_paise).toBe(0);
    expect(inter.total_paise).toBe(31860);
  });

  it("buildVendorCreditPosting handles stock return, expense account, Purchase Returns fallback, and non-claimable GST", () => {
    const computed = computeInvoicePaise({
      items: [
        {
          item_id: "item-1",
          description: "Returned Stock",
          quantity: 2,
          unit_price: 100,
          gst_rate: 18,
        },
        {
          item_id: null,
          description: "Expense Adjustment (ITC eligible)",
          quantity: 1,
          unit_price: 100,
          gst_rate: 18,
        },
        {
          item_id: null,
          description: "Unclaimed GST Return",
          quantity: 1,
          unit_price: 100,
          gst_rate: 12,
        },
      ],
      discount: 0,
      discount_type: "flat",
      is_inter_state: false,
    });

    const posting = buildVendorCreditPosting({
      vendorCreditNumber: "VC-1",
      vendorCreditDate: "2026-04-10",
      contactId: "vendor-1",
      vendorName: "Apex Supplies",
      computed,
      lineMeta: [
        {
          trackStock: true,
          returnToStock: true,
          expenseAccountId: null,
          itcEligible: true,
        },
        {
          trackStock: false,
          returnToStock: false,
          expenseAccountId: "exp-acc-1",
          itcEligible: true,
        },
        {
          trackStock: false,
          returnToStock: false,
          expenseAccountId: null,
          itcEligible: false,
        },
      ],
      createdBy: "user-1",
    });

    expect(posting).not.toBeNull();
    expect(posting!.voucherType).toBe("debit_note");
    expect(posting!.narration).toBe("Vendor credit VC-1 from Apex Supplies");

    const lines = posting!.lines;
    // AP debit = 236 + 118 + 112 = 466 (46600 paise)
    expect(lines).toContainEqual({
      systemKey: SYSTEM_KEYS.ACCOUNTS_PAYABLE,
      debitPaise: 46600,
      contactId: "vendor-1",
    });
    // Inventory credit = 20000 paise (line 1 taxable)
    expect(lines).toContainEqual({
      systemKey: SYSTEM_KEYS.INVENTORY,
      creditPaise: 20000,
    });
    // Expense account credit = 10000 paise (line 2 taxable)
    expect(lines).toContainEqual({
      accountId: "exp-acc-1",
      creditPaise: 10000,
    });
    // Purchase Returns credit = 10000 + 1200 = 11200 paise (line 3 taxable + non-ITC GST)
    expect(lines).toContainEqual({
      systemKey: SYSTEM_KEYS.PURCHASE_RETURNS,
      creditPaise: 11200,
    });
    // GST Input CGST/SGST = only from line 1 (1800 each) + line 2 (900 each) = 2700 each
    expect(lines).toContainEqual({
      systemKey: SYSTEM_KEYS.GST_INPUT_CGST,
      creditPaise: 2700,
    });
    expect(lines).toContainEqual({
      systemKey: SYSTEM_KEYS.GST_INPUT_SGST,
      creditPaise: 2700,
    });

    const totalDr = lines.reduce((s, l) => s + (l.debitPaise ?? 0), 0);
    const totalCr = lines.reduce((s, l) => s + (l.creditPaise ?? 0), 0);
    expect(totalDr).toBe(totalCr);
  });

  it("replayMovements treats vendor_credit as a fixed-value stock-out without average recomputation", () => {
    const res = replayMovements(
      [
        {
          id: "m1",
          source_type: "bill",
          source_id: "b1",
          movement_date: "2026-04-01",
          created_at: "2026-04-01T10:00:00Z",
          qty_change: "10.000",
          value_paise: "100000", // ₹100/unit
        },
        {
          id: "m2",
          source_type: "bill",
          source_id: "b2",
          movement_date: "2026-04-02",
          created_at: "2026-04-02T10:00:00Z",
          qty_change: "10.000",
          value_paise: "140000", // ₹140/unit -> avg becomes ₹120/unit
        },
        {
          id: "m3",
          source_type: "vendor_credit",
          source_id: "vc1",
          movement_date: "2026-04-03",
          created_at: "2026-04-03T10:00:00Z",
          qty_change: "-5.000",
          value_paise: "50000", // Fixed return at ₹100/unit from bill 1
        },
      ],
      0
    );

    const vcMov = res.movements.find((m) => m.id === "m3")!;
    expect(vcMov.value_paise).toBe(50000);
    expect(vcMov.unit_cost_paise).toBe(10000);
    expect(vcMov.cost_estimated).toBe(false);
    expect(res.qty_on_hand_milli).toBe(15000);
    // Remaining value = 100000 + 140000 - 50000 = 190000
    expect(res.value_on_hand_paise).toBe(190000);
  });

  it("validateLinkedBillCreditLimits rejects over-crediting quantity and total", async () => {
    const mockClient = {
      query: async (sql: string) => {
        if (sql.includes("FROM accounting_bills")) {
          return {
            rows: [
              {
                id: "bill-1",
                bill_number: "V-101",
                internal_number: "BILL-1",
                contact_id: "vendor-1",
                status: "open",
                place_of_supply: "29",
                is_inter_state: false,
                total: "1180.00",
              },
            ],
          };
        }
        if (sql.includes("FROM accounting_bill_items")) {
          return {
            rows: [
              { id: "bi-1", description: "Copper Pipe", quantity: "10.000" },
            ],
          };
        }
        if (sql.includes("FROM accounting_vendor_credit_items")) {
          return {
            rows: [{ bill_item_id: "bi-1", credited_qty: "6.000" }],
          };
        }
        if (sql.includes("FROM accounting_vendor_credits")) {
          return { rows: [{ other_total: "708.00" }] };
        }
        return { rows: [] };
      },
    } as unknown as Parameters<typeof validateLinkedBillCreditLimits>[0];

    await expect(
      validateLinkedBillCreditLimits(mockClient, {
        userId: "user-1",
        billId: "bill-1",
        contactId: "vendor-1",
        lines: [{ bill_item_id: "bi-1", quantity: 5 }],
        newTotalPaise: 10000,
      })
    ).rejects.toThrow(
      'Credit quantity (5.000) exceeds remaining creditable quantity (4.000) for "Copper Pipe"'
    );

    await expect(
      validateLinkedBillCreditLimits(mockClient, {
        userId: "user-1",
        billId: "bill-1",
        contactId: "vendor-1",
        lines: [{ bill_item_id: "bi-1", quantity: 4 }],
        newTotalPaise: 50000, // 500 + 708 = 1208 > 1180
      })
    ).rejects.toThrow(
      "Vendor credit total (₹500.00) exceeds remaining creditable amount (₹472.00) on bill V-101"
    );
  });
});
