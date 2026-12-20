import { describe, expect, it } from "vitest";
import {
  computeCashDifferencePaise,
  computeEan13CheckDigit,
  computeExpectedCashPaise,
  generateInternalEan13,
  isValidEan13,
  isValidIdempotencyKey,
  validatePosTenders,
} from "@/lib/accounting/pos-math";

describe("POS pure math: tenders, change, EAN-13, expected cash & idempotency", () => {
  it("computes change on cash over-tender and records only net cash", () => {
    const res = validatePosTenders({
      tenders: [{ method: "cash", amountPaise: 50000 }], // ₹500
      invoiceTotalPaise: 34500, // ₹345
      allowPayLater: false,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.changeDuePaise).toBe(15500); // ₹155
    expect(res.data.netCashPaise).toBe(34500);
    expect(res.data.appliedPayments).toEqual([
      { method: "cash", amountPaise: 34500, reference: null },
    ]);
  });

  it("supports split cash + UPI and rejects card/UPI over-tender", () => {
    const split = validatePosTenders({
      tenders: [
        { method: "upi", amountPaise: 20000, reference: "UTR123" },
        { method: "cash", amountPaise: 20000 },
      ],
      invoiceTotalPaise: 35000,
      allowPayLater: false,
    });
    expect(split.ok).toBe(true);
    if (split.ok) {
      expect(split.data.changeDuePaise).toBe(5000);
      expect(split.data.appliedPayments).toEqual([
        { method: "upi", amountPaise: 20000, reference: "UTR123" },
        { method: "cash", amountPaise: 15000, reference: null },
      ]);
    }

    const overCard = validatePosTenders({
      tenders: [{ method: "card", amountPaise: 40000 }],
      invoiceTotalPaise: 35000,
      allowPayLater: false,
    });
    expect(overCard.ok).toBe(false);
  });

  it("enforces pay-later only for non-walk-in customers", () => {
    const walkInUnpaid = validatePosTenders({
      tenders: [],
      invoiceTotalPaise: 10000,
      allowPayLater: false,
    });
    expect(walkInUnpaid.ok).toBe(false);

    const customerUnpaid = validatePosTenders({
      tenders: [],
      invoiceTotalPaise: 10000,
      allowPayLater: true,
    });
    expect(customerUnpaid.ok).toBe(true);
    if (customerUnpaid.ok) {
      expect(customerUnpaid.data.appliedPayments).toEqual([]);
      expect(customerUnpaid.data.totalAppliedPaise).toBe(0);
    }
  });

  it("generates and validates EAN-13 check digits", () => {
    expect(computeEan13CheckDigit("400638133393")).toBe("1");
    expect(isValidEan13("4006381333931")).toBe(true);
    expect(isValidEan13("4006381333932")).toBe(false);

    const gen = generateInternalEan13("200");
    expect(gen).toHaveLength(13);
    expect(gen.startsWith("200")).toBe(true);
    expect(isValidEan13(gen)).toBe(true);
  });

  it("computes expected cash, difference, and idempotency keys", () => {
    const expected = computeExpectedCashPaise({
      openingCashPaise: 100000,
      cashPaymentsPaise: 250000,
      cashRefundsPaise: 20000,
    });
    expect(expected).toBe(330000);
    expect(
      computeCashDifferencePaise({ countedCashPaise: 329000, expectedCashPaise: expected })
    ).toBe(-1000);

    expect(isValidIdempotencyKey("pos-12345678")).toBe(true);
    expect(isValidIdempotencyKey("bad")).toBe(false);
    expect(isValidIdempotencyKey("bad key with spaces")).toBe(false);
  });
});
