import { describe, expect, it } from "vitest";
import {
  addPaise,
  fromPaise,
  fromPaiseNumber,
  mulPaise,
  percentOfPaise,
  sumPaise,
  toPaise,
} from "../money";

describe("money helpers", () => {
  it("handles 0.1 + 0.2 without floating-point drift", () => {
    const a = toPaise("0.1");
    const b = toPaise("0.2");
    const total = addPaise(a, b);
    expect(total).toBe(30);
    expect(fromPaise(total)).toBe("0.30");
    expect(fromPaiseNumber(total)).toBe(0.3);
    expect(toPaise(0.1 + 0.2)).toBe(30);
  });

  it("rounds 33.335 half away from zero", () => {
    expect(toPaise("33.335")).toBe(3334);
    expect(toPaise(33.335)).toBe(3334);
    expect(toPaise("-33.335")).toBe(-3334);
    expect(toPaise("33.334")).toBe(3333);
    expect(toPaise("-33.334")).toBe(-3333);
  });

  it("handles negative values and formatting", () => {
    expect(toPaise("-125.5")).toBe(-12550);
    expect(fromPaise(-12550)).toBe("-125.50");
    expect(fromPaise(-5)).toBe("-0.05");
    expect(addPaise(toPaise("100.00"), toPaise("-25.25"))).toBe(7475);
  });

  it("handles large values up to 99,99,99,999.99", () => {
    const big = toPaise("999999999.99");
    expect(big).toBe(99999999999);
    expect(fromPaise(big)).toBe("999999999.99");
    expect(sumPaise([big, 1])).toBe(100000000000);
    expect(fromPaise(sumPaise([big, 1]))).toBe("1000000000.00");
  });

  it("throws on NaN, Infinity, or malformed strings", () => {
    expect(() => toPaise(Number.NaN)).toThrow();
    expect(() => toPaise(Number.POSITIVE_INFINITY)).toThrow();
    expect(() => toPaise("")).toThrow();
    expect(() => toPaise("abc")).toThrow();
    expect(() => toPaise("12.34.56")).toThrow();
  });

  it("computes percentOfPaise accurately for GST 5, 12, 18, 28", () => {
    expect(percentOfPaise(toPaise("100.00"), 5)).toBe(500);
    expect(percentOfPaise(toPaise("100.00"), 12)).toBe(1200);
    expect(percentOfPaise(toPaise("100.00"), 18)).toBe(1800);
    expect(percentOfPaise(toPaise("100.00"), 28)).toBe(2800);

    // 18% of ₹333.33 (33333 paise) = 5999.94 paise -> 6000 paise
    expect(percentOfPaise(33333, 18)).toBe(6000);
    // 5% of ₹10.10 (1010 paise) = 50.5 paise -> 51 paise (half up)
    expect(percentOfPaise(1010, 5)).toBe(51);
  });

  it("computes mulPaise with integer math and half-up rounding", () => {
    expect(mulPaise(1000, 2)).toBe(2000);
    expect(mulPaise(1000, "1.5")).toBe(1500);
    // 333 * 0.5 = 166.5 -> 167 (half up)
    expect(mulPaise(333, "0.5", 2)).toBe(167);
    expect(mulPaise(-333, "0.5", 2)).toBe(-166);
  });
});
