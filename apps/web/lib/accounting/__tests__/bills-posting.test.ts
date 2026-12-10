import { describe, expect, it } from "vitest";
import { SYSTEM_KEYS } from "../chart";
import { computeInvoicePaise } from "../invoice-math";
import { buildBillPosting } from "../postings";

describe("buildBillPosting", () => {
  it("posts stock line to inventory, expense line to expense_account_id, and combines ITC + AP", () => {
    const computed = computeInvoicePaise({
      items: [
        { description: "Stock Item", quantity: 2, unit_price: "100.00", gst_rate: 18 },
        { description: "Office Rent", quantity: 1, unit_price: "500.00", gst_rate: 18 },
      ],
      discount: 0,
      discount_type: "flat",
      is_inter_state: false,
    });

    const posting = buildBillPosting({
      billNumber: "V-101",
      billDate: "2026-04-05",
      contactId: "vendor-1",
      vendorName: "Apex Traders",
      computed,
      lineMeta: [
        { trackStock: true, expenseAccountId: null, itcEligible: true },
        { trackStock: false, expenseAccountId: "exp-acc-1", itcEligible: true },
      ],
      createdBy: "user-1",
    });

    expect(posting).not.toBeNull();
    expect(posting!.voucherType).toBe("purchase");
    expect(posting!.narration).toBe("Bill V-101 from Apex Traders");

    const invLine = posting!.lines.find((l) => l.systemKey === SYSTEM_KEYS.INVENTORY);
    const expLine = posting!.lines.find((l) => l.accountId === "exp-acc-1");
    const cgstLine = posting!.lines.find((l) => l.systemKey === SYSTEM_KEYS.GST_INPUT_CGST);
    const sgstLine = posting!.lines.find((l) => l.systemKey === SYSTEM_KEYS.GST_INPUT_SGST);
    const apLine = posting!.lines.find((l) => l.systemKey === SYSTEM_KEYS.ACCOUNTS_PAYABLE);

    expect(invLine?.debitPaise).toBe(20000);
    expect(expLine?.debitPaise).toBe(50000);
    expect(cgstLine?.debitPaise).toBe(6300); // (36 + 90) / 2 = 63
    expect(sgstLine?.debitPaise).toBe(6300);
    expect(apLine?.creditPaise).toBe(82600);
    expect(apLine?.contactId).toBe("vendor-1");
  });

  it("folds non-claimable GST into inventory or expense account and omits ITC lines", () => {
    const computed = computeInvoicePaise({
      items: [
        { description: "Catering", quantity: 1, unit_price: "1000.00", gst_rate: 5 },
        { description: "Stock Non-ITC", quantity: 1, unit_price: "200.00", gst_rate: 18 },
      ],
      discount: 0,
      discount_type: "flat",
      is_inter_state: true,
    });

    const posting = buildBillPosting({
      billNumber: "V-102",
      billDate: "2026-04-06",
      contactId: "vendor-1",
      vendorName: "Apex Traders",
      computed,
      lineMeta: [
        { trackStock: false, expenseAccountId: "exp-acc-2", itcEligible: false },
        { trackStock: true, expenseAccountId: null, itcEligible: false },
      ],
      createdBy: "user-1",
    });

    expect(posting).not.toBeNull();
    const expLine = posting!.lines.find((l) => l.accountId === "exp-acc-2");
    const invLine = posting!.lines.find((l) => l.systemKey === SYSTEM_KEYS.INVENTORY);
    const igstLine = posting!.lines.find((l) => l.systemKey === SYSTEM_KEYS.GST_INPUT_IGST);
    const apLine = posting!.lines.find((l) => l.systemKey === SYSTEM_KEYS.ACCOUNTS_PAYABLE);

    expect(expLine?.debitPaise).toBe(105000); // 1000 + 50 GST
    expect(invLine?.debitPaise).toBe(23600); // 200 + 36 GST
    expect(igstLine).toBeUndefined();
    expect(apLine?.creditPaise).toBe(128600);
  });
});
