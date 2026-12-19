import { describe, expect, it } from "vitest";
import {
  computeStoreOrderTotals,
  generatePublicOrderToken,
  isHoneypotTriggered,
  isValidUpiId,
  normalizeStoreCustomerPhone,
  phonesMatch,
  STORE_ORDER_MAX_LINES,
} from "@/lib/store/store-orders-math";

describe("Store 3 pure order math, limits, phone, honeypot & token helpers", () => {
  it("computes server-side totals in integer paise including 3-decimal fractional units", () => {
    const res = computeStoreOrderTotals([
      { itemId: "1", name: "Steel Bolt", unit: "pcs", salePrice: "19.99", quantity: 3 },
      { itemId: "2", name: "Basmati Rice", unit: "kg", salePrice: 120, quantity: 0.333 },
    ]);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    // 1999 * 3 = 5997; 12000 * 0.333 = 3996
    expect(res.data.lines[0].lineTotalPaise).toBe(5997);
    expect(res.data.lines[1].lineTotalPaise).toBe(3996);
    expect(res.data.subtotalPaise).toBe(9993);
    expect(res.data.totalPaise).toBe(9993);
  });

  it("enforces max lines, whole vs fractional qty, min order, and ₹10,00,000 cap", () => {
    // > 30 lines
    const tooMany = Array.from({ length: STORE_ORDER_MAX_LINES + 1 }, (_, i) => ({
      itemId: String(i),
      name: `Item ${i}`,
      unit: "pcs",
      salePrice: 10,
      quantity: 1,
    }));
    expect(computeStoreOrderTotals(tooMany).ok).toBe(false);

    // Fractional qty rejected for pcs
    const fracOnPcs = computeStoreOrderTotals([
      { itemId: "1", name: "Chair", unit: "pcs", salePrice: 100, quantity: 1.5 },
    ]);
    expect(fracOnPcs.ok).toBe(false);

    // > 99 rejected for pcs
    const over99 = computeStoreOrderTotals([
      { itemId: "1", name: "Chair", unit: "pcs", salePrice: 100, quantity: 100 },
    ]);
    expect(over99.ok).toBe(false);

    // Min order enforced
    const belowMin = computeStoreOrderTotals(
      [{ itemId: "1", name: "Pen", unit: "pcs", salePrice: 50, quantity: 1 }],
      { minOrderPaise: 10000 }
    );
    expect(belowMin.ok).toBe(false);

    // > ₹10,00,000 cap
    const overCap = computeStoreOrderTotals([
      { itemId: "1", name: "Machine", unit: "pcs", salePrice: 600000, quantity: 2 },
    ]);
    expect(overCap.ok).toBe(false);
  });

  it("normalizes and matches customer phones like reminders", () => {
    const p1 = normalizeStoreCustomerPhone("98765 43210");
    expect(p1).toEqual({ ok: true, digits: "919876543210", e164: "+919876543210" });
    expect(phonesMatch("9876543210", "+91 98765-43210")).toBe(true);
    expect(phonesMatch("9876543210", "9123456789")).toBe(false);
    expect(normalizeStoreCustomerPhone("abc").ok).toBe(false);
  });

  it("detects honeypot, validates UPI IDs, and generates >= 24-char unique tokens", () => {
    expect(isHoneypotTriggered("")).toBe(false);
    expect(isHoneypotTriggered("   ")).toBe(false);
    expect(isHoneypotTriggered("https://spam.example")).toBe(true);

    expect(isValidUpiId("shop@okaxis")).toBe(true);
    expect(isValidUpiId("bad-upi")).toBe(false);

    const t1 = generatePublicOrderToken();
    const t2 = generatePublicOrderToken();
    expect(t1.length).toBeGreaterThanOrEqual(24);
    expect(t1).not.toBe(t2);
  });
});
